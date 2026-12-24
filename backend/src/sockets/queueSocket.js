const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');

/**
 * Initialize socket event handlers for queue updates
 * @param {SocketIO} io - Socket.IO instance
 * @param {Socket} socket - Individual socket connection
 */
function initializeQueueSocket(io, socket) {
  const userId = socket.data.userId;
  const userRole = socket.data.userRole;

  // Event: Patient or staff joins queue room to receive updates
  socket.on('join_queue_room', async (data) => {
    try {
      const { queueId, doctorId } = data;

      if (!queueId || !doctorId) {
        socket.emit('error', { message: 'queueId and doctorId required' });
        return;
      }

      // Authorization check based on role
      if (userRole === 'PATIENT') {
        // Patients can only view their own queue entries
        const Queue = require('../models/Queue');
        const queueEntry = await Queue.findById(queueId).lean();

        if (!queueEntry) {
          socket.emit('error', { message: 'Queue entry not found' });
          return;
        }

        const patient = await Patient.findOne({ userId }).lean();
        if (!patient || queueEntry.patientId.toString() !== patient._id.toString()) {
          socket.emit('error', { message: 'Not authorized to join this queue room' });
          return;
        }
      } else if (userRole === 'DOCTOR') {
        // Doctors can view their own queue rooms
        const doctor = await Doctor.findOne({ userId }).lean();
        if (!doctor || doctor._id.toString() !== doctorId) {
          socket.emit('error', { message: 'Not authorized to join this queue room' });
          return;
        }
      } else if (userRole !== 'STAFF') {
        socket.emit('error', { message: 'Not authorized' });
        return;
      }

      // Join appropriate room based on role to limit exposure
      if (userRole === 'PATIENT') {
        // Patients join a per-entry room to avoid receiving other patients' data
        const entryRoom = `queue-entry-${queueId}`;
        socket.join(entryRoom);
        socket.emit('joined_queue_room', {
          roomName: entryRoom,
          message: `Successfully joined personal queue room for entry ${queueId}`
        });
      } else {
        // Doctors and staff join the doctor-level room
        const roomName = `queue-${doctorId}`;
        socket.join(roomName);
        socket.emit('joined_queue_room', {
          roomName,
          message: `Successfully joined queue room for doctor ${doctorId}`
        });
      }
    } catch (error) {
      socket.emit('error', { message: `Failed to join queue room: ${error.message}` });
    }
  });

  // Event: Leave queue room
  socket.on('leave_queue_room', (data) => {
    try {
      const { doctorId, queueId } = data || {};
      if (!doctorId && !queueId) {
        socket.emit('error', { message: 'doctorId or queueId required' });
        return;
      }
      if (userRole === 'PATIENT' && queueId) {
        const entryRoom = `queue-entry-${queueId}`;
        socket.leave(entryRoom);
        socket.emit('left_queue_room', { roomName: entryRoom });
      }
      if (doctorId) {
        const roomName = `queue-${doctorId}`;
        socket.leave(roomName);
        socket.emit('left_queue_room', { roomName });
      }
    } catch (error) {
      socket.emit('error', { message: `Failed to leave queue room: ${error.message}` });
    }
  });

  // Disconnect handler
  socket.on('disconnect', () => {
    // Socket is automatically removed from all rooms
  });
}

/**
 * Emit queue update event to all clients in a queue room
 * Called from queue controller after successful database changes
 * @param {SocketIO} io - Socket.IO instance
 * @param {string} doctorId - Doctor ID to identify the room
 * @param {string} eventType - Type of update (queue_entry_added, status_changed, position_updated)
 * @param {object} data - Event payload with sanitized queue data (no sensitive info)
 */
/**
 * Emit queue update event to appropriate rooms.
 * - Broadcasts `staffPayload` to the doctor-level room `queue-{doctorId}`
 * - Broadcasts `patientPayload` (if provided) to the per-entry room `queue-entry-{queueId}`
 * This ensures patients only receive sanitized personal info while staff/doctors receive full queue context.
 */
function emitQueueUpdate(io, doctorId, eventType, { staffPayload = null, patientPayload = null, queueId = null } = {}) {
  if (!doctorId || !eventType) {
    console.error('emitQueueUpdate: Missing required parameters');
    return;
  }

  const doctorRoom = `queue-${doctorId}`;

  // Emit staff payload to doctor-level room (doctors and staff)
  if (staffPayload) {
    io.to(doctorRoom).emit('queue_update', {
      eventType,
      timestamp: new Date().toISOString(),
      data: staffPayload
    });
  }

  // Emit patient payload to specific queue-entry room if provided
  if (patientPayload && queueId) {
    const entryRoom = `queue-entry-${queueId}`;
    io.to(entryRoom).emit('queue_update', {
      eventType,
      timestamp: new Date().toISOString(),
      data: patientPayload
    });
  }
}

/**
 * Sanitize queue entry data before emitting via socket
 * Removes sensitive patient information like contact details
 * @param {object} queueEntry - Full queue entry from database
 * @param {string} userRole - Role of the receiving user
 * @param {string} userId - ID of the receiving user
 * @returns {object} Sanitized queue entry
 */
async function sanitizeQueueEntry(queueEntry, userRole, userId) {
  if (!queueEntry) return null;

  const sanitized = {
    _id: queueEntry._id,
    patientId: queueEntry.patientId,
    doctorId: queueEntry.doctorId,
    service: queueEntry.service,
    tokenNumber: queueEntry.tokenNumber,
    queuePosition: queueEntry.queuePosition,
    status: queueEntry.status,
    predictedWaitTime: queueEntry.predictedWaitTime,
    createdAt: queueEntry.createdAt,
    joinedAt: queueEntry.joinedAt,
    consultationStartedAt: queueEntry.consultationStartedAt,
    consultationCompletedAt: queueEntry.consultationCompletedAt
  };

  // For patients, hide other patients' queue details (except position, status, token)
  if (userRole === 'PATIENT') {
    const patient = await Patient.findOne({ userId }).lean();
    if (patient && queueEntry.patientId.toString() !== patient._id.toString()) {
      // Only return minimal info about other patients in queue
      return {
        _id: queueEntry._id,
        tokenNumber: queueEntry.tokenNumber,
        queuePosition: queueEntry.queuePosition,
        status: queueEntry.status
      };
    }
  }

  return sanitized;
}

module.exports = {
  initializeQueueSocket,
  emitQueueUpdate,
  sanitizeQueueEntry
};
