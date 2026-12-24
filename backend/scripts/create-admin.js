require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('../src/config/db');
const User = require('../src/models/User');
const { hashPassword } = require('../src/utils/auth');

async function createInitialAdmin() {
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) {
    throw new Error(
      'Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD (at least 8 characters) in backend/.env.'
    );
  }
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be set before creating an administrator.');
  }

  await connectDB();
  if (await User.exists({ role: 'ADMIN' })) {
    throw new Error('An administrator already exists; refusing to create another bootstrap account.');
  }

  const email = ADMIN_EMAIL.trim().toLowerCase();
  if (await User.exists({ email })) {
    throw new Error('That email is already in use by another account.');
  }

  const admin = await User.create({
    name: ADMIN_NAME.trim(),
    email,
    passwordHash: await hashPassword(ADMIN_PASSWORD),
    role: 'ADMIN',
    isActive: true
  });
  console.log(`Administrator created: ${admin.email}`);
}

createInitialAdmin()
  .catch((error) => {
    console.error(`Administrator setup failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
