const express = require('express');
const { body, validationResult } = require('express-validator');
const { postgresPool } = require('../config/database');
const { protect } = require('../middleware/auth');
const logger = require('../utils/logger');

const router = express.Router();

// @desc    Log mood entry
// @route   POST /api/mood-tracker
// @access  Private
router.post('/', [
  protect,
  body('moodScore')
    .isInt({ min: 1, max: 10 })
    .withMessage('Mood score must be between 1 and 10'),
  body('moodDescription')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Mood description must be less than 500 characters'),
  body('activities')
    .optional()
    .isArray()
    .withMessage('Activities must be an array'),
  body('notes')
    .optional()
    .isLength({ max: 1000 })
    .withMessage('Notes must be less than 1000 characters')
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

    const { moodScore, moodDescription, activities, notes } = req.body;

    // Check if user already logged mood today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const existingEntry = await postgresPool.query(
      'SELECT id FROM mood_entries WHERE user_id = $1 AND created_at >= $2 AND created_at < $3',
      [req.user.id, today, tomorrow]
    );

    if (existingEntry.rows.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'You have already logged your mood today. You can update it instead.'
      });
    }

    // Create mood entry
    const result = await postgresPool.query(
      `INSERT INTO mood_entries (user_id, mood_score, mood_description, activities, notes, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       RETURNING *`,
      [req.user.id, moodScore, moodDescription, activities || [], notes]
    );

    const moodEntry = result.rows[0];

    logger.info(`Mood entry logged by user ${req.user.id}: score ${moodScore}`);

    res.status(201).json({
      success: true,
      data: moodEntry
    });
  } catch (error) {
    logger.error('Log mood entry error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get mood history
// @route   GET /api/mood-tracker
// @access  Private
router.get('/', [
  protect,
  body('page').optional().isInt({ min: 1 }),
  body('limit').optional().isInt({ min: 1, max: 100 }),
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
    const limit = parseInt(req.query.limit) || 30;
    const offset = (page - 1) * limit;
    const { startDate, endDate } = req.query;

    let whereClause = 'WHERE user_id = $1';
    let queryParams = [req.user.id];
    let paramIndex = 2;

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

    // Get mood entries
    const entriesResult = await postgresPool.query(
      `SELECT * FROM mood_entries 
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...queryParams, limit, offset]
    );

    // Get total count
    const countResult = await postgresPool.query(
      `SELECT COUNT(*) FROM mood_entries ${whereClause}`,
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
    logger.error('Get mood history error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get mood analytics
// @route   GET /api/mood-tracker/analytics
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

    // Get average mood score
    const avgResult = await postgresPool.query(
      `SELECT AVG(mood_score) as average_mood
       FROM mood_entries 
       WHERE user_id = $1 ${dateFilter}`,
      queryParams
    );

    // Get mood distribution
    const distributionResult = await postgresPool.query(
      `SELECT mood_score, COUNT(*) as count
       FROM mood_entries 
       WHERE user_id = $1 ${dateFilter}
       GROUP BY mood_score
       ORDER BY mood_score`,
      queryParams
    );

    // Get recent trend (last 7 days)
    const trendResult = await postgresPool.query(
      `SELECT DATE(created_at) as date, AVG(mood_score) as avg_mood
       FROM mood_entries 
       WHERE user_id = $1 
       AND created_at >= NOW() - INTERVAL '7 days'
       GROUP BY DATE(created_at)
       ORDER BY date`,
      [req.user.id]
    );

    // Get most common activities
    const activitiesResult = await postgresPool.query(
      `SELECT unnest(activities) as activity, COUNT(*) as count
       FROM mood_entries 
       WHERE user_id = $1 ${dateFilter}
       AND activities IS NOT NULL
       GROUP BY activity
       ORDER BY count DESC
       LIMIT 10`,
      queryParams
    );

    // Get streak information
    const streakResult = await postgresPool.query(
      `WITH daily_entries AS (
         SELECT DATE(created_at) as entry_date
         FROM mood_entries 
         WHERE user_id = $1
         ORDER BY created_at DESC
       ),
       consecutive_days AS (
         SELECT entry_date,
                ROW_NUMBER() OVER (ORDER BY entry_date DESC) as rn,
                DATE(entry_date) - (ROW_NUMBER() OVER (ORDER BY entry_date DESC) || ' days')::INTERVAL as grp
         FROM daily_entries
       )
       SELECT COUNT(*) as current_streak
       FROM consecutive_days
       WHERE grp = (SELECT grp FROM consecutive_days WHERE entry_date = CURRENT_DATE)`,
      [req.user.id]
    );

    const analytics = {
      averageMood: parseFloat(avgResult.rows[0]?.average_mood || 0).toFixed(1),
      moodDistribution: distributionResult.rows,
      recentTrend: trendResult.rows,
      topActivities: activitiesResult.rows,
      currentStreak: parseInt(streakResult.rows[0]?.current_streak || 0),
      totalEntries: parseInt(avgResult.rows[0]?.count || 0)
    };

    res.json({
      success: true,
      data: analytics
    });
  } catch (error) {
    logger.error('Get mood analytics error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Update today's mood entry
// @route   PUT /api/mood-tracker/today
// @access  Private
router.put('/today', [
  protect,
  body('moodScore')
    .isInt({ min: 1, max: 10 })
    .withMessage('Mood score must be between 1 and 10'),
  body('moodDescription')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Mood description must be less than 500 characters'),
  body('activities')
    .optional()
    .isArray()
    .withMessage('Activities must be an array'),
  body('notes')
    .optional()
    .isLength({ max: 1000 })
    .withMessage('Notes must be less than 1000 characters')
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

    const { moodScore, moodDescription, activities, notes } = req.body;

    // Find today's entry
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const existingEntry = await postgresPool.query(
      'SELECT id FROM mood_entries WHERE user_id = $1 AND created_at >= $2 AND created_at < $3',
      [req.user.id, today, tomorrow]
    );

    if (existingEntry.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'No mood entry found for today. Please create a new entry instead.'
      });
    }

    // Update the entry
    const result = await postgresPool.query(
      `UPDATE mood_entries 
       SET mood_score = $1, mood_description = $2, activities = $3, notes = $4
       WHERE id = $5
       RETURNING *`,
      [moodScore, moodDescription, activities || [], notes, existingEntry.rows[0].id]
    );

    const updatedEntry = result.rows[0];

    logger.info(`Mood entry updated by user ${req.user.id}: score ${moodScore}`);

    res.json({
      success: true,
      data: updatedEntry
    });
  } catch (error) {
    logger.error('Update mood entry error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get today's mood entry
// @route   GET /api/mood-tracker/today
// @access  Private
router.get('/today', protect, async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const result = await postgresPool.query(
      'SELECT * FROM mood_entries WHERE user_id = $1 AND created_at >= $2 AND created_at < $3',
      [req.user.id, today, tomorrow]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'No mood entry found for today'
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    logger.error('Get today mood entry error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

module.exports = router; 