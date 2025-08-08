const express = require('express');
const { body, validationResult } = require('express-validator');
const { postgresPool } = require('../config/database');
const { protect, optionalAuth } = require('../middleware/auth');
const logger = require('../utils/logger');

const router = express.Router();

// @desc    Get all forums
// @route   GET /api/forums
// @access  Public
router.get('/', async (req, res) => {
  try {
    const result = await postgresPool.query(
      `SELECT f.*, 
              COUNT(DISTINCT p.id) as post_count,
              COUNT(DISTINCT c.id) as comment_count
       FROM forums f
       LEFT JOIN posts p ON f.id = p.forum_id AND p.is_active = true
       LEFT JOIN comments c ON p.id = c.post_id AND c.is_active = true
       WHERE f.is_active = true
       GROUP BY f.id
       ORDER BY f.name`
    );

    res.json({
      success: true,
      data: result.rows
    });
  } catch (error) {
    logger.error('Get forums error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get forum by ID
// @route   GET /api/forums/:id
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await postgresPool.query(
      `SELECT f.*, 
              COUNT(DISTINCT p.id) as post_count,
              COUNT(DISTINCT c.id) as comment_count
       FROM forums f
       LEFT JOIN posts p ON f.id = p.forum_id AND p.is_active = true
       LEFT JOIN comments c ON p.id = c.post_id AND c.is_active = true
       WHERE f.id = $1 AND f.is_active = true
       GROUP BY f.id`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Forum not found'
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    logger.error('Get forum error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get posts in forum
// @route   GET /api/forums/:id/posts
// @access  Public
router.get('/:id/posts', [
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

    const { id } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;

    // Check if forum exists
    const forumResult = await postgresPool.query(
      'SELECT id FROM forums WHERE id = $1 AND is_active = true',
      [id]
    );

    if (forumResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Forum not found'
      });
    }

    // Get posts with author info
    const postsResult = await postgresPool.query(
      `SELECT p.*, 
              u.username as author_username,
              u.is_anonymous as author_is_anonymous,
              COUNT(c.id) as comment_count
       FROM posts p
       LEFT JOIN users u ON p.author_id = u.id
       LEFT JOIN comments c ON p.id = c.post_id AND c.is_active = true
       WHERE p.forum_id = $1 AND p.is_active = true
       GROUP BY p.id, u.username, u.is_anonymous
       ORDER BY p.created_at DESC
       LIMIT $2 OFFSET $3`,
      [id, limit, offset]
    );

    // Get total count
    const countResult = await postgresPool.query(
      'SELECT COUNT(*) FROM posts WHERE forum_id = $1 AND is_active = true',
      [id]
    );

    const totalPosts = parseInt(countResult.rows[0].count);
    const totalPages = Math.ceil(totalPosts / limit);

    res.json({
      success: true,
      data: {
        posts: postsResult.rows,
        pagination: {
          page,
          limit,
          totalPosts,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1
        }
      }
    });
  } catch (error) {
    logger.error('Get forum posts error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Create new post
// @route   POST /api/forums/:id/posts
// @access  Private
router.post('/:id/posts', [
  protect,
  body('title')
    .isLength({ min: 5, max: 255 })
    .withMessage('Title must be between 5 and 255 characters'),
  body('content')
    .isLength({ min: 10 })
    .withMessage('Content must be at least 10 characters long'),
  body('isAnonymous')
    .optional()
    .isBoolean()
    .withMessage('isAnonymous must be a boolean')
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

    const { id } = req.params;
    const { title, content, isAnonymous = false } = req.body;

    // Check if forum exists
    const forumResult = await postgresPool.query(
      'SELECT id FROM forums WHERE id = $1 AND is_active = true',
      [id]
    );

    if (forumResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Forum not found'
      });
    }

    // Create post
    const result = await postgresPool.query(
      `INSERT INTO posts (forum_id, author_id, title, content, is_anonymous, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
       RETURNING *`,
      [id, req.user.id, title, content, isAnonymous]
    );

    const post = result.rows[0];

    logger.info(`New post created in forum ${id} by user ${req.user.id}`);

    res.status(201).json({
      success: true,
      data: post
    });
  } catch (error) {
    logger.error('Create post error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get post by ID
// @route   GET /api/posts/:id
// @access  Public
router.get('/posts/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Get post with author info
    const postResult = await postgresPool.query(
      `SELECT p.*, 
              u.username as author_username,
              u.is_anonymous as author_is_anonymous,
              f.name as forum_name
       FROM posts p
       LEFT JOIN users u ON p.author_id = u.id
       LEFT JOIN forums f ON p.forum_id = f.id
       WHERE p.id = $1 AND p.is_active = true`,
      [id]
    );

    if (postResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Post not found'
      });
    }

    const post = postResult.rows[0];

    // Increment view count
    await postgresPool.query(
      'UPDATE posts SET view_count = view_count + 1 WHERE id = $1',
      [id]
    );

    // Get comments for this post
    const commentsResult = await postgresPool.query(
      `SELECT c.*, 
              u.username as author_username,
              u.is_anonymous as author_is_anonymous
       FROM comments c
       LEFT JOIN users u ON c.author_id = u.id
       WHERE c.post_id = $1 AND c.is_active = true
       ORDER BY c.created_at ASC`,
      [id]
    );

    res.json({
      success: true,
      data: {
        post,
        comments: commentsResult.rows
      }
    });
  } catch (error) {
    logger.error('Get post error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Add comment to post
// @route   POST /api/posts/:id/comments
// @access  Private
router.post('/posts/:id/comments', [
  protect,
  body('content')
    .isLength({ min: 1, max: 1000 })
    .withMessage('Comment must be between 1 and 1000 characters'),
  body('parentCommentId')
    .optional()
    .isUUID()
    .withMessage('parentCommentId must be a valid UUID'),
  body('isAnonymous')
    .optional()
    .isBoolean()
    .withMessage('isAnonymous must be a boolean')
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

    const { id } = req.params;
    const { content, parentCommentId, isAnonymous = false } = req.body;

    // Check if post exists
    const postResult = await postgresPool.query(
      'SELECT id FROM posts WHERE id = $1 AND is_active = true',
      [id]
    );

    if (postResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Post not found'
      });
    }

    // If this is a reply, check if parent comment exists
    if (parentCommentId) {
      const parentResult = await postgresPool.query(
        'SELECT id FROM comments WHERE id = $1 AND post_id = $2 AND is_active = true',
        [parentCommentId, id]
      );

      if (parentResult.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Parent comment not found'
        });
      }
    }

    // Create comment
    const result = await postgresPool.query(
      `INSERT INTO comments (post_id, author_id, parent_comment_id, content, is_anonymous, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
       RETURNING *`,
      [id, req.user.id, parentCommentId || null, content, isAnonymous]
    );

    const comment = result.rows[0];

    logger.info(`New comment added to post ${id} by user ${req.user.id}`);

    res.status(201).json({
      success: true,
      data: comment
    });
  } catch (error) {
    logger.error('Create comment error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Report a post
// @route   POST /api/posts/:id/report
// @access  Private
router.post('/posts/:id/report', [
  protect,
  body('reason')
    .isIn(['inappropriate', 'spam', 'harassment', 'misinformation', 'other'])
    .withMessage('Invalid reason'),
  body('description')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Description must be less than 500 characters')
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

    const { id } = req.params;
    const { reason, description } = req.body;

    // Check if post exists
    const postResult = await postgresPool.query(
      'SELECT id FROM posts WHERE id = $1 AND is_active = true',
      [id]
    );

    if (postResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Post not found'
      });
    }

    // Check if user already reported this post
    const existingReport = await postgresPool.query(
      'SELECT id FROM post_reports WHERE post_id = $1 AND reporter_id = $2',
      [id, req.user.id]
    );

    if (existingReport.rows.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'You have already reported this post'
      });
    }

    // Create report
    await postgresPool.query(
      `INSERT INTO post_reports (post_id, reporter_id, reason, description)
       VALUES ($1, $2, $3, $4)`,
      [id, req.user.id, reason, description]
    );

    logger.info(`Post ${id} reported by user ${req.user.id} for reason: ${reason}`);

    res.json({
      success: true,
      message: 'Post reported successfully'
    });
  } catch (error) {
    logger.error('Report post error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Report a comment
// @route   POST /api/comments/:id/report
// @access  Private
router.post('/comments/:id/report', [
  protect,
  body('reason')
    .isIn(['inappropriate', 'spam', 'harassment', 'misinformation', 'other'])
    .withMessage('Invalid reason'),
  body('description')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Description must be less than 500 characters')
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

    const { id } = req.params;
    const { reason, description } = req.body;

    // Check if comment exists
    const commentResult = await postgresPool.query(
      'SELECT id FROM comments WHERE id = $1 AND is_active = true',
      [id]
    );

    if (commentResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Comment not found'
      });
    }

    // Check if user already reported this comment
    const existingReport = await postgresPool.query(
      'SELECT id FROM comment_reports WHERE comment_id = $1 AND reporter_id = $2',
      [id, req.user.id]
    );

    if (existingReport.rows.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'You have already reported this comment'
      });
    }

    // Create report
    await postgresPool.query(
      `INSERT INTO comment_reports (comment_id, reporter_id, reason, description)
       VALUES ($1, $2, $3, $4)`,
      [id, req.user.id, reason, description]
    );

    logger.info(`Comment ${id} reported by user ${req.user.id} for reason: ${reason}`);

    res.json({
      success: true,
      message: 'Comment reported successfully'
    });
  } catch (error) {
    logger.error('Report comment error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

module.exports = router; 