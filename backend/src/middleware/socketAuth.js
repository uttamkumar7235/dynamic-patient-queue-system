const { verifyToken } = require('../utils/auth');
const { normalizeUser } = require('../utils/auth');
const User = require('../models/User');

/**
 * Socket.IO authentication middleware
 * Extracts and validates JWT token from socket handshake query or auth headers
 * Attaches user object to socket.data for use in socket event handlers
 */
async function authenticateSocket(socket, next) {
  try {
    // Try Socket.IO auth payload, then handshake query, then Authorization header.
    let token = socket.handshake.auth?.token || socket.handshake.query?.token;

    // Fall back to auth header if not in query
    if (!token && socket.handshake.headers.authorization) {
      const authHeader = socket.handshake.headers.authorization;
      if (authHeader.startsWith('Bearer ')) {
        token = authHeader.substring(7);
      }
    }

    if (!token) {
      return next(new Error('Authentication token required'));
    }

    // Verify and decode token
    const decoded = verifyToken(token);
    if (!decoded || !decoded.id) {
      return next(new Error('Invalid token'));
    }

    // Fetch user from database to get current role and permissions
    const user = await User.findById(decoded.id).select('-passwordHash').lean();
    if (!user) {
      return next(new Error('User not found'));
    }
    if (user.isActive === false) {
      return next(new Error('This account has been deactivated'));
    }

    // Normalize user data and attach to socket
    socket.data.user = normalizeUser(user);
    socket.data.userId = user._id.toString();
    socket.data.userRole = user.role;

    next();
  } catch (error) {
    next(new Error(`Authentication failed: ${error.message}`));
  }
}

module.exports = { authenticateSocket };
