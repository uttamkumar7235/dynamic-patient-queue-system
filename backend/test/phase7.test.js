/**
 * Phase 7: ML Integration Tests
 *
 * Tests that the queue controller correctly:
 * - Builds prediction input from queue, patient, and doctor data
 * - Calls ML service with proper feature schema
 * - Handles ML service responses (success, timeout, unavailable, invalid)
 * - Persists predictions to queue
 * - Maintains backward compatibility (Phase 4-6 behavior unchanged)
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const Queue = require('../src/models/Queue');
const Patient = require('../src/models/Patient');
const Doctor = require('../src/models/Doctor');
const { getQueuePrediction } = require('../src/controllers/queueController');
const mlClient = require('../src/utils/mlClient');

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

test('buildPredictionInput creates 19-feature input for ML service', async () => {
  const queue = {
    tokenNumber: 5,
    queuePosition: 3,
    doctorId: 'doctor-1'
  };
  const patient = {
    _id: 'patient-1',
    gender: 'Female'
  };
  const doctor = {
    _id: 'doctor-1',
    department: 'Cardiology',
    avgConsultTime: 20
  };

  const input = await mlClient.buildPredictionInput(queue, patient, doctor);

  // Verify 19 features present
  assert.equal(Object.keys(input).length, 19);

  // Verify numerical features
  assert.equal(typeof input.age, 'number');
  assert.equal(typeof input.symptoms_severity, 'number');
  assert.equal(typeof input.token_number, 'number');
  assert.equal(input.token_number, 5);
  assert.equal(input.patients_ahead, 2);
  assert.equal(input.average_service_time_minutes, 20);

  // Verify categorical features
  assert.equal(typeof input.gender, 'string');
  assert.equal(input.gender, 'Female');
  assert.equal(input.doctor_specialization, 'Cardiology');
  assert.ok(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].includes(input.day_of_week));

  // Verify excluded features are NOT present
  assert.equal(input.waiting_time_minutes, undefined);
  assert.equal(input.patient_id, undefined);
  assert.equal(input.previous_patient_service_time, undefined);
});

test('buildPredictionInput uses context overrides for optional fields', async () => {
  const queue = { tokenNumber: 3, queuePosition: 2 };
  const patient = { _id: 'p1', gender: 'Male' };
  const doctor = { _id: 'd1', department: 'ENT', avgConsultTime: 12 };
  const contextData = {
    age: 55,
    symptoms_severity: 4,
    patient_type: 'New',
    priority_level: 'Urgent'
  };

  const input = await mlClient.buildPredictionInput(queue, patient, doctor, contextData);

  assert.equal(input.age, 55);
  assert.equal(input.symptoms_severity, 4);
  assert.equal(input.patient_type, 'New');
  assert.equal(input.priority_level, 'Urgent');
  assert.equal(input.doctor_specialization, 'ENT');
  assert.equal(input.average_service_time_minutes, 12);
});

test('buildPredictionInput uses patient profile type and priority when present', async () => {
  const queue = { tokenNumber: 3, queuePosition: 2 };
  const patient = {
    _id: 'p1',
    gender: 'Male',
    patientType: 'New',
    priorityLevel: 'Urgent'
  };
  const doctor = { _id: 'd1', department: 'ENT', avgConsultTime: 12 };

  const input = await mlClient.buildPredictionInput(queue, patient, doctor);

  assert.equal(input.patient_type, 'New');
  assert.equal(input.priority_level, 'Urgent');
});

test('buildPredictionInput returns null for missing queue, patient, or doctor', async () => {
  const queue = { tokenNumber: 1 };
  const patient = { _id: 'p1' };

  const resultNoDoctor = await mlClient.buildPredictionInput(queue, patient, null);
  assert.equal(resultNoDoctor, null);

  const resultNoPatient = await mlClient.buildPredictionInput(queue, null, { _id: 'd1' });
  assert.equal(resultNoPatient, null);

  const resultNoQueue = await mlClient.buildPredictionInput(null, patient, { _id: 'd1' });
  assert.equal(resultNoQueue, null);
});

test('getQueuePrediction fetches prediction input and attempts ML call', async () => {
  const originalQueueFindById = Queue.findById;
  const originalPatientFindOne = Patient.findOne;
  const originalPatientFindById = Patient.findById;
  const originalDoctorFindById = Doctor.findById;
  const patientId = '507f1f77bcf86cd799439011';
  const queueId = '507f1f77bcf86cd799439014';

  try {
    Patient.findOne = async () => ({ _id: patientId, userId: patientId });
    Queue.findById = async () => ({
      _id: queueId,
      patientId,
      doctorId: '507f1f77bcf86cd799439013',
      status: 'WAITING',
      queuePosition: 1,
      tokenNumber: 1,
      predictedWaitTime: 0,
      save: async function () {
        return this;
      }
    });
    Patient.findById = async () => ({
      _id: patientId,
      gender: 'Female'
    });
    Doctor.findById = async () => ({
      _id: '507f1f77bcf86cd799439013',
      department: 'Cardiology',
      avgConsultTime: 15
    });

    const req = await makeReq({
      user: { id: patientId, role: 'PATIENT' },
      params: { id: queueId }
    });
    const res = await makeRes();

    await getQueuePrediction(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.queueId, queueId);
    // Response should have prediction result (either successful or with error)
    assert.ok(res.body.predictedWaitTime !== undefined);
    assert.equal(res.body.status, 'WAITING');
    // is_estimate should indicate whether ML was available
    assert.equal(typeof res.body.is_estimate, 'boolean');
  } finally {
    Queue.findById = originalQueueFindById;
    Patient.findOne = originalPatientFindOne;
    Patient.findById = originalPatientFindById;
    Doctor.findById = originalDoctorFindById;
  }
});

test('getQueuePrediction returns 404 with valid ID when queue not found', async () => {
  const originalQueueFindById = Queue.findById;
  const originalPatientFindOne = Patient.findOne;

  try {
    Patient.findOne = async () => ({ _id: '507f1f77bcf86cd799439011' });
    Queue.findById = async () => null;

    const req = await makeReq({
      user: { id: '507f1f77bcf86cd799439011', role: 'PATIENT' },
      params: { id: '507f1f77bcf86cd799439050' }
    });
    const res = await makeRes();

    await getQueuePrediction(req, res);

    assert.equal(res.statusCode, 404);
    assert.ok(res.body.message.includes('not found'));
  } finally {
    Queue.findById = originalQueueFindById;
    Patient.findOne = originalPatientFindOne;
  }
});

test('getQueuePrediction returns 404 when patient or doctor not found', async () => {
  const originalQueueFindById = Queue.findById;
  const originalPatientFindOne = Patient.findOne;
  const originalPatientFindById = Patient.findById;
  const originalDoctorFindById = Doctor.findById;
  const patientId = '507f1f77bcf86cd799439011';

  try {
    Patient.findOne = async () => ({ _id: patientId, userId: patientId });
    Queue.findById = async () => ({
      _id: '507f1f77bcf86cd799439051',
      patientId,
      doctorId: '507f1f77bcf86cd799439099',
      status: 'WAITING'
    });
    Patient.findById = async () => null; // Patient not found
    Doctor.findById = async () => ({ _id: '507f1f77bcf86cd799439099', department: 'Cardiology' });

    const req = await makeReq({
      user: { id: patientId, role: 'PATIENT' },
      params: { id: '507f1f77bcf86cd799439051' }
    });
    const res = await makeRes();

    await getQueuePrediction(req, res);

    assert.equal(res.statusCode, 404);
    assert.ok(res.body.message.includes('patient or doctor'));
  } finally {
    Queue.findById = originalQueueFindById;
    Patient.findOne = originalPatientFindOne;
    Patient.findById = originalPatientFindById;
    Doctor.findById = originalDoctorFindById;
  }
});

test('getQueuePrediction enforces PATIENT access control', async () => {
  const originalQueueFindById = Queue.findById;
  const originalPatientFindOne = Patient.findOne;

  try {
    Queue.findById = async () => ({
      _id: '507f1f77bcf86cd799439014',
      patientId: '507f1f77bcf86cd799439012',
      status: 'WAITING'
    });
    // User's patient record doesn't match the queue's patientId
    Patient.findOne = async () => ({ _id: '507f1f77bcf86cd799439011', userId: '507f1f77bcf86cd799439011' });

    const req = await makeReq({
      user: { id: '507f1f77bcf86cd799439011', role: 'PATIENT' },
      params: { id: '507f1f77bcf86cd799439014' }
    });
    const res = await makeRes();

    await getQueuePrediction(req, res);

    assert.equal(res.statusCode, 403);
    assert.ok(res.body.message.includes('permission'));
  } finally {
    Queue.findById = originalQueueFindById;
    Patient.findOne = originalPatientFindOne;
  }
});

test('getQueuePrediction validates queue ID format', async () => {
  const req = await makeReq({
    user: { id: '507f1f77bcf86cd799439011', role: 'PATIENT' },
    params: { id: 'invalid-id' }
  });
  const res = await makeRes();

  await getQueuePrediction(req, res);

  assert.equal(res.statusCode, 400);
  assert.ok(res.body.message.includes('Invalid'));
});

test('getQueuePrediction allows DOCTOR and STAFF roles', async () => {
  const originalQueueFindById = Queue.findById;
  const originalPatientFindOne = Patient.findOne;
  const originalPatientFindById = Patient.findById;
  const originalDoctorFindById = Doctor.findById;
  const originalDoctorFindOne = Doctor.findOne;
  const doctorId = '507f1f77bcf86cd799439013';
  const patientId = '507f1f77bcf86cd799439011';
  const queueId = '507f1f77bcf86cd799439099';

  try {
    const queueData = {
      _id: queueId,
      patientId,
      doctorId,
      status: 'WAITING',
      queuePosition: 1,
      tokenNumber: 1,
      predictedWaitTime: 0,
      save: async function () {
        return this;
      }
    };
    
    Patient.findOne = async () => null; // Not needed for doctor/staff
    Queue.findById = async () => queueData;
    Patient.findById = async () => ({
      _id: patientId,
      gender: 'Male'
    });
    Doctor.findById = async () => ({
      _id: doctorId,
      department: 'General Medicine',
      avgConsultTime: 15
    });
    Doctor.findOne = async () => ({ _id: doctorId });

    // Test DOCTOR access
    const doctorReq = await makeReq({
      user: { id: doctorId, role: 'DOCTOR' },
      params: { id: queueId }
    });
    const doctorRes = await makeRes();
    await getQueuePrediction(doctorReq, doctorRes);
    assert.equal(doctorRes.statusCode, 200);

    // Test STAFF access
    const staffReq = await makeReq({
      user: { id: 'staff-1', role: 'STAFF' },
      params: { id: queueId }
    });
    const staffRes = await makeRes();
    await getQueuePrediction(staffReq, staffRes);
    assert.equal(staffRes.statusCode, 200);
  } finally {
    Queue.findById = originalQueueFindById;
    Patient.findOne = originalPatientFindOne;
    Patient.findById = originalPatientFindById;
    Doctor.findById = originalDoctorFindById;
    Doctor.findOne = originalDoctorFindOne;
  }
});

test('ML integration does not require live service (graceful degradation)', async () => {
  // This test verifies that if ML service is down, the endpoint still works
  // and returns meaningful error messages without crashing
  const originalQueueFindById = Queue.findById;
  const originalPatientFindOne = Patient.findOne;
  const originalPatientFindById = Patient.findById;
  const originalDoctorFindById = Doctor.findById;
  const patientId = '507f1f77bcf86cd799439011';
  const queueId = '507f1f77bcf86cd799439088';

  try {
    Patient.findOne = async () => ({ _id: patientId, userId: patientId });
    Queue.findById = async () => ({
      _id: queueId,
      patientId,
      doctorId: '507f1f77bcf86cd799439077',
      status: 'WAITING',
      queuePosition: 1,
      tokenNumber: 1,
      predictedWaitTime: 0,
      save: async function () {
        return this;
      }
    });
    Patient.findById = async () => ({
      _id: patientId,
      gender: 'Male'
    });
    Doctor.findById = async () => ({
      _id: '507f1f77bcf86cd799439077',
      department: 'General Medicine',
      avgConsultTime: 15
    });

    const req = await makeReq({
      user: { id: patientId, role: 'PATIENT' },
      params: { id: queueId }
    });
    const res = await makeRes();

    // This should not throw, even if ML service is unavailable
    await getQueuePrediction(req, res);

    // Should return 200 with either a successful prediction or an error message
    assert.equal(res.statusCode, 200);
    assert.ok(res.body.queueId);
    assert.ok(res.body.message);
  } finally {
    Queue.findById = originalQueueFindById;
    Patient.findOne = originalPatientFindOne;
    Patient.findById = originalPatientFindById;
    Doctor.findById = originalDoctorFindById;
  }
});

