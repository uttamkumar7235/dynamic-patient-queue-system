const mongoose = require('mongoose');
const Doctor = require('../models/Doctor');

function isValidObjectId(value) {
  return mongoose.isValidObjectId(value);
}

function parseAvailabilityPayload(body = {}) {
  const isAvailable = body.isAvailable;

  if (typeof isAvailable !== 'boolean') {
    throw Object.assign(new Error('isAvailable must be a boolean'), { status: 400 });
  }

  return { isAvailable };
}

async function listDoctors(req, res) {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  try {
    let doctorQuery = Doctor.find({ isActive: { $ne: false } });
    if (typeof doctorQuery.populate === 'function') {
      doctorQuery = doctorQuery.populate('userId', 'name email isActive');
    }
    if (typeof doctorQuery.sort === 'function') {
      doctorQuery = doctorQuery.sort({ name: 1 });
    }
    const doctors = await doctorQuery;
    return res.status(200).json({ doctors });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to fetch doctors' });
  }
}

async function getDoctorById(req, res) {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid doctor ID' });
  }

  try {
    let doctorQuery = Doctor.findById(id);
    if (typeof doctorQuery.populate === 'function') {
      doctorQuery = doctorQuery.populate('userId', 'name email isActive');
    }
    const doctor = await doctorQuery;

    if (!doctor || doctor.isActive === false) {
      return res.status(404).json({ message: 'Doctor not found' });
    }
    if (doctor.userId && doctor.userId.isActive === false) {
      return res.status(404).json({ message: 'Doctor not found' });
    }

    return res.status(200).json({ doctor });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to fetch doctor' });
  }
}

async function updateDoctorAvailability(req, res) {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid doctor ID' });
  }

  if (!['DOCTOR', 'STAFF'].includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have permission to update doctor availability' });
  }

  try {
    const { isAvailable } = parseAvailabilityPayload(req.body);
    const doctor = await Doctor.findById(id);

    if (!doctor || doctor.isActive === false) {
      return res.status(404).json({ message: 'Doctor not found' });
    }

    if (req.user.role === 'DOCTOR') {
      const ownsProfile =
        (doctor.userId && doctor.userId.toString() === req.user.id) ||
        (!doctor.userId && doctor._id.toString() === req.user.id);
      if (!ownsProfile) {
        return res.status(403).json({ message: 'You can only update your own availability' });
      }
    }

    doctor.isAvailable = isAvailable;
    await doctor.save();

    return res.status(200).json({ message: 'Doctor availability updated', doctor });
  } catch (error) {
    const status = error.status || 500;
    return res.status(status).json({ message: error.message || 'Unable to update doctor availability' });
  }
}

module.exports = {
  listDoctors,
  getDoctorById,
  updateDoctorAvailability,
  parseAvailabilityPayload,
  isValidObjectId
};
