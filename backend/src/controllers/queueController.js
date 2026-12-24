const mongoose = require('mongoose');
const Queue = require('../models/Queue');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const { buildPredictionInput, getPrediction } = require('../utils/mlClient');
const { emitQueueUpdate, sanitizeQueueEntry } = require('../sockets/queueSocket');

const VALID_STATUS_VALUES = ['WAITING', 'CALLED', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];
const STATUS_TRANSITIONS = {
  WAITING: ['CALLED', 'CANCELLED', 'NO_SHOW'],
  CALLED: ['IN_CONSULTATION', 'CANCELLED', 'NO_SHOW'],
  IN_CONSULTATION: ['COMPLETED', 'CANCELLED', 'NO_SHOW'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: []
};

function isValidObjectId(value) {
  return mongoose.isValidObjectId(value);
}

function normalizeStatus(value) {
  if (typeof value !== 'string') {
    throw Object.assign(new Error('Status is required'), { status: 400 });
  }

  const normalized = value.trim().toUpperCase();
  if (!VALID_STATUS_VALUES.includes(normalized)) {
    throw Object.assign(new Error('Status must be one of WAITING, CALLED, IN_CONSULTATION, COMPLETED, CANCELLED, or NO_SHOW'), { status: 400 });
  }

  return normalized;
}

function canTransition(currentStatus, nextStatus) {
  return STATUS_TRANSITIONS[currentStatus]?.includes(nextStatus) || false;
}

async function recalculateQueuePositions(doctorId) {
  if (mongoose.connection.readyState !== 1) {
    return;
  }
  const activeEntries = await Queue.find({
    doctorId,
    status: { $in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] }
  }).sort({ queuePosition: 1, tokenNumber: 1, joinedAt: 1 });

  let position = 1;
  for (const entry of activeEntries) {
    if (entry.queuePosition !== position) {
      entry.queuePosition = position;
      await entry.save();
    }
    position += 1;
  }
}

async function ensurePatientOwnsQueue(req, queue) {
  if (req.user.role !== 'PATIENT') {
    return true;
  }

  const patient = await Patient.findOne({ userId: req.user.id });
  if (!patient) {
    return false;
  }

  return patient._id.toString() === queue.patientId.toString();
}

async function createQueueEntry(req, res) {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  if (!['PATIENT', 'STAFF'].includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have permission to create queue entries' });
  }

  const { patientId, doctorId } = req.body || {};
  const selectedService =
    typeof req.body?.service === 'string' ? req.body.service.trim() : '';

  if (!patientId || !isValidObjectId(patientId)) {
    return res.status(400).json({ message: 'Invalid patient ID' });
  }

  if (!doctorId || !isValidObjectId(doctorId)) {
    return res.status(400).json({ message: 'Invalid doctor ID' });
  }

  try {
    const patient = await Patient.findById(patientId);
    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    const doctor = await Doctor.findById(doctorId);
    if (!doctor || doctor.isActive === false) {
      return res.status(404).json({ message: 'Doctor not found' });
    }
    if (Array.isArray(doctor.services) && doctor.services.length > 0) {
      if (!selectedService || !doctor.services.includes(selectedService)) {
        return res.status(400).json({ message: 'Select a service offered by this doctor' });
      }
    } else if (selectedService) {
      return res.status(400).json({ message: 'This doctor has no configured services' });
    }
    if (doctor.isAvailable === false) {
      return res.status(409).json({ message: 'This doctor is currently unavailable' });
    }

    if (req.user.role === 'PATIENT') {
      const patientOwnedByUser = await Patient.findOne({ userId: req.user.id });
      if (!patientOwnedByUser || patientOwnedByUser._id.toString() !== patientId) {
        return res.status(403).json({ message: 'You can only create a queue entry for your own patient record' });
      }
    }

    const activeQueue = await Queue.findOne({
      patientId,
      doctorId,
      status: { $in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] }
    });

    if (activeQueue) {
      return res.status(409).json({ message: 'Patient already has an active queue entry for this doctor' });
    }

    const latestToken = await Queue.findOne({ doctorId }).sort({ tokenNumber: -1 }).lean();
    const tokenNumber = latestToken ? latestToken.tokenNumber + 1 : 1;
    const queuePosition = (await Queue.countDocuments({
      doctorId,
      status: { $in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] }
    })) + 1;

    const queueEntry = await Queue.create({
      patientId,
      doctorId,
      service: selectedService || undefined,
      tokenNumber,
      queuePosition,
      status: 'WAITING',
      predictedWaitTime: 0
    });

    // Emit socket event to all clients in the queue room
    const io = req.app?.locals?.io;
    if (io) {
      const sanitizedForStaff = await sanitizeQueueEntry(queueEntry.toObject(), 'STAFF', null);
      // patient.userId may be null for anonymous patients; attempt to provide patient payload if available
      const patientDoc = await Patient.findById(patientId).lean();
      const patientUserId = patientDoc ? (patientDoc.userId ? patientDoc.userId.toString() : null) : null;
      const sanitizedForPatient = await sanitizeQueueEntry(queueEntry.toObject(), 'PATIENT', patientUserId);

      emitQueueUpdate(io, doctorId, 'queue_entry_added', {
        staffPayload: { queue: sanitizedForStaff },
        patientPayload: { queue: sanitizedForPatient },
        queueId: queueEntry._id.toString()
      });
    }

    return res.status(201).json({ queue: queueEntry });
  } catch (error) {
    const status = error.status || 500;
    return res.status(status).json({ message: error.message || 'Unable to create queue entry' });
  }
}

