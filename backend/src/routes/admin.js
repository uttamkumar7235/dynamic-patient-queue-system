const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const {
  listDoctors,
  createDoctor,
  updateDoctor,
  listStaff,
  createStaff,
  updateStaff
} = require('../controllers/adminController');

const router = express.Router();

router.use(authenticate, authorize('ADMIN'));

router.get('/doctors', listDoctors);
router.post('/doctors', createDoctor);
router.patch('/doctors/:id', updateDoctor);
router.get('/staff', listStaff);
router.post('/staff', createStaff);
router.patch('/staff/:id', updateStaff);

module.exports = router;
