const express = require('express');
const { z } = require('zod');
const router = express.Router();
const userController = require('../controllers/userController');
const { authRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

const prefsBody = z.object({
  favoriteGenres: z.array(z.string().trim()).max(20).optional(),
  language: z.string().trim().min(2).max(10).optional(),
  country: z.string().trim().length(2).optional(),
  autoplayNext: z.boolean().optional(),
});

const newsletterBody = z.object({
  email: z.string().trim().email('Please provide a valid email address'),
});

router.get('/api/preferences', authRequired, asyncHandler(userController.getPreferences));
router.put('/api/preferences', authRequired, validate({ body: prefsBody }), asyncHandler(userController.updatePreferences));
router.post('/api/newsletter', validate({ body: newsletterBody }), asyncHandler(userController.subscribeNewsletter));

module.exports = router;