async function getDoctorQueue(req, res) {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  if (!['PATIENT', 'DOCTOR', 'STAFF', 'ADMIN'].includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have permission to view queue data' });
  }

  const { doctorId } = req.params;
  if (!doctorId || !isValidObjectId(doctorId)) {
    return res.status(400).json({ message: 'Invalid doctor ID' });
  }

  try {
    const doctor = await Doctor.findById(doctorId);
    if (!doctor) {
      return res.status(404).json({ message: 'Doctor not found' });
    }

    let queueQuery = Queue.find({ doctorId }).sort({ queuePosition: 1, tokenNumber: 1, joinedAt: 1 });
    if (req.user.role === 'DOCTOR') {
      const assignedDoctor = await Doctor.findOne({ userId: req.user.id });
      if (!assignedDoctor || assignedDoctor._id.toString() !== doctorId) {
        return res.status(403).json({ message: 'You can only view your own patient queue' });
      }
    }

    if (typeof queueQuery.populate === 'function') {
      queueQuery = queueQuery.populate('patientId', 'name age gender contact patientType priorityLevel');
      queueQuery = queueQuery.populate('doctorId', 'name department avgConsultTime isAvailable services');
    }
    const queueEntries = await queueQuery.lean();
    const patientProfile =
      req.user.role === 'PATIENT' &&
      queueEntries.some((entry) => entry.patientId)
        ? await Patient.findOne({ userId: req.user.id })
        : null;

    const queue = queueEntries.map((entry) => {
      const patient = entry.patientId && typeof entry.patientId === 'object' ? entry.patientId : null;
      const doctorRef = entry.doctorId && typeof entry.doctorId === 'object' ? entry.doctorId : null;
      const normalizedEntry = {
        ...entry,
        patientId: patient ? patient._id : entry.patientId,
        patientName: patient?.name,
        patientPhone: patient?.contact,
        patientAge: patient?.age,
        patientGender: patient?.gender,
        doctorId: doctorRef ? doctorRef._id : entry.doctorId,
        doctorName: doctorRef?.name,
        department: doctorRef?.department,
        service: entry.service
      };
      const isOwnPatientEntry =
        patientProfile &&
        String(normalizedEntry.patientId) === patientProfile._id.toString();
      if (req.user.role === 'PATIENT' && !isOwnPatientEntry) {
        delete normalizedEntry.patientId;
        delete normalizedEntry.patientName;
        delete normalizedEntry.patientPhone;
        delete normalizedEntry.patientAge;
        delete normalizedEntry.patientGender;
        delete normalizedEntry.symptoms;
        delete normalizedEntry.priority;
      }
      return normalizedEntry;
    });
    return res.status(200).json({ doctorId, queue });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to fetch doctor queue' });
  }
}

