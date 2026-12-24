const express = require('express');
const User = require('../models/User');
const { registerUser, loginUser } = require('../controllers/authController');
const { authenticate, authorize } = require('../middleware/auth');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const result = await registerUser({ UserModel: User, body: req.body });

    return res.status(201).json({
      message: 'Registration successful',
      token: result.token,
      user: result.user
    });
  } catch (error) {
    const status = error.status || 500;
    return res.status(status).json({
      message: error.message || 'Registration failed'
    });
  }
});

router.post('/login', async (req, res) => {
  try {
    const result = await loginUser({ UserModel: User, body: req.body });

    return res.status(200).json({
      message: 'Login successful',
      token: result.token,
      user: result.user
    });
  } catch (error) {
    const status = error.status || 500;
    return res.status(status).json({
      message: error.message || 'Login failed'
    });
  }
});

router.get('/me', authenticate, async (req, res) => {
  try {
    const user = { ...req.user };
    if (req.user.role === 'PATIENT') {
      const patient = await Patient.findOne({ userId: req.user.id }).lean();
      if (patient) user.patientId = patient._id.toString();
    }
    if (req.user.role === 'DOCTOR') {
      const doctor = await Doctor.findOne({ userId: req.user.id }).lean();
      if (doctor) {
        user.doctorId = doctor._id.toString();
        user.department = doctor.department;
        user.specialization = doctor.department;
      }
    }
    return res.status(200).json({ user });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to load current user' });
  }
});

router.get('/doctor-only', authenticate, authorize('DOCTOR'), (req, res) => {
  return res.status(200).json({ message: 'Doctor access granted', user: req.user });
});

router.get('/staff-only', authenticate, authorize('STAFF'), (req, res) => {
  return res.status(200).json({ message: 'Staff access granted', user: req.user });
});

module.exports = router;
