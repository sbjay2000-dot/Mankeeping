const express = require('express');
const { body, validationResult } = require('express-validator');
const { postgresPool } = require('../config/database');
const { protect } = require('../middleware/auth');
const logger = require('../utils/logger');

const router = express.Router();

// @desc    Create journal entry
// @route   POST /api/journal
// @access  Private
router.post('/', [
  protect,
  body('title')
    .optional()
    .isLength({ max: 255 })
    .withMessage('Title must be less than 255 characters'),
  body('content')
    .isLength({ min: 1, max: 10000 })
    .withMessage('Content must be between 1 and 10000 characters'),
  body('moodScore')
    .optional()
    .isInt({ min: 1, max: 10 })
    .withMessage('Mood score must be between 1 and 10'),
  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),
  body('isPrivate')
    .optional()
    .isBoolean()
    .withMessage('isPrivate must be a boolean')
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

    const { title, content, moodScore, tags, isPrivate = true } = req.body;

    // Create journal entry
    const result = await postgresPool.query(
      `INSERT INTO journal_entries (user_id, title, content, mood_score, tags, is_private, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
       RETURNING *`,
      [req.user.id, title, content, moodScore, tags || [], isPrivate]
    );

    const journalEntry = result.rows[0];

    logger.info(`Journal entry created by user ${req.user.id}`);

    res.status(201).json({
      success: true,
      data: journalEntry
    });
  } catch (error) {
    logger.error('Create journal entry error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get journal entries
// @route   GET /api/journal
// @access  Private
router.get('/', [
  protect,
  body('page').optional().isInt({ min: 1 }),
  body('limit').optional().isInt({ min: 1, max: 50 }),
  body('search').optional().isLength({ max: 100 }),
  body('tags').optional().isArray(),
  body('startDate').optional().isISO8601(),
  body('endDate').optional().isISO8601()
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
    const { search, tags, startDate, endDate } = req.query;

    let whereClause = 'WHERE user_id = $1';
    let queryParams = [req.user.id];
    let paramIndex = 2;

    if (search) {
      whereClause += ` AND (title ILIKE $${paramIndex} OR content ILIKE $${paramIndex})`;
      queryParams.push(`%${search}%`);
      paramIndex++;
    }

    if (tags && tags.length > 0) {
      whereClause += ` AND tags && $${paramIndex}`;
      queryParams.push(tags);
      paramIndex++;
    }

    if (startDate) {
      whereClause += ` AND created_at >= $${paramIndex}`;
      queryParams.push(startDate);
      paramIndex++;
    }

    if (endDate) {
      whereClause += ` AND created_at <= $${paramIndex}`;
      queryParams.push(endDate);
      paramIndex++;
    }

    // Get journal entries
    const entriesResult = await postgresPool.query(
      `SELECT * FROM journal_entries 
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...queryParams, limit, offset]
    );

    // Get total count
    const countResult = await postgresPool.query(
      `SELECT COUNT(*) FROM journal_entries ${whereClause}`,
      queryParams
    );

    const totalEntries = parseInt(countResult.rows[0].count);
    const totalPages = Math.ceil(totalEntries / limit);

    res.json({
      success: true,
      data: {
        entries: entriesResult.rows,
        pagination: {
          page,
          limit,
          totalEntries,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1
        }
      }
    });
  } catch (error) {
    logger.error('Get journal entries error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get journal entry by ID
// @route   GET /api/journal/:id
// @access  Private
router.get('/:id', protect, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await postgresPool.query(
      'SELECT * FROM journal_entries WHERE id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Journal entry not found'
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    logger.error('Get journal entry error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Update journal entry
// @route   PUT /api/journal/:id
// @access  Private
router.put('/:id', [
  protect,
  body('title')
    .optional()
    .isLength({ max: 255 })
    .withMessage('Title must be less than 255 characters'),
  body('content')
    .optional()
    .isLength({ min: 1, max: 10000 })
    .withMessage('Content must be between 1 and 10000 characters'),
  body('moodScore')
    .optional()
    .isInt({ min: 1, max: 10 })
    .withMessage('Mood score must be between 1 and 10'),
  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),
  body('isPrivate')
    .optional()
    .isBoolean()
    .withMessage('isPrivate must be a boolean')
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
    const { title, content, moodScore, tags, isPrivate } = req.body;

    // Check if entry exists and belongs to user
    const existingEntry = await postgresPool.query(
      'SELECT id FROM journal_entries WHERE id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    if (existingEntry.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Journal entry not found'
      });
    }

    // Build update query dynamically
    const updateFields = [];
    const updateValues = [];
    let paramIndex = 1;

    if (title !== undefined) {
      updateFields.push(`title = $${paramIndex}`);
      updateValues.push(title);
      paramIndex++;
    }

    if (content !== undefined) {
      updateFields.push(`content = $${paramIndex}`);
      updateValues.push(content);
      paramIndex++;
    }

    if (moodScore !== undefined) {
      updateFields.push(`mood_score = $${paramIndex}`);
      updateValues.push(moodScore);
      paramIndex++;
    }

    if (tags !== undefined) {
      updateFields.push(`tags = $${paramIndex}`);
      updateValues.push(tags);
      paramIndex++;
    }

    if (isPrivate !== undefined) {
      updateFields.push(`is_private = $${paramIndex}`);
      updateValues.push(isPrivate);
      paramIndex++;
    }

    updateFields.push(`updated_at = NOW()`);

    const result = await postgresPool.query(
      `UPDATE journal_entries 
       SET ${updateFields.join(', ')}
       WHERE id = $${paramIndex} AND user_id = $${paramIndex + 1}
       RETURNING *`,
      [...updateValues, id, req.user.id]
    );

    const updatedEntry = result.rows[0];

    logger.info(`Journal entry updated by user ${req.user.id}: ${id}`);

    res.json({
      success: true,
      data: updatedEntry
    });
  } catch (error) {
    logger.error('Update journal entry error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Delete journal entry
// @route   DELETE /api/journal/:id
// @access  Private
router.delete('/:id', protect, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if entry exists and belongs to user
    const existingEntry = await postgresPool.query(
      'SELECT id FROM journal_entries WHERE id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    if (existingEntry.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Journal entry not found'
      });
    }

    // Delete the entry
    await postgresPool.query(
      'DELETE FROM journal_entries WHERE id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    logger.info(`Journal entry deleted by user ${req.user.id}: ${id}`);

    res.json({
      success: true,
      message: 'Journal entry deleted successfully'
    });
  } catch (error) {
    logger.error('Delete journal entry error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get journal analytics
// @route   GET /api/journal/analytics
// @access  Private
router.get('/analytics', [
  protect,
  body('period').optional().isIn(['week', 'month', 'year', 'all']),
  body('startDate').optional().isISO8601(),
  body('endDate').optional().isISO8601()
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

    const { period = 'month', startDate, endDate } = req.query;

    let dateFilter = '';
    let queryParams = [req.user.id];

    if (startDate && endDate) {
      dateFilter = 'AND created_at BETWEEN $2 AND $3';
      queryParams.push(startDate, endDate);
    } else {
      // Default period filtering
      const now = new Date();
      let start;
      
      switch (period) {
        case 'week':
          start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        case 'month':
          start = new Date(now.getFullYear(), now.getMonth(), 1);
          break;
        case 'year':
          start = new Date(now.getFullYear(), 0, 1);
          break;
        default: // 'all'
          start = new Date(0);
      }
      
      dateFilter = 'AND created_at >= $2';
      queryParams.push(start);
    }

    // Get total entries
    const totalResult = await postgresPool.query(
      `SELECT COUNT(*) as total_entries
       FROM journal_entries 
       WHERE user_id = $1 ${dateFilter}`,
      queryParams
    );

    // Get average mood score
    const moodResult = await postgresPool.query(
      `SELECT AVG(mood_score) as average_mood
       FROM journal_entries 
       WHERE user_id = $1 ${dateFilter} AND mood_score IS NOT NULL`,
      queryParams
    );

    // Get most common tags
    const tagsResult = await postgresPool.query(
      `SELECT unnest(tags) as tag, COUNT(*) as count
       FROM journal_entries 
       WHERE user_id = $1 ${dateFilter}
       AND tags IS NOT NULL
       GROUP BY tag
       ORDER BY count DESC
       LIMIT 10`,
      queryParams
    );

    // Get entries by month
    const monthlyResult = await postgresPool.query(
      `SELECT DATE_TRUNC('month', created_at) as month, COUNT(*) as count
       FROM journal_entries 
       WHERE user_id = $1 ${dateFilter}
       GROUP BY DATE_TRUNC('month', created_at)
       ORDER BY month DESC
       LIMIT 12`,
      queryParams
    );

    const analytics = {
      totalEntries: parseInt(totalResult.rows[0]?.total_entries || 0),
      averageMood: parseFloat(moodResult.rows[0]?.average_mood || 0).toFixed(1),
      topTags: tagsResult.rows,
      monthlyEntries: monthlyResult.rows
    };

    res.json({
      success: true,
      data: analytics
    });
  } catch (error) {
    logger.error('Get journal analytics error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

module.exports = router; 