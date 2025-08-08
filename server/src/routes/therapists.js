const express = require('express');
const { body, validationResult } = require('express-validator');
const axios = require('axios');
const cheerio = require('cheerio');
const { postgresPool } = require('../config/database');
const { protect, optionalAuth } = require('../middleware/auth');
const logger = require('../utils/logger');

const router = express.Router();

// @desc    Search therapists
// @route   GET /api/therapists
// @access  Public
router.get('/', [
  body('location').optional().isLength({ max: 100 }),
  body('specialty').optional().isLength({ max: 100 }),
  body('insurance').optional().isLength({ max: 100 }),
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

    const { location, specialty, insurance, page = 1, limit = 20 } = req.query;

    if (!location) {
      return res.status(400).json({
        success: false,
        error: 'Location is required'
      });
    }

    try {
      // Search Psychology Today API (simulated)
      const therapists = await searchPsychologyToday(location, specialty, insurance, page, limit);
      
      res.json({
        success: true,
        data: {
          therapists,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            totalResults: therapists.length,
            hasMore: therapists.length === parseInt(limit)
          }
        }
      });
    } catch (error) {
      logger.error('Therapist search error:', error);
      res.status(500).json({
        success: false,
        error: 'Unable to search therapists at this time'
      });
    }
  } catch (error) {
    logger.error('Therapist search error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get therapist details
// @route   GET /api/therapists/:id
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // In a real implementation, you would fetch from the external API
    // For now, we'll return mock data
    const therapist = await getTherapistDetails(id);

    if (!therapist) {
      return res.status(404).json({
        success: false,
        error: 'Therapist not found'
      });
    }

    res.json({
      success: true,
      data: therapist
    });
  } catch (error) {
    logger.error('Get therapist details error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Add therapist to favorites
// @route   POST /api/therapists/:id/favorite
// @access  Private
router.post('/:id/favorite', [
  protect,
  body('therapistName').isLength({ min: 1, max: 255 }),
  body('therapistSpecialty').optional().isLength({ max: 255 }),
  body('therapistLocation').optional().isLength({ max: 255 })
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
    const { therapistName, therapistSpecialty, therapistLocation } = req.body;

    // Check if already favorited
    const existingFavorite = await postgresPool.query(
      'SELECT id FROM therapist_favorites WHERE user_id = $1 AND therapist_id = $2',
      [req.user.id, id]
    );

    if (existingFavorite.rows.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'Therapist is already in your favorites'
      });
    }

    // Add to favorites
    const result = await postgresPool.query(
      `INSERT INTO therapist_favorites (user_id, therapist_id, therapist_name, therapist_specialty, therapist_location)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [req.user.id, id, therapistName, therapistSpecialty, therapistLocation]
    );

    const favorite = result.rows[0];

    logger.info(`Therapist ${id} added to favorites by user ${req.user.id}`);

    res.status(201).json({
      success: true,
      data: favorite
    });
  } catch (error) {
    logger.error('Add therapist to favorites error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Remove therapist from favorites
// @route   DELETE /api/therapists/:id/favorite
// @access  Private
router.delete('/:id/favorite', protect, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await postgresPool.query(
      'DELETE FROM therapist_favorites WHERE user_id = $1 AND therapist_id = $2 RETURNING id',
      [req.user.id, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Therapist not found in favorites'
      });
    }

    logger.info(`Therapist ${id} removed from favorites by user ${req.user.id}`);

    res.json({
      success: true,
      message: 'Therapist removed from favorites'
    });
  } catch (error) {
    logger.error('Remove therapist from favorites error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get user's favorite therapists
// @route   GET /api/therapists/favorites
// @access  Private
router.get('/favorites', protect, async (req, res) => {
  try {
    const result = await postgresPool.query(
      'SELECT * FROM therapist_favorites WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );

    res.json({
      success: true,
      data: result.rows
    });
  } catch (error) {
    logger.error('Get favorite therapists error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get crisis resources
// @route   GET /api/therapists/crisis-resources
// @access  Public
router.get('/crisis-resources', async (req, res) => {
  try {
    const crisisResources = {
      nationalHotlines: [
        {
          name: 'National Suicide Prevention Lifeline',
          number: '988',
          description: '24/7 crisis support',
          website: 'https://988lifeline.org'
        },
        {
          name: 'Crisis Text Line',
          number: 'Text HOME to 741741',
          description: '24/7 crisis support via text',
          website: 'https://www.crisistextline.org'
        },
        {
          name: 'Veterans Crisis Line',
          number: '1-800-273-8255',
          description: '24/7 support for veterans',
          website: 'https://www.veteranscrisisline.net'
        }
      ],
      localResources: [
        {
          name: 'Emergency Services',
          number: '911',
          description: 'For immediate life-threatening emergencies'
        }
      ],
      onlineResources: [
        {
          name: 'Psychology Today',
          description: 'Find therapists and mental health professionals',
          website: 'https://www.psychologytoday.com'
        },
        {
          name: 'American Psychological Association',
          description: 'Professional organization with therapist finder',
          website: 'https://www.apa.org'
        },
        {
          name: 'GoodTherapy',
          description: 'Therapist directory and mental health resources',
          website: 'https://www.goodtherapy.org'
        }
      ]
    };

    res.json({
      success: true,
      data: crisisResources
    });
  } catch (error) {
    logger.error('Get crisis resources error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// Helper function to search Psychology Today (simulated)
async function searchPsychologyToday(location, specialty, insurance, page, limit) {
  // In a real implementation, you would make API calls to Psychology Today
  // For now, we'll return mock data
  
  const mockTherapists = [
    {
      id: 'pt-001',
      name: 'Dr. Sarah Johnson',
      title: 'Licensed Clinical Psychologist',
      specialty: 'Anxiety, Depression, Trauma',
      location: 'New York, NY',
      distance: '2.3 miles',
      insurance: ['Blue Cross Blue Shield', 'Aetna', 'Cigna'],
      phone: '(555) 123-4567',
      website: 'https://drjohnson.com',
      rating: 4.8,
      reviewCount: 127,
      acceptsNewPatients: true,
      telehealth: true,
      image: 'https://example.com/therapist1.jpg'
    },
    {
      id: 'pt-002',
      name: 'Dr. Michael Chen',
      title: 'Licensed Marriage and Family Therapist',
      specialty: 'Relationships, Couples Therapy, Men\'s Issues',
      location: 'New York, NY',
      distance: '3.1 miles',
      insurance: ['Blue Cross Blue Shield', 'UnitedHealth'],
      phone: '(555) 234-5678',
      website: 'https://michaelchen.com',
      rating: 4.9,
      reviewCount: 89,
      acceptsNewPatients: true,
      telehealth: true,
      image: 'https://example.com/therapist2.jpg'
    },
    {
      id: 'pt-003',
      name: 'Dr. Emily Rodriguez',
      title: 'Licensed Clinical Social Worker',
      specialty: 'PTSD, Veterans, Trauma',
      location: 'New York, NY',
      distance: '1.8 miles',
      insurance: ['Aetna', 'Cigna', 'Medicare'],
      phone: '(555) 345-6789',
      website: 'https://emilyrodriguez.com',
      rating: 4.7,
      reviewCount: 156,
      acceptsNewPatients: false,
      telehealth: true,
      image: 'https://example.com/therapist3.jpg'
    }
  ];

  // Filter by specialty if provided
  let filtered = mockTherapists;
  if (specialty) {
    filtered = filtered.filter(therapist => 
      therapist.specialty.toLowerCase().includes(specialty.toLowerCase())
    );
  }

  // Filter by insurance if provided
  if (insurance) {
    filtered = filtered.filter(therapist => 
      therapist.insurance.some(ins => 
        ins.toLowerCase().includes(insurance.toLowerCase())
      )
    );
  }

  // Apply pagination
  const startIndex = (page - 1) * limit;
  const endIndex = startIndex + limit;
  const paginated = filtered.slice(startIndex, endIndex);

  return paginated;
}

// Helper function to get therapist details (simulated)
async function getTherapistDetails(id) {
  const mockTherapists = {
    'pt-001': {
      id: 'pt-001',
      name: 'Dr. Sarah Johnson',
      title: 'Licensed Clinical Psychologist',
      specialty: 'Anxiety, Depression, Trauma',
      location: 'New York, NY',
      address: '123 Main St, Suite 100, New York, NY 10001',
      phone: '(555) 123-4567',
      email: 'dr.johnson@example.com',
      website: 'https://drjohnson.com',
      rating: 4.8,
      reviewCount: 127,
      acceptsNewPatients: true,
      telehealth: true,
      insurance: ['Blue Cross Blue Shield', 'Aetna', 'Cigna'],
      education: 'Ph.D. in Clinical Psychology, Columbia University',
      experience: '15+ years',
      languages: ['English', 'Spanish'],
      image: 'https://example.com/therapist1.jpg',
      about: 'Dr. Johnson specializes in treating anxiety, depression, and trauma-related disorders. She uses evidence-based approaches including CBT and EMDR.',
      specialties: ['Anxiety Disorders', 'Depression', 'PTSD', 'Trauma', 'Stress Management'],
      approaches: ['Cognitive Behavioral Therapy (CBT)', 'EMDR', 'Mindfulness-Based Therapy'],
      availability: ['Monday-Friday: 9AM-6PM', 'Saturday: 10AM-2PM'],
      sessionCost: '$150-200 per session',
      slidingScale: true
    }
  };

  return mockTherapists[id] || null;
}

module.exports = router; 