const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { createPatient, getPatientById, getMyPatient, listPatients } = require('../controllers/patientController');

const router = express.Router();

router.post('/', authenticate, authorize('PATIENT', 'STAFF'), createPatient);
router.get('/', authenticate, authorize('STAFF'), listPatients);
router.get('/me', authenticate, authorize('PATIENT'), getMyPatient);
router.get('/:id', authenticate, authorize('PATIENT', 'DOCTOR', 'STAFF'), getPatientById);

module.exports = router;
