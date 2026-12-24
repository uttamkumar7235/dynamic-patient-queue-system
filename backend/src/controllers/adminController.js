const mongoose = require('mongoose');
const Doctor = require('../models/Doctor');
const User = require('../models/User');
const { hashPassword } = require('../utils/auth');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function validationError(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function parseAccountFields(body, { creating = false, role }) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!name || name.length < 2 || name.length > 100) {
    throw validationError('Name must be between 2 and 100 characters');
  }
  if (!EMAIL_PATTERN.test(email)) {
    throw validationError('Please provide a valid email address');
  }
  if (creating && password.length < 8) {
    throw validationError('Password must be at least 8 characters long');
  }
  if (!creating && password && password.length < 8) {
    throw validationError('Password must be at least 8 characters long');
  }

  const fields = { name, email, role };
  if (body.phone !== undefined) {
    if (typeof body.phone !== 'string' || body.phone.trim().length > 30) {
      throw validationError('Phone number cannot exceed 30 characters');
    }
    fields.phone = body.phone.trim();
  }
  if (role === 'STAFF' && body.department !== undefined) {
    if (typeof body.department !== 'string' || body.department.trim().length > 100) {
      throw validationError('Department cannot exceed 100 characters');
    }
    fields.department = body.department.trim();
  }
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== 'boolean') {
      throw validationError('isActive must be a boolean');
    }
    fields.isActive = body.isActive;
  }

  return { fields, password };
}

function parseDoctorFields(body, { creating = false } = {}) {
  const fields = {};
  const requiredStringFields = ['department'];

  for (const key of requiredStringFields) {
    if (creating || body[key] !== undefined) {
      const value = typeof body[key] === 'string' ? body[key].trim() : '';
      if (value.length < 2 || value.length > 100) {
        throw validationError('Department must be between 2 and 100 characters');
      }
      fields[key] = value;
    }
  }

  for (const key of ['specialization', 'roomNumber']) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== 'string' || body[key].trim().length > 100) {
        throw validationError(`${key} cannot exceed 100 characters`);
      }
      fields[key] = body[key].trim();
    }
  }

  if (body.services !== undefined || creating) {
    if (!Array.isArray(body.services) || body.services.length > 30) {
      throw validationError('Services must be a list of up to 30 service names');
    }
    const services = body.services.map((service) =>
      typeof service === 'string' ? service.trim() : ''
    );
    if (services.some((service) => !service || service.length > 100)) {
      throw validationError('Each service must be between 1 and 100 characters');
    }
    if (new Set(services).size !== services.length) {
      throw validationError('Services must not contain duplicates');
    }
    fields.services = services;
  }

  if (body.avgConsultTime !== undefined || creating) {
    const duration = Number(body.avgConsultTime);
    if (!Number.isFinite(duration) || duration < 1 || duration > 300) {
      throw validationError('Consultation duration must be between 1 and 300 minutes');
    }
    fields.avgConsultTime = duration;
  }

  for (const key of ['shiftStart', 'shiftEnd']) {
    if (body[key] !== undefined || creating) {
      const value = typeof body[key] === 'string' ? body[key].trim() : '';
      if (value && !TIME_PATTERN.test(value)) {
        throw validationError(`${key} must use HH:mm format`);
      }
      fields[key] = value;
    }
  }

  for (const key of ['isAvailable', 'isActive']) {
    if (body[key] !== undefined || (creating && key === 'isActive')) {
      if (body[key] !== undefined && typeof body[key] !== 'boolean') {
        throw validationError(`${key} must be a boolean`);
      }
      fields[key] = body[key] !== false;
    }
  }

  return fields;
}

function handleAdminError(res, error, fallbackMessage) {
  const status = error.status || (error.code === 11000 ? 409 : 500);
  const message =
    error.code === 11000
      ? 'An account with this email already exists'
      : error.message || fallbackMessage;
  return res.status(status).json({ message });
}

async function listDoctors(req, res) {
  try {
    const doctors = await Doctor.find({})
      .populate('userId', 'name email phone isActive')
      .sort({ name: 1 });
    return res.status(200).json({ doctors });
  } catch (error) {
    return handleAdminError(res, error, 'Unable to fetch doctor directory');
  }
}

