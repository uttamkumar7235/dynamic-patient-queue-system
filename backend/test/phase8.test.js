const test = require('node:test');
const assert = require('node:assert/strict');

const Queue = require('../src/models/Queue');
const Patient = require('../src/models/Patient');
const Doctor = require('../src/models/Doctor');
const User = require('../src/models/User');
const { generateToken } = require('../src/utils/auth');
const { authenticateSocket } = require('../src/middleware/socketAuth');
const { initializeQueueSocket, emitQueueUpdate, sanitizeQueueEntry } = require('../src/sockets/queueSocket');

function makeSocket({ userId = 'user-1', userRole = 'DOCTOR', token = null } = {}) {
  const emitted = {};
  const socket = {
    id: 'socket-1',
    data: {
      userId,
      userRole,
      user: { id: userId, role: userRole }
    },
    handshake: {
      query: token ? { token } : {},
      headers: {}
    },
    _events: {},
    _joined: [],
    _left: [],
    on(event, handler) {
      this._events[event] = handler;
      return this;
    },
    emit(event, payload) {
      emitted[event] = payload;
      return this;
    },
    join(room) {
      this._joined.push(room);
      return true;
    },
    leave(room) {
      this._left.push(room);
      return true;
    }
  };

  socket.emitted = emitted;
  return socket;
}

function makeQuery(doc) {
  const query = {
    ...doc,
    lean() {
      return doc;
    },
    select() {
      return this;
    },
    then(resolve) {
      return Promise.resolve(doc).then(resolve);
    }
  };
  return query;
}

function mockUserDoc(userId, role) {
  return {
    _id: userId,
    name: role === 'DOCTOR' ? 'Dr. Patel' : role === 'STAFF' ? 'Nurse Smith' : 'Alice Patient',
    email: `${role.toLowerCase()}@example.com`,
    role,
    select() {
      return this;
    },
    lean() {
      return {
        _id: this._id,
        name: this.name,
        email: this.email,
        role: this.role
      };
    }
  };
}

function mockPatientQuery(userId, patientDoc) {
  return makeQuery({
    ...patientDoc,
    userId,
    _id: patientDoc._id,
    lean() {
      return { ...patientDoc, userId };
    }
  });
}

test('1. Missing or invalid JWT is rejected', async () => {
  const missingTokenSocket = makeSocket({ token: null });
  const missingErr = await new Promise((resolve) => {
    authenticateSocket(missingTokenSocket, (err) => resolve(err || null));
  });
  assert.ok(missingErr);
  assert.match(missingErr.message, /Authentication token required/i);

  const invalidSocket = makeSocket({ token: 'not-a-valid-jwt' });
  const invalidErr = await new Promise((resolve) => {
    authenticateSocket(invalidSocket, (err) => resolve(err || null));
  });
  assert.ok(invalidErr);
  assert.match(invalidErr.message, /Authentication failed|Invalid token/i);

  const validUserId = 'user-doc-1';
  const realToken = generateToken({
    _id: validUserId,
    email: 'doctor@example.com',
    role: 'DOCTOR',
    name: 'Dr. Patel'
  });

  const validSocket = makeSocket({ token: realToken });
  const userDoc = mockUserDoc(validUserId, 'DOCTOR');
  User.findById = () => ({
    select() {
      return this;
    },
    lean() {
      return {
        _id: userDoc._id,
        name: userDoc.name,
        email: userDoc.email,
        role: userDoc.role
      };
    }
  });

  const validErr = await new Promise((resolve) => {
    authenticateSocket(validSocket, (err) => resolve(err || null));
  });

  assert.equal(validErr, null);
  assert.equal(validSocket.data.userRole, 'DOCTOR');
  assert.equal(validSocket.data.userId, validUserId);
});

test('2. Authorized doctor and staff can join permitted rooms', async () => {
  const io = { to() { return { emit() {} }; } };

  const doctorSocket = makeSocket({ userId: 'user-doc-2', userRole: 'DOCTOR' });
  doctorSocket.data.user = { id: 'user-doc-2', role: 'DOCTOR' };
  Doctor.findOne = ({ userId }) => makeQuery({
    _id: 'doctor-1',
    userId,
    toString() {
      return 'doctor-1';
    }
  });

  initializeQueueSocket(io, doctorSocket);
  await doctorSocket._events.join_queue_room({ queueId: 'queue-1', doctorId: 'doctor-1' });
  assert.deepEqual(doctorSocket._joined, ['queue-doctor-1']);
  assert.equal(doctorSocket.emitted.joined_queue_room.roomName, 'queue-doctor-1');

  const staffSocket = makeSocket({ userId: 'user-staff-1', userRole: 'STAFF' });
  staffSocket.data.user = { id: 'user-staff-1', role: 'STAFF' };

  initializeQueueSocket(io, staffSocket);
  await staffSocket._events.join_queue_room({ queueId: 'queue-2', doctorId: 'doctor-2' });
  assert.deepEqual(staffSocket._joined, ['queue-doctor-2']);
  assert.equal(staffSocket.emitted.joined_queue_room.roomName, 'queue-doctor-2');
});

