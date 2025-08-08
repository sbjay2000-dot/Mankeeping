const express = require('express');
const { postgresPool } = require('../config/database');
const { optionalAuth } = require('../middleware/auth');
const logger = require('../utils/logger');

const router = express.Router();

// @desc    Get crisis resources
// @route   GET /api/crisis/resources
// @access  Public
router.get('/resources', async (req, res) => {
  try {
    const crisisResources = {
      immediateHelp: [
        {
          name: 'Emergency Services',
          number: '911',
          description: 'For immediate life-threatening emergencies',
          type: 'emergency'
        },
        {
          name: 'National Suicide Prevention Lifeline',
          number: '988',
          description: '24/7 crisis support - call or text',
          type: 'crisis',
          website: 'https://988lifeline.org'
        },
        {
          name: 'Crisis Text Line',
          number: 'Text HOME to 741741',
          description: '24/7 crisis support via text message',
          type: 'crisis',
          website: 'https://www.crisistextline.org'
        }
      ],
      specializedHotlines: [
        {
          name: 'Veterans Crisis Line',
          number: '1-800-273-8255',
          description: '24/7 support for veterans and their families',
          type: 'veterans',
          website: 'https://www.veteranscrisisline.net'
        },
        {
          name: 'Trevor Project (LGBTQ+)',
          number: '1-866-488-7386',
          description: 'Crisis intervention and suicide prevention for LGBTQ+ youth',
          type: 'lgbtq',
          website: 'https://www.thetrevorproject.org'
        },
        {
          name: 'Trans Lifeline',
          number: '1-877-565-8860',
          description: 'Peer support for transgender community',
          type: 'trans',
          website: 'https://www.translifeline.org'
        },
        {
          name: 'National Domestic Violence Hotline',
          number: '1-800-799-7233',
          description: '24/7 support for domestic violence',
          type: 'domestic-violence',
          website: 'https://www.thehotline.org'
        }
      ],
      onlineResources: [
        {
          name: 'Crisis Chat',
          description: 'Online crisis chat support',
          website: 'https://www.crisischat.org',
          type: 'online'
        },
        {
          name: 'IMAlive',
          description: 'Online crisis intervention',
          website: 'https://www.imalive.org',
          type: 'online'
        },
        {
          name: 'Crisis Text Line Web Chat',
          description: 'Web-based crisis chat',
          website: 'https://www.crisistextline.org/chat',
          type: 'online'
        }
      ],
      selfHelpTools: [
        {
          name: 'Calm Harm',
          description: 'App to help resist self-harm urges',
          website: 'https://calmharm.co.uk',
          type: 'app'
        },
        {
          name: 'Stay Alive',
          description: 'Suicide prevention app',
          website: 'https://www.stayalive.app',
          type: 'app'
        },
        {
          name: 'My3',
          description: 'App to help stay connected during crisis',
          website: 'https://my3app.org',
          type: 'app'
        }
      ],
      information: {
        warningSigns: [
          'Talking about wanting to die or kill oneself',
          'Looking for ways to kill oneself',
          'Talking about feeling hopeless or having no reason to live',
          'Talking about feeling trapped or in unbearable pain',
          'Talking about being a burden to others',
          'Increasing use of alcohol or drugs',
          'Acting anxious, agitated, or reckless',
          'Sleeping too little or too much',
          'Withdrawing or feeling isolated',
          'Showing rage or talking about seeking revenge',
          'Extreme mood swings'
        ],
        whatToDo: [
          'Take all warning signs seriously',
          'Ask directly if they are thinking about suicide',
          'Listen without judgment',
          'Stay with them and remove any lethal means',
          'Call 988 or 911 immediately if in crisis',
          'Encourage them to seek professional help',
          'Follow up and stay connected'
        ],
        whatNotToDo: [
          'Don\'t leave them alone',
          'Don\'t promise to keep it a secret',
          'Don\'t act shocked or judgmental',
          'Don\'t minimize their feelings',
          'Don\'t try to solve their problems immediately',
          'Don\'t argue or debate about suicide'
        ]
      }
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

// @desc    Get local crisis resources by location
// @route   GET /api/crisis/local/:location
// @access  Public
router.get('/local/:location', async (req, res) => {
  try {
    const { location } = req.params;

    // In a real implementation, you would integrate with local crisis databases
    // For now, we'll return mock data based on location
    const localResources = {
      'new-york': [
        {
          name: 'NYC Well',
          number: '1-888-692-9355',
          description: 'NYC mental health support line',
          website: 'https://nycwell.cityofnewyork.us'
        },
        {
          name: 'Crisis Prevention and Response Team',
          number: '1-800-273-8255',
          description: 'Local crisis intervention',
          website: 'https://www.nyc.gov'
        }
      ],
      'los-angeles': [
        {
          name: 'LA County Mental Health Crisis Line',
          number: '1-800-854-7771',
          description: '24/7 crisis support for LA County',
          website: 'https://dmh.lacounty.gov'
        },
        {
          name: 'Crisis Residential Treatment',
          number: '1-800-854-7771',
          description: 'Short-term crisis residential care',
          website: 'https://dmh.lacounty.gov'
        }
      ],
      'chicago': [
        {
          name: 'Chicago Crisis Line',
          number: '1-800-273-8255',
          description: '24/7 crisis support for Chicago',
          website: 'https://www.chicago.gov'
        },
        {
          name: 'Crisis Intervention Team',
          number: '1-800-273-8255',
          description: 'Specialized crisis response',
          website: 'https://www.chicago.gov'
        }
      ]
    };

    const resources = localResources[location.toLowerCase()] || [];

    res.json({
      success: true,
      data: {
        location,
        resources,
        note: 'For immediate crisis support, always call 988 or 911'
      }
    });
  } catch (error) {
    logger.error('Get local crisis resources error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Log crisis contact (for analytics and follow-up)
// @route   POST /api/crisis/contact
// @access  Public
router.post('/contact', async (req, res) => {
  try {
    const { resourceType, resourceName, location, userAgent } = req.body;

    // Log the crisis contact for analytics (anonymized)
    logger.info('Crisis resource accessed', {
      resourceType,
      resourceName,
      location: location || 'unknown',
      timestamp: new Date().toISOString(),
      userAgent: userAgent || 'unknown'
    });

    res.json({
      success: true,
      message: 'Contact logged successfully'
    });
  } catch (error) {
    logger.error('Log crisis contact error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get safety plan template
// @route   GET /api/crisis/safety-plan
// @access  Public
router.get('/safety-plan', async (req, res) => {
  try {
    const safetyPlan = {
      warningSigns: [
        'Feeling overwhelmed or hopeless',
        'Increased anxiety or depression',
        'Thoughts of self-harm',
        'Isolation from others',
        'Changes in sleep or eating patterns',
        'Increased substance use',
        'Reckless behavior'
      ],
      copingStrategies: [
        'Deep breathing exercises',
        'Calling a trusted friend or family member',
        'Going for a walk or exercise',
        'Listening to calming music',
        'Writing in a journal',
        'Using grounding techniques (5-4-3-2-1)',
        'Taking a warm shower or bath',
        'Engaging in a hobby or activity you enjoy'
      ],
      socialSupport: [
        'Family members you can call',
        'Close friends you trust',
        'Mental health professionals',
        'Support groups',
        'Crisis hotlines'
      ],
      professionalHelp: [
        'Your therapist or counselor',
        'Psychiatrist',
        'Primary care doctor',
        'Crisis intervention team',
        'Emergency room (if immediate danger)'
      ],
      emergencyContacts: [
        'National Suicide Prevention Lifeline: 988',
        'Crisis Text Line: Text HOME to 741741',
        'Emergency Services: 911'
      ],
      environmentSafety: [
        'Remove or secure firearms',
        'Remove or secure medications',
        'Remove sharp objects',
        'Stay away from high places',
        'Avoid driving if feeling unsafe'
      ]
    };

    res.json({
      success: true,
      data: safetyPlan
    });
  } catch (error) {
    logger.error('Get safety plan error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

// @desc    Get breathing exercise guide
// @route   GET /api/crisis/breathing
// @access  Public
router.get('/breathing', async (req, res) => {
  try {
    const breathingExercises = {
      boxBreathing: {
        name: 'Box Breathing (4-4-4-4)',
        description: 'A simple technique to calm your nervous system',
        steps: [
          'Sit in a comfortable position',
          'Breathe in through your nose for 4 counts',
          'Hold your breath for 4 counts',
          'Exhale through your mouth for 4 counts',
          'Hold your breath for 4 counts',
          'Repeat for 5-10 minutes'
        ],
        benefits: 'Reduces stress, improves focus, calms anxiety'
      },
      diaphragmaticBreathing: {
        name: 'Diaphragmatic Breathing',
        description: 'Deep breathing that engages your diaphragm',
        steps: [
          'Lie on your back with knees bent',
          'Place one hand on your chest, one on your belly',
          'Breathe in deeply through your nose',
          'Feel your belly rise while your chest stays still',
          'Exhale slowly through your mouth',
          'Repeat for 5-10 minutes'
        ],
        benefits: 'Reduces stress, lowers blood pressure, improves lung function'
      },
      progressiveRelaxation: {
        name: 'Progressive Muscle Relaxation',
        description: 'Combines breathing with muscle relaxation',
        steps: [
          'Start with deep breathing',
          'Tense your toes for 5 seconds',
          'Release and feel the relaxation',
          'Move up to calves, thighs, abdomen',
          'Continue through your entire body',
          'End with deep breathing'
        ],
        benefits: 'Reduces muscle tension, promotes relaxation, improves sleep'
      }
    };

    res.json({
      success: true,
      data: breathingExercises
    });
  } catch (error) {
    logger.error('Get breathing exercises error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
});

module.exports = router; 