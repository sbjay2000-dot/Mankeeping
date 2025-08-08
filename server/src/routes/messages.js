const express = require('express');
const { body, validationResult } = require('express-validator');
const { postgresPool } = require('../config/database');
const { protect } = require('../middleware/auth');
const logger = require('../utils/logger');

const router = express.Router();

// @desc    Get user conversations
// @route   GET /api/messages
// @access  Private
router.get('/', [
  protect,
  body('page').optional().isInt({ min: 1 }),
  body('limit').optional().isInt({ min: 1, max: 50 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;

    // Get conversations (unique users the current user has messaged with)
    const conversationsResult = await postgresPool.query(
      `SELECT DISTINCT 
              CASE 
                WHEN m.sender_id = $1 THEN m.recipient_id
                ELSE m.sender_id
              END as other_user_id,
              u.username as other_username,
              u.is_anonymous as other_is_anonymous,
              MAX(m.created_at) as last_message_time,
              COUNT(*) as message_count
       FROM messages m
       LEFT JOIN users u ON (
         CASE 
           WHEN m.sender_id = $1 THEN m.recipient_id
           ELSE m.sender_id
         END = u.id
       )
       WHERE m.sender_id = $1 OR m.recipient_id = $1
       GROUP BY other_user_id, u.username, u.is_anonymous
       ORDER BY last_message_time DESC
       LIMIT $2 OFFSET $3`,
      [req.user.id, limit, offset]
    );

    // Get total conversation count
    const countResult = await postgresPool.query(
      `SELECT COUNT(DISTINCT 
         CASE 
           WHEN sender_id = $1 THEN recipient_id
           ELSE sender_id
         END) as total_conversations
       FROM messages
       WHERE sender_id = $1 OR recipient_id = $1`,
      [req.user.id]
    );

    const totalConversations = parseInt(countResult.rows[0].total_conversations);
    const totalPages = Math.ceil(totalConversations / limit);

    res.json({
      success: true,
      data: {
        conversations: conversationsResult.rows,
        pagination: {
          page,
          limit,
          totalConversations,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1
        }
      }
    });
  } catch (error) {
    logger.error('Get conversations error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get messages with a specific user
// @route   GET /api/messages/:userId
// @access  Private
router.get('/:userId', [
  protect,
  body('page').optional().isInt({ min: 1 }),
  body('limit').optional().isInt({ min: 1, max: 100 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { userId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const offset = (page - 1) * limit;

    // Check if the other user exists
    const userResult = await postgresPool.query(
      'SELECT id, username, is_anonymous FROM users WHERE id = $1 AND is_active = true',
      [userId]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    const otherUser = userResult.rows[0];

    // Get messages between the two users
    const messagesResult = await postgresPool.query(
      `SELECT m.*, 
              s.username as sender_username,
              s.is_anonymous as sender_is_anonymous,
              r.username as recipient_username,
              r.is_anonymous as recipient_is_anonymous
       FROM messages m
       LEFT JOIN users s ON m.sender_id = s.id
       LEFT JOIN users r ON m.recipient_id = r.id
       WHERE (m.sender_id = $1 AND m.recipient_id = $2)
          OR (m.sender_id = $2 AND m.recipient_id = $1)
       ORDER BY m.created_at DESC
       LIMIT $3 OFFSET $4`,
      [req.user.id, userId, limit, offset]
    );

    // Mark messages as read
    await postgresPool.query(
      `UPDATE messages 
       SET is_read = true
       WHERE sender_id = $1 AND recipient_id = $2 AND is_read = false`,
      [userId, req.user.id]
    );

    // Get total message count
    const countResult = await postgresPool.query(
      `SELECT COUNT(*) as total_messages
       FROM messages
       WHERE (sender_id = $1 AND recipient_id = $2)
          OR (sender_id = $2 AND recipient_id = $1)`,
      [req.user.id, userId]
    );

    const totalMessages = parseInt(countResult.rows[0].total_messages);
    const totalPages = Math.ceil(totalMessages / limit);

    res.json({
      success: true,
      data: {
        otherUser,
        messages: messagesResult.rows.reverse(), // Show oldest first
        pagination: {
          page,
          limit,
          totalMessages,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1
        }
      }
    });
  } catch (error) {
    logger.error('Get messages error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Send a message
// @route   POST /api/messages
// @access  Private
router.post('/', [
  protect,
  body('recipientId')
    .isUUID()
    .withMessage('Recipient ID must be a valid UUID'),
  body('content')
    .isLength({ min: 1, max: 1000 })
    .withMessage('Message content must be between 1 and 1000 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { recipientId, content } = req.body;

    // Check if recipient exists and is active
    const recipientResult = await postgresPool.query(
      'SELECT id, username FROM users WHERE id = $1 AND is_active = true',
      [recipientId]
    );

    if (recipientResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Recipient not found'
      });
    }

    // Prevent sending message to self
    if (recipientId === req.user.id) {
      return res.status(400).json({
        success: false,
        error: 'Cannot send message to yourself'
      });
    }

    // Create message
    const result = await postgresPool.query(
      `INSERT INTO messages (sender_id, recipient_id, content, created_at)
       VALUES ($1, $2, $3, NOW())
       RETURNING *`,
      [req.user.id, recipientId, content]
    );

    const message = result.rows[0];

    logger.info(`Message sent from user ${req.user.id} to user ${recipientId}`);

    res.status(201).json({
      success: true,
      data: message
    });
  } catch (error) {
    logger.error('Send message error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Mark messages as read
// @route   PUT /api/messages/:userId/read
// @access  Private
router.put('/:userId/read', protect, async (req, res) => {
  try {
    const { userId } = req.params;

    // Mark all unread messages from this user as read
    const result = await postgresPool.query(
      `UPDATE messages 
       SET is_read = true
       WHERE sender_id = $1 AND recipient_id = $2 AND is_read = false
       RETURNING id`,
      [userId, req.user.id]
    );

    logger.info(`Messages marked as read by user ${req.user.id} from user ${userId}`);

    res.json({
      success: true,
      data: {
        updatedCount: result.rows.length
      }
    });
  } catch (error) {
    logger.error('Mark messages as read error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get unread message count
// @route   GET /api/messages/unread/count
// @access  Private
router.get('/unread/count', protect, async (req, res) => {
  try {
    const result = await postgresPool.query(
      `SELECT COUNT(*) as unread_count
       FROM messages
       WHERE recipient_id = $1 AND is_read = false`,
      [req.user.id]
    );

    const unreadCount = parseInt(result.rows[0].unread_count);

    res.json({
      success: true,
      data: {
        unreadCount
      }
    });
  } catch (error) {
    logger.error('Get unread count error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Delete a message
// @route   DELETE /api/messages/:messageId
// @access  Private
router.delete('/:messageId', protect, async (req, res) => {
  try {
    const { messageId } = req.params;

    // Check if message exists and belongs to user
    const messageResult = await postgresPool.query(
      'SELECT id FROM messages WHERE id = $1 AND sender_id = $2',
      [messageId, req.user.id]
    );

    if (messageResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Message not found or you do not have permission to delete it'
      });
    }

    // Delete the message
    await postgresPool.query(
      'DELETE FROM messages WHERE id = $1 AND sender_id = $2',
      [messageId, req.user.id]
    );

    logger.info(`Message ${messageId} deleted by user ${req.user.id}`);

    res.json({
      success: true,
      message: 'Message deleted successfully'
    });
  } catch (error) {
    logger.error('Delete message error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

module.exports = router; 