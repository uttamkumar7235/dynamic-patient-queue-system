const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const http = require('http');
const { Server } = require('socket.io');

dotenv.config();

const healthRouter = require('./routes/health');
const authRouter = require('./routes/auth');
const patientRouter = require('./routes/patient');
const doctorRouter = require('./routes/doctor');
const queueRouter = require('./routes/queue');
const adminRouter = require('./routes/admin');
const { connectDB } = require('./config/db');
const { authenticateSocket } = require('./middleware/socketAuth');
const { initializeQueueSocket } = require('./sockets/queueSocket');

const app = express();

const allowedClientOrigins = new Set([
  'http://localhost:3000',
  'http://192.168.43.209:3000',
  process.env.CLIENT_URL || '',
  ...(process.env.CLIENT_URLS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
]);

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedClientOrigins.has(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} is not allowed by CORS`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.use(express.json());

app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/patients', patientRouter);
app.use('/api/doctors', doctorRouter);
app.use('/api/queue', queueRouter);
app.use('/api/admin', adminRouter);

app.get('/', (req, res) => res.json({ message: 'Dynamic Patient Queue Backend' }));

const port = process.env.PORT || 5000;

// Create HTTP server and Socket.IO instance
const server = http.createServer(app);
const io = new Server(server, {
  cors: corsOptions
});

// Socket.IO authentication middleware
io.use(authenticateSocket);

// Socket.IO connection handler
io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}, User: ${socket.data.userId}`);
  // Initialize queue socket handlers
  initializeQueueSocket(io, socket);
  socket.on('disconnect', () => {
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

// Make io accessible to controllers for emitting events
app.locals.io = io;

async function start() {
  try {
    await connectDB();
  } catch (err) {
    console.error('Failed to connect to MongoDB, aborting start.');
    process.exit(1);
  }

  server.listen(port, () => {
    console.log(`Backend server listening on port ${port}`);
  });
}

if (require.main === module) {
  start();
}

module.exports = app;