async function updateQueueStatus(req, res) {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  const { id } = req.params;
  if (!id || !isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid queue ID' });
  }

  try {
    const nextStatus = normalizeStatus(req.body?.status);
    const queueEntry = await Queue.findById(id);

    if (!queueEntry) {
      return res.status(404).json({ message: 'Queue entry not found' });
    }

    if (req.user.role === 'PATIENT') {
      const ownerMatches = await ensurePatientOwnsQueue(req, queueEntry);
      if (!ownerMatches) {
        return res.status(403).json({ message: 'You do not have permission to update this queue entry' });
      }

      if (nextStatus !== 'CANCELLED') {
        return res.status(403).json({ message: 'Patients can only cancel their own queue entry' });
      }
    }

    if (req.user.role === 'DOCTOR' && queueEntry.doctorId) {
      const doctor = await Doctor.findOne({ userId: req.user.id });
      if (!doctor || queueEntry.doctorId.toString() !== doctor._id.toString()) {
        return res.status(403).json({ message: 'You can only manage your own patient queue' });
      }
    }

    if (!canTransition(queueEntry.status, nextStatus)) {
      return res.status(400).json({
        message: `Invalid status transition from ${queueEntry.status} to ${nextStatus}`
      });
    }

    const oldStatus = queueEntry.status;
    queueEntry.status = nextStatus;

    if (nextStatus === 'IN_CONSULTATION') {
      queueEntry.consultationStartedAt = new Date();
    }

    if (nextStatus === 'COMPLETED') {
      queueEntry.consultationCompletedAt = new Date();
    }

    await queueEntry.save();
    await recalculateQueuePositions(queueEntry.doctorId);

    // Emit socket event to all clients in the queue room after successful status update
    const io = req.app?.locals?.io;
    if (io) {
      const sanitizedForStaff = await sanitizeQueueEntry(queueEntry.toObject(), 'STAFF', null);
      const patientDoc = await Patient.findById(queueEntry.patientId).lean();
      const patientUserId = patientDoc ? (patientDoc.userId ? patientDoc.userId.toString() : null) : null;
      const sanitizedForPatient = await sanitizeQueueEntry(queueEntry.toObject(), 'PATIENT', patientUserId);

      emitQueueUpdate(io, queueEntry.doctorId, 'status_changed', {
        staffPayload: {
          queueId: queueEntry._id,
          oldStatus,
          newStatus: nextStatus,
          queue: sanitizedForStaff
        },
        patientPayload: {
          queueId: queueEntry._id,
          oldStatus,
          newStatus: nextStatus,
          queue: sanitizedForPatient
        },
        queueId: queueEntry._id.toString()
      });
    }

    return res.status(200).json({ queue: queueEntry });
  } catch (error) {
    const status = error.status || 500;
    return res.status(status).json({ message: error.message || 'Unable to update queue status' });
  }
}

async function getQueuePrediction(req, res) {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  if (!['PATIENT', 'DOCTOR', 'STAFF', 'ADMIN'].includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have permission to view queue predictions' });
  }

  const { id } = req.params;
  if (!id || !isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid queue ID' });
  }

  try {
    const queueEntry = await Queue.findById(id);
    if (!queueEntry) {
      return res.status(404).json({ message: 'Queue entry not found' });
    }

    if (req.user.role === 'PATIENT') {
      const ownerMatches = await ensurePatientOwnsQueue(req, queueEntry);
      if (!ownerMatches) {
        return res.status(403).json({ message: 'You do not have permission to view this prediction' });
      }
    }

    if (req.user.role === 'DOCTOR') {
      const assignedDoctor = await Doctor.findOne({ userId: req.user.id });
      if (!assignedDoctor || queueEntry.doctorId.toString() !== assignedDoctor._id.toString()) {
        return res.status(403).json({ message: 'You can only view predictions for your own patient queue' });
      }
    }

    // Fetch patient and doctor data for ML input
    const patient = await Patient.findById(queueEntry.patientId);
    const doctor = await Doctor.findById(queueEntry.doctorId);

    if (!patient || !doctor) {
      return res.status(404).json({ message: 'Associated patient or doctor not found' });
    }

    // Build prediction input and call ML service
    const predictionInput = await buildPredictionInput(queueEntry, patient, doctor);
    const mlResult = await getPrediction(predictionInput);

    // Update queue with prediction result
    if (mlResult.success) {
      queueEntry.predictedWaitTime = mlResult.predicted_waiting_time_minutes;
      await queueEntry.save();
    }

    return res.status(200).json({
      queueId: queueEntry._id,
      predictedWaitTime: mlResult.success ? mlResult.predicted_waiting_time_minutes : queueEntry.predictedWaitTime || 0,
      status: queueEntry.status,
      is_estimate: mlResult.is_estimate,
      error: mlResult.error || null,
      message: mlResult.success
        ? 'Prediction provided by ML service (estimated wait time in minutes)'
        : mlResult.error || 'Unable to generate prediction'
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to fetch queue prediction' });
  }
}

module.exports = {
  createQueueEntry,
  getDoctorQueue,
  updateQueueStatus,
  getQueuePrediction,
  isValidObjectId,
  normalizeStatus,
  canTransition
};