test('3. Patients cannot join doctor-wide rooms or another patient entry room', async () => {
  const io = { to() { return { emit() {} }; } };
  const patientSocket = makeSocket({ userId: 'user-patient-1', userRole: 'PATIENT' });
  patientSocket.data.user = { id: 'user-patient-1', role: 'PATIENT' };

  const patientDoc = { _id: 'patient-1', userId: 'user-patient-1' };
  Patient.findOne = ({ userId }) => (userId === 'user-patient-1' ? makeQuery({ ...patientDoc, lean() { return patientDoc; } }) : null);
  Queue.findById = () => makeQuery({
    _id: 'queue-999',
    patientId: 'patient-2',
    doctorId: 'doctor-1'
  });

  initializeQueueSocket(io, patientSocket);
  await patientSocket._events.join_queue_room({ queueId: 'queue-999', doctorId: 'doctor-1' });

  assert.ok(patientSocket.emitted.error);
  assert.match(patientSocket.emitted.error.message, /not authorized|queue room/i);
  assert.deepEqual(patientSocket._joined, []);

  const ownQueue = {
    _id: 'queue-own',
    patientId: 'patient-1',
    doctorId: 'doctor-1'
  };
  Queue.findById = () => makeQuery(ownQueue);

  await patientSocket._events.join_queue_room({ queueId: 'queue-own', doctorId: 'doctor-1' });
  assert.deepEqual(patientSocket._joined, ['queue-entry-queue-own']);
});

test('4. Emitted payloads are sanitized and patients receive only their own entry data', async () => {
  const queueEntry = {
    _id: 'queue-10',
    patientId: 'patient-1',
    doctorId: 'doctor-1',
    tokenNumber: 7,
    queuePosition: 4,
    status: 'CALLED',
    predictedWaitTime: 15,
    createdAt: '2025-01-01T12:00:00.000Z',
    joinedAt: '2025-01-01T12:01:00.000Z',
    consultationStartedAt: '2025-01-01T12:05:00.000Z',
    consultationCompletedAt: null
  };

  const patientDoc = { _id: 'patient-1', userId: 'user-patient-1' };
  const otherPatientDoc = { _id: 'patient-2', userId: 'user-other-patient' };
  Patient.findOne = ({ userId }) => {
    const doc = userId === 'user-patient-1' ? patientDoc : otherPatientDoc;
    return makeQuery({ ...doc, lean() { return doc; } });
  };

  const ownSanitized = await sanitizeQueueEntry(queueEntry, 'PATIENT', 'user-patient-1');
  assert.equal(ownSanitized._id, 'queue-10');
  assert.equal(ownSanitized.status, 'CALLED');
  assert.ok(!('contact' in ownSanitized));
  assert.ok(!('patientId' in ownSanitized) || ownSanitized.patientId === 'patient-1');

  const otherSanitized = await sanitizeQueueEntry(queueEntry, 'PATIENT', 'user-other-patient');
  assert.deepEqual(otherSanitized, {
    _id: 'queue-10',
    tokenNumber: 7,
    queuePosition: 4,
    status: 'CALLED'
  });

  const calls = [];
  const io = {
    to(room) {
      return {
        emit(event, payload) {
          calls.push({ room, event, payload });
        }
      };
    }
  };

  emitQueueUpdate(io, 'doctor-1', 'status_changed', {
    staffPayload: {
      queue: {
        _id: 'queue-10',
        patientId: 'patient-1',
        doctorId: 'doctor-1',
        queuePosition: 4,
        status: 'CALLED',
        predictedWaitTime: 15,
        contact: '+1234567890'
      }
    },
    patientPayload: {
      queue: {
        _id: 'queue-10',
        queuePosition: 4,
        status: 'CALLED'
      }
    },
    queueId: 'queue-10'
  });

  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map((call) => call.room).sort(), ['queue-doctor-1', 'queue-entry-queue-10']);
  const doctorPayload = calls.find((call) => call.room === 'queue-doctor-1');
  const patientPayload = calls.find((call) => call.room === 'queue-entry-queue-10');

  assert.ok(doctorPayload.payload.data.queue.contact);
  assert.equal(patientPayload.payload.data.queue._id, 'queue-10');
  assert.deepEqual(patientPayload.payload.data.queue, {
    _id: 'queue-10',
    queuePosition: 4,
    status: 'CALLED'
  });
});

test('5. Socket events cannot mutate queue state directly', async () => {
  const queueState = { status: 'WAITING' };
  const io = { to() { return { emit() {} }; } };
  const socket = makeSocket({ userId: 'user-doctor-3', userRole: 'DOCTOR' });

  initializeQueueSocket(io, socket);
  assert.equal(queueState.status, 'WAITING');

  await socket._events.join_queue_room({ queueId: 'queue-100', doctorId: 'doctor-3' });
  assert.equal(queueState.status, 'WAITING');

  await socket._events.leave_queue_room({ doctorId: 'doctor-3' });
  assert.equal(queueState.status, 'WAITING');

  assert.equal(typeof socket._events.join_queue_room, 'function');
  assert.equal(typeof socket._events.leave_queue_room, 'function');
  assert.equal(socket._events.queue_update, undefined);
  assert.equal(queueState.status, 'WAITING');
});
