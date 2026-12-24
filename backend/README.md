# Backend (Node.js + Express)

## Setup

1. Install dependencies from this folder:

   ```powershell
   npm install
   ```

2. Copy `.env.example` to `.env`, configure MongoDB, and replace the example
   administrator credentials with a strong, unique password.
3. Create the initial administrator once:

   ```powershell
   npm run create-admin
   ```

   The command refuses to create another bootstrap administrator if one already
   exists. Remove the bootstrap credentials from `.env` after setup.
4. Start the API:

   ```powershell
   npm run dev
   ```

Administrators sign in through the regular login page. Public registration
continues to create patient accounts only. Administrators can create and manage
doctor and staff accounts from the admin dashboard; passwords are stored as
bcrypt hashes and are never returned by the API.

Doctor profiles contain department, services, shift hours, consultation duration,
room, and availability. Patient and staff check-in validates selected services
against the selected doctor's offerings. Queue estimates continue to use the
configured ML service, and status changes use the existing Socket.IO queue rooms.
