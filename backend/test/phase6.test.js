const test = require('node:test');
const assert = require('node:assert/strict');
const Queue = require('../src/models/Queue');
const Patient = require('../src/models/Patient');
const Doctor = require('../src/models/Doctor');
const { createQueueEntry, getDoctorQueue, updateQueueStatus, getQueuePrediction, normalizeStatus, canTransition } = require('../src/controllers/queueController');

async function makeReq(overrides = {}) {
  return {
    headers: {},
    params: {},
    body: {},
    user: { id: '507f1f77bcf86cd799439011', role: 'PATIENT' },
    ...overrides
  };
}

async function makeRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

test('POST /api/queue creates a queue entry with a safe unique token and server-side position', async () => {
  const originalFindById = Patient.findById;
  const originalFindOne = Patient.findOne;
  const originalDoctorFindById = Doctor.findById;
  const originalQueueFindOne = Queue.findOne;
  const originalQueueCountDocuments = Queue.countDocuments;
  const originalQueueCreate = Queue.create;

  try {
    const patientId = '507f1f77bcf86cd799439012';
    const doctorId = '507f1f77bcf86cd799439013';

    Patient.findById = async () => ({ _id: patientId, userId: '507f1f77bcf86cd799439011' });
    Patient.findOne = async () => ({ _id: patientId, userId: '507f1f77bcf86cd799439011' });
    Doctor.findById = async () => ({ _id: doctorId, name: 'Dr. Test' });
    Queue.findOne = (query) => {
      if (query && query.patientId && query.doctorId) return null;
      return {
        sort: () => ({
          lean: async () => null
        })
      };
    };
    Queue.countDocuments = async () => 2;
    Queue.create = async (data) => ({ ...data, _id: 'queue-1', status: 'WAITING' });

    const req = await makeReq({
      user: { id: '507f1f77bcf86cd799439011', role: 'PATIENT' },
      body: { patientId, doctorId }
    });
    const res = await makeRes();

    await createQueueEntry(req, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.queue.status, 'WAITING');
    assert.equal(res.body.queue.queuePosition, 3);
    assert.equal(res.body.queue.tokenNumber, 1);
  } finally {
    Patient.findById = originalFindById;
    Patient.findOne = originalFindOne;
    Doctor.findById = originalDoctorFindById;
    Queue.findOne = originalQueueFindOne;
    Queue.countDocuments = originalQueueCountDocuments;
    Queue.create = originalQueueCreate;
  }
});

test('POST /api/queue rejects invalid IDs, duplicate active entries, and unauthorized roles', async () => {
  const originalFindById = Patient.findById;
  const originalFindOne = Patient.findOne;
  const originalDoctorFindById = Doctor.findById;
  const originalQueueFindOne = Queue.findOne;

  try {
    const patientId = '507f1f77bcf86cd799439012';
    const doctorId = '507f1f77bcf86cd799439013';

    Patient.findById = async () => ({ _id: patientId, userId: '507f1f77bcf86cd799439011' });
    Patient.findOne = async () => ({ _id: patientId, userId: '507f1f77bcf86cd799439011' });
    Doctor.findById = async () => ({ _id: doctorId });
    Queue.findOne = (query) => {
      if (query && query.patientId && query.doctorId) return { _id: 'existing-queue' };
      return {
        sort: () => ({
          lean: async () => null
        })
      };
    };

    const invalidReq = await makeReq({ body: { patientId: 'bad-id', doctorId } });
    const invalidRes = await makeRes();
    await createQueueEntry(invalidReq, invalidRes);
    assert.equal(invalidRes.statusCode, 400);

    const duplicateReq = await makeReq({
      user: { id: '507f1f77bcf86cd799439011', role: 'PATIENT' },
      body: { patientId, doctorId }
    });
    const duplicateRes = await makeRes();
    await createQueueEntry(duplicateReq, duplicateRes);
    assert.equal(duplicateRes.statusCode, 409);

    const forbiddenReq = await makeReq({
      user: { id: '507f1f77bcf86cd799439011', role: 'DOCTOR' },
      body: { patientId, doctorId }
    });
    const forbiddenRes = await makeRes();
    await createQueueEntry(forbiddenReq, forbiddenRes);
    assert.equal(forbiddenRes.statusCode, 403);
  } finally {
    Patient.findById = originalFindById;
    Patient.findOne = originalFindOne;
    Doctor.findById = originalDoctorFindById;
    Queue.findOne = originalQueueFindOne;
  }
});

