const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const {
  createQueueEntry,
  getDoctorQueue,
  updateQueueStatus,
  getQueuePrediction
} = require('../controllers/queueController');

const router = express.Router();

router.post('/', authenticate, authorize('PATIENT', 'STAFF'), createQueueEntry);
router.get('/:doctorId', authenticate, authorize('PATIENT', 'DOCTOR', 'STAFF', 'ADMIN'), getDoctorQueue);
router.patch('/:id/status', authenticate, authorize('PATIENT', 'DOCTOR', 'STAFF', 'ADMIN'), updateQueueStatus);
router.get('/:id/prediction', authenticate, authorize('PATIENT', 'DOCTOR', 'STAFF', 'ADMIN'), getQueuePrediction);

module.exports = router;
