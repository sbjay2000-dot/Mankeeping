const jwt = require('jsonwebtoken');
const { postgresPool } = require('./config/database');
const logger = require('./utils/logger');

const setupWebSocket = (io) => {
  // Authentication middleware for WebSocket connections
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
      
      if (!token) {
        return next(new Error('Authentication error'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      
      // Get user from database
      const result = await postgresPool.query(
        'SELECT id, username, is_anonymous FROM users WHERE id = $1 AND is_active = true',
        [decoded.id]
      );

      if (result.rows.length === 0) {
        return next(new Error('User not found'));
      }

      socket.user = result.rows[0];
      next();
    } catch (error) {
      logger.error('WebSocket authentication error:', error);
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', (socket) => {
    logger.info(`User connected: ${socket.user.username} (${socket.user.id})`);

    // Join user to their personal room
    socket.join(`user:${socket.user.id}`);

    // Handle private messages
    socket.on('send_message', async (data) => {
      try {
        const { recipientId, content } = data;

        if (!recipientId || !content) {
          socket.emit('error', { message: 'Missing required fields' });
          return;
        }

        // Validate recipient exists
        const recipientResult = await postgresPool.query(
          'SELECT id, username FROM users WHERE id = $1 AND is_active = true',
          [recipientId]
        );

        if (recipientResult.rows.length === 0) {
          socket.emit('error', { message: 'Recipient not found' });
          return;
        }

        // Save message to database
        const messageResult = await postgresPool.query(
          `INSERT INTO messages (sender_id, recipient_id, content, created_at)
           VALUES ($1, $2, $3, NOW())
           RETURNING *`,
          [socket.user.id, recipientId, content]
        );

        const message = messageResult.rows[0];

        // Emit to sender
        socket.emit('message_sent', {
          success: true,
          data: {
            ...message,
            sender_username: socket.user.username,
            sender_is_anonymous: socket.user.is_anonymous
          }
        });

        // Emit to recipient
        io.to(`user:${recipientId}`).emit('new_message', {
          success: true,
          data: {
            ...message,
            sender_username: socket.user.username,
            sender_is_anonymous: socket.user.is_anonymous
          }
        });

        logger.info(`Message sent via WebSocket from ${socket.user.id} to ${recipientId}`);
      } catch (error) {
        logger.error('WebSocket send message error:', error);
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // Handle typing indicators
    socket.on('typing_start', (data) => {
      const { recipientId } = data;
      io.to(`user:${recipientId}`).emit('user_typing', {
        userId: socket.user.id,
        username: socket.user.username
      });
    });

    socket.on('typing_stop', (data) => {
      const { recipientId } = data;
      io.to(`user:${recipientId}`).emit('user_stopped_typing', {
        userId: socket.user.id
      });
    });

    // Handle read receipts
    socket.on('mark_read', async (data) => {
      try {
        const { senderId } = data;

        // Mark messages as read in database
        await postgresPool.query(
          `UPDATE messages 
           SET is_read = true
           WHERE sender_id = $1 AND recipient_id = $2 AND is_read = false`,
          [senderId, socket.user.id]
        );

        // Notify sender that messages were read
        io.to(`user:${senderId}`).emit('messages_read', {
          readerId: socket.user.id,
          readerUsername: socket.user.username
        });

        logger.info(`Messages marked as read by ${socket.user.id} from ${senderId}`);
      } catch (error) {
        logger.error('WebSocket mark read error:', error);
        socket.emit('error', { message: 'Failed to mark messages as read' });
      }
    });

    // Handle online status
    socket.on('set_status', (data) => {
      const { status } = data;
      socket.broadcast.emit('user_status_changed', {
        userId: socket.user.id,
        username: socket.user.username,
        status
      });
    });

    // Handle forum notifications
    socket.on('join_forum', (data) => {
      const { forumId } = data;
      socket.join(`forum:${forumId}`);
      logger.info(`User ${socket.user.id} joined forum ${forumId}`);
    });

    socket.on('leave_forum', (data) => {
      const { forumId } = data;
      socket.leave(`forum:${forumId}`);
      logger.info(`User ${socket.user.id} left forum ${forumId}`);
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      logger.info(`User disconnected: ${socket.user.username} (${socket.user.id})`);
      
      // Notify others that user is offline
      socket.broadcast.emit('user_status_changed', {
        userId: socket.user.id,
        username: socket.user.username,
        status: 'offline'
      });
    });
  });

  // Helper function to send notification to specific user
  const sendNotification = (userId, notification) => {
    io.to(`user:${userId}`).emit('notification', notification);
  };

  // Helper function to broadcast to forum
  const broadcastToForum = (forumId, event, data) => {
    io.to(`forum:${forumId}`).emit(event, data);
  };

  // Make these functions available globally
  global.sendNotification = sendNotification;
  global.broadcastToForum = broadcastToForum;

  logger.info('WebSocket server initialized');
};

module.exports = {
  setupWebSocket
}; 