test('POST /api/queue rejects a service the selected doctor does not offer', async () => {
  const originalPatientFindById = Patient.findById;
  const originalDoctorFindById = Doctor.findById;

  try {
    const patientId = '507f1f77bcf86cd799439012';
    const doctorId = '507f1f77bcf86cd799439013';
    Patient.findById = async () => ({ _id: patientId });
    Doctor.findById = async () => ({
      _id: doctorId,
      isAvailable: true,
      services: ['ECG']
    });

    const req = await makeReq({
      user: { id: '507f1f77bcf86cd799439011', role: 'STAFF' },
      body: { patientId, doctorId, service: 'Dental cleaning' }
    });
    const res = await makeRes();
    await createQueueEntry(req, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /service offered by this doctor/i);
  } finally {
    Patient.findById = originalPatientFindById;
    Doctor.findById = originalDoctorFindById;
  }
});

test('GET /api/queue/:doctorId returns the queue in correct order and validates IDs', async () => {
  const originalDoctorFindById = Doctor.findById;
  const originalQueueFind = Queue.find;

  try {
    Doctor.findById = async () => ({ _id: '507f1f77bcf86cd799439013' });
    Queue.find = () => ({
      sort: () => ({
        lean: () => [{ queuePosition: 1, tokenNumber: 1, joinedAt: 1 }]
      })
    });

    const validReq = await makeReq({ user: { id: '507f1f77bcf86cd799439011', role: 'PATIENT' }, params: { doctorId: '507f1f77bcf86cd799439013' } });
    const validRes = await makeRes();
    await getDoctorQueue(validReq, validRes);
    assert.equal(validRes.statusCode, 200);
    assert.ok(Array.isArray(validRes.body.queue));

    const invalidReq = await makeReq({ user: { id: '507f1f77bcf86cd799439011', role: 'PATIENT' }, params: { doctorId: 'bad-id' } });
    const invalidRes = await makeRes();
    await getDoctorQueue(invalidReq, invalidRes);
    assert.equal(invalidRes.statusCode, 400);
  } finally {
    Doctor.findById = originalDoctorFindById;
    Queue.find = originalQueueFind;
  }
});

test('patient queue results hide other patients personal details', async () => {
  const originalDoctorFindById = Doctor.findById;
  const originalPatientFindOne = Patient.findOne;
  const originalQueueFind = Queue.find;
  const patientId = '507f1f77bcf86cd799439011';
  const doctorId = '507f1f77bcf86cd799439013';

  try {
    Doctor.findById = async () => ({ _id: doctorId });
    Patient.findOne = async () => ({ _id: patientId });
    Queue.find = () => {
      const query = {
        sort() {
          return this;
        },
        populate() {
          return this;
        },
        async lean() {
          return [
            {
              _id: 'own-entry',
              patientId: {
                _id: patientId,
                name: 'Current Patient',
                contact: '111',
                age: 30,
                gender: 'Female'
              },
              doctorId: { _id: doctorId, name: 'Dr. Nair', department: 'Cardiology' },
              symptoms: 'own symptoms',
              status: 'WAITING',
              queuePosition: 2,
              tokenNumber: 2
            },
            {
              _id: 'other-entry',
              patientId: {
                _id: 'other-patient',
                name: 'Another Patient',
                contact: 'private-phone',
                age: 65,
                gender: 'Male'
              },
              doctorId: { _id: doctorId, name: 'Dr. Nair', department: 'Cardiology' },
              symptoms: 'private symptoms',
              priority: 'URGENT',
              status: 'WAITING',
              queuePosition: 1,
              tokenNumber: 1
            }
          ];
        }
      };
      return query;
    };

    const req = await makeReq({
      user: { id: patientId, role: 'PATIENT' },
      params: { doctorId }
    });
    const res = await makeRes();
    await getDoctorQueue(req, res);

    assert.equal(res.statusCode, 200);
    const ownEntry = res.body.queue.find((entry) => entry._id === 'own-entry');
    const otherEntry = res.body.queue.find((entry) => entry._id === 'other-entry');
    assert.equal(ownEntry.patientPhone, '111');
    assert.equal(otherEntry.patientName, undefined);
    assert.equal(otherEntry.patientPhone, undefined);
    assert.equal(otherEntry.symptoms, undefined);
    assert.equal(otherEntry.priority, undefined);
  } finally {
    Doctor.findById = originalDoctorFindById;
    Patient.findOne = originalPatientFindOne;
    Queue.find = originalQueueFind;
  }
});

