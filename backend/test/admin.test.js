const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createDoctor,
  createStaff,
  parseAccountFields,
  parseDoctorFields,
  updateDoctor,
  updateStaff
} = require('../src/controllers/adminController');
const User = require('../src/models/User');
const Doctor = require('../src/models/Doctor');

function makeResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}

test('administrator account forms enforce a fixed role and account validation', () => {
  const parsed = parseAccountFields(
    {
      name: 'Dr. Nair',
      email: '  nair@example.org ',
      password: 'secure-password',
      role: 'ADMIN'
    },
    { creating: true, role: 'DOCTOR' }
  );

  assert.equal(parsed.fields.role, 'DOCTOR');
  assert.equal(parsed.fields.email, 'nair@example.org');
  assert.throws(
    () =>
      parseAccountFields(
        { name: 'Staff User', email: 'staff@example.org', password: 'short' },
        { creating: true, role: 'STAFF' }
      ),
    /at least 8 characters/
  );
});

test('doctor management validates services, working hours, and consultation duration', () => {
  const parsed = parseDoctorFields(
    {
      department: 'Cardiology',
      specialization: 'Cardiology',
      services: ['Consultation', 'ECG'],
      avgConsultTime: 20,
      shiftStart: '09:00',
      shiftEnd: '17:00'
    },
    { creating: true }
  );

  assert.deepEqual(parsed.services, ['Consultation', 'ECG']);
  assert.equal(parsed.avgConsultTime, 20);
  assert.throws(
    () =>
      parseDoctorFields(
        {
          department: 'Cardiology',
          services: [],
          avgConsultTime: 20,
          shiftStart: '9am',
          shiftEnd: '17:00'
        },
        { creating: true }
      ),
    /HH:mm/
  );
  assert.equal(User.schema.path('role').enumValues.includes('ADMIN'), true);
  assert.equal(Doctor.schema.path('services').instance, 'Array');
});

test('administrator creation provisions linked doctor and staff accounts without returning hashes', async () => {
  const originalUserFindOne = User.findOne;
  const originalUserCreate = User.create;
  const originalDoctorCreate = Doctor.create;
  const storedUsers = [];
  let nextId = 0;

  try {
    User.findOne = async () => null;
    User.create = async (data) => {
      const user = {
        _id: `managed-user-${++nextId}`,
        ...data,
        toJSON() {
          const { passwordHash, ...safeUser } = this;
          return safeUser;
        }
      };
      storedUsers.push(user);
      return user;
    };
    Doctor.create = async (data) => ({
      ...data,
      _id: 'managed-doctor-1',
      toJSON() {
        return { ...this };
      }
    });

    const doctorResponse = makeResponse();
    await createDoctor(
      {
        body: {
          name: 'Dr. Nair',
          email: 'doctor@example.org',
          password: 'secure-password',
          department: 'Cardiology',
          specialization: 'Cardiology',
          services: ['Consultation'],
          avgConsultTime: 20,
          shiftStart: '09:00',
          shiftEnd: '17:00'
        }
      },
      doctorResponse
    );
    assert.equal(doctorResponse.statusCode, 201);
    assert.equal(doctorResponse.body.doctor.userId.role, 'DOCTOR');
    assert.equal(doctorResponse.body.doctor.userId.passwordHash, undefined);
    assert.equal(storedUsers[0].role, 'DOCTOR');
    assert.match(storedUsers[0].passwordHash, /^\$2[aby]?\$/);

    const staffResponse = makeResponse();
    await createStaff(
      {
        body: {
          name: 'Front Desk',
          email: 'staff@example.org',
          password: 'secure-password',
          department: 'Outpatient'
        }
      },
      staffResponse
    );
    assert.equal(staffResponse.statusCode, 201);
    assert.equal(staffResponse.body.staff.role, 'STAFF');
    assert.equal(staffResponse.body.staff.passwordHash, undefined);
  } finally {
    User.findOne = originalUserFindOne;
    User.create = originalUserCreate;
    Doctor.create = originalDoctorCreate;
  }
});

test('doctor and staff deactivation disables login and doctor availability', async () => {
  const originalUserFindById = User.findById;
  const originalUserFindOne = User.findOne;
  const originalDoctorFindById = Doctor.findById;
  const userId = '507f1f77bcf86cd799439011';
  const doctorId = '507f1f77bcf86cd799439012';
  const staffId = '507f1f77bcf86cd799439013';
  const doctorUser = {
    _id: userId,
    role: 'DOCTOR',
    name: 'Dr. Nair',
    email: 'doctor@example.org',
    isActive: true,
    save: async function () {
      return this;
    },
    toJSON() {
      const { passwordHash, ...safeUser } = this;
      return safeUser;
    }
  };
  const doctorProfile = {
    _id: doctorId,
    userId,
    name: 'Dr. Nair',
    department: 'Cardiology',
    services: ['ECG'],
    avgConsultTime: 20,
    shiftStart: '09:00',
    shiftEnd: '17:00',
    isAvailable: true,
    isActive: true,
    save: async function () {
      return this;
    },
    toJSON() {
      return { ...this };
    }
  };
  const staffUser = {
    _id: staffId,
    role: 'STAFF',
    name: 'Front Desk',
    email: 'staff@example.org',
    isActive: true,
    save: async function () {
      return this;
    },
    toJSON() {
      const { passwordHash, ...safeUser } = this;
      return safeUser;
    }
  };

  try {
    User.findById = async () => doctorUser;
    User.findOne = async (query) => (query.role === 'STAFF' ? staffUser : null);
    Doctor.findById = async () => doctorProfile;

    const doctorResponse = makeResponse();
    await updateDoctor(
      {
        params: { id: doctorId },
        body: {
          name: 'Dr. Nair',
          email: 'doctor@example.org',
          phone: '',
          department: 'Cardiology',
          specialization: 'Cardiology',
          services: ['ECG'],
          avgConsultTime: 20,
          shiftStart: '09:00',
          shiftEnd: '17:00',
          isAvailable: true,
          isActive: false
        }
      },
      doctorResponse
    );
    assert.equal(doctorResponse.statusCode, 200);
    assert.equal(doctorUser.isActive, false);
    assert.equal(doctorProfile.isActive, false);
    assert.equal(doctorProfile.isAvailable, false);

    const staffResponse = makeResponse();
    await updateStaff(
      {
        params: { id: staffId },
        user: { id: '507f1f77bcf86cd799439099' },
        body: {
          name: 'Front Desk',
          email: 'staff@example.org',
          phone: '',
          department: 'Outpatient',
          isActive: false
        }
      },
      staffResponse
    );
    assert.equal(staffResponse.statusCode, 200);
    assert.equal(staffUser.isActive, false);
  } finally {
    User.findById = originalUserFindById;
    User.findOne = originalUserFindOne;
    Doctor.findById = originalDoctorFindById;
  }
});