async function createDoctor(req, res) {
  let user;
  try {
    const { fields: accountFields, password } = parseAccountFields(req.body, {
      creating: true,
      role: 'DOCTOR'
    });
    const doctorFields = parseDoctorFields(req.body, { creating: true });

    if (await User.findOne({ email: accountFields.email })) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }
    user = await User.create({
      ...accountFields,
      passwordHash: await hashPassword(password)
    });
    const doctor = await Doctor.create({
      ...doctorFields,
      isAvailable:
        accountFields.isActive === false ? false : doctorFields.isAvailable,
      userId: user._id,
      name: user.name
    });

    return res.status(201).json({ doctor: { ...doctor.toJSON(), userId: user.toJSON() } });
  } catch (error) {
    if (user?._id) {
      try {
        await User.deleteOne({ _id: user._id });
      } catch (cleanupError) {
        console.error('Unable to remove the account created for a failed doctor profile.', cleanupError);
      }
    }
    return handleAdminError(res, error, 'Unable to create doctor account');
  }
}

async function updateDoctor(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid doctor ID' });
  }
  let provisionedUser;
  try {
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) return res.status(404).json({ message: 'Doctor not found' });
    let user = doctor.userId ? await User.findById(doctor.userId) : null;
    if (user && user.role !== 'DOCTOR') {
      return res.status(409).json({ message: 'Doctor profile is not linked to a doctor account' });
    }

    const accountFields = parseAccountFields(req.body, {
      creating: !user,
      role: 'DOCTOR'
    });
    const doctorFields = parseDoctorFields(req.body);
    const duplicate = await User.findOne({
      email: accountFields.fields.email,
      ...(user ? { _id: { $ne: user._id } } : {})
    });
    if (duplicate) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }

    if (!user) {
      user = await User.create({
        ...accountFields.fields,
        passwordHash: await hashPassword(accountFields.password)
      });
      provisionedUser = user;
      doctor.userId = user._id;
    }

    user.name = accountFields.fields.name;
    user.email = accountFields.fields.email;
    if (accountFields.fields.phone !== undefined) user.phone = accountFields.fields.phone;
    if (accountFields.fields.isActive !== undefined) {
      user.isActive = accountFields.fields.isActive;
      doctor.isActive = accountFields.fields.isActive;
    }
    if (accountFields.password) user.passwordHash = await hashPassword(accountFields.password);
    Object.assign(doctor, doctorFields);
    if (!user.isActive) doctor.isAvailable = false;
    doctor.name = user.name;

    await user.save();
    await doctor.save();
    return res.status(200).json({
      doctor: { ...doctor.toJSON(), userId: user.toJSON() }
    });
  } catch (error) {
    if (provisionedUser?._id) {
      try {
        await User.deleteOne({ _id: provisionedUser._id });
      } catch (cleanupError) {
        console.error('Unable to remove the account created for a failed doctor profile update.', cleanupError);
      }
    }
    return handleAdminError(res, error, 'Unable to update doctor');
  }
}

async function listStaff(req, res) {
  try {
    const staff = await User.find({ role: 'STAFF' }).select('-passwordHash').sort({ name: 1 });
    return res.status(200).json({ staff });
  } catch (error) {
    return handleAdminError(res, error, 'Unable to fetch staff directory');
  }
}

async function createStaff(req, res) {
  try {
    const { fields, password } = parseAccountFields(req.body, {
      creating: true,
      role: 'STAFF'
    });
    const existing = await User.findOne({ email: fields.email });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }
    const staff = await User.create({
      ...fields,
      passwordHash: await hashPassword(password)
    });
    return res.status(201).json({ staff: staff.toJSON() });
  } catch (error) {
    return handleAdminError(res, error, 'Unable to create staff account');
  }
}

async function updateStaff(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid staff ID' });
  }
  if (req.params.id === req.user.id && req.body?.isActive === false) {
    return res.status(409).json({ message: 'You cannot deactivate your own administrator account' });
  }
  try {
    const staff = await User.findOne({ _id: req.params.id, role: 'STAFF' });
    if (!staff) return res.status(404).json({ message: 'Staff account not found' });

    const { fields, password } = parseAccountFields(req.body, { role: 'STAFF' });
    const duplicate = await User.findOne({
      email: fields.email,
      _id: { $ne: staff._id }
    });
    if (duplicate) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }

    Object.assign(staff, fields);
    if (password) staff.passwordHash = await hashPassword(password);
    await staff.save();
    return res.status(200).json({ staff: staff.toJSON() });
  } catch (error) {
    return handleAdminError(res, error, 'Unable to update staff account');
  }
}

module.exports = {
  listDoctors,
  createDoctor,
  updateDoctor,
  listStaff,
  createStaff,
  updateStaff,
  parseAccountFields,
  parseDoctorFields
};