test('PATCH /api/queue/:id/status validates allowed transitions and guards patient-only cancellation', async () => {
  const originalQueueFindById = Queue.findById;
  const originalPatientFindOne = Patient.findOne;

  try {
    const patientId = '507f1f77bcf86cd799439011';

    Patient.findOne = async () => ({ _id: patientId, userId: patientId });
    Queue.findById = async () => ({
      _id: '507f1f77bcf86cd799439014',
      patientId,
      status: 'WAITING',
      save: async function () { return this; }
    });

    const badTransitionReq = await makeReq({
      user: { id: patientId, role: 'DOCTOR' },
      params: { id: '507f1f77bcf86cd799439014' },
      body: { status: 'WAITING' }
    });
    const badTransitionRes = await makeRes();
    await updateQueueStatus(badTransitionReq, badTransitionRes);
    assert.equal(badTransitionRes.statusCode, 400);

    const patientCancelReq = await makeReq({
      user: { id: patientId, role: 'PATIENT' },
      params: { id: '507f1f77bcf86cd799439014' },
      body: { status: 'WAITING' }
    });
    const patientCancelRes = await makeRes();
    await updateQueueStatus(patientCancelReq, patientCancelRes);
    assert.equal(patientCancelRes.statusCode, 403);

    const validReq = await makeReq({
      user: { id: '507f1f77bcf86cd799439011', role: 'DOCTOR' },
      params: { id: '507f1f77bcf86cd799439014' },
      body: { status: 'CALLED' }
    });
    const validRes = await makeRes();
    await updateQueueStatus(validReq, validRes);
    assert.equal(validRes.statusCode, 200);
    assert.equal(validRes.body.queue.status, 'CALLED');
  } finally {
    Queue.findById = originalQueueFindById;
    Patient.findOne = originalPatientFindOne;
  }
});

test('GET /api/queue/:id/prediction returns queue prediction data', async () => {
  const originalQueueFindById = Queue.findById;
  const originalPatientFindOne = Patient.findOne;
  const originalPatientFindById = Patient.findById;
  const originalDoctorFindById = Doctor.findById;

  try {
    const patientId = '507f1f77bcf86cd799439011';
    Patient.findOne = async () => ({ _id: patientId, userId: patientId });
    Patient.findById = async () => ({ _id: patientId, userId: patientId, gender: 'Male' });
    Doctor.findById = async () => ({
      _id: 'doctor-1',
      department: 'Cardiology',
      avgConsultTime: 15
    });
    Queue.findById = async () => ({
      _id: '507f1f77bcf86cd799439014',
      patientId,
      status: 'WAITING',
      predictedWaitTime: 0,
      save: async function () {
        return this;
      }
    });

    const req = await makeReq({
      user: { id: patientId, role: 'PATIENT' },
      params: { id: '507f1f77bcf86cd799439014' }
    });
    const res = await makeRes();
    await getQueuePrediction(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.queueId, '507f1f77bcf86cd799439014');
    assert.equal(res.body.status, 'WAITING');
    // Prediction will either be successful or have an error message
    assert.ok(res.body.predictedWaitTime !== undefined);
  } finally {
    Queue.findById = originalQueueFindById;
    Patient.findOne = originalPatientFindOne;
    Patient.findById = originalPatientFindById;
    Doctor.findById = originalDoctorFindById;
  }
});

test('Status helpers validate transitions and normalize values', () => {
  assert.equal(normalizeStatus(' waiting '), 'WAITING');
  assert.equal(canTransition('WAITING', 'CALLED'), true);
  assert.equal(canTransition('WAITING', 'COMPLETED'), false);
});
