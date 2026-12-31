const express = require('express');
const { z } = require('zod');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authRequired, adminRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

const featuredBody = z.object({
  tmdbId: z.coerce.number().int().positive(),
  mediaType: z.enum(['movie', 'tv']),
  title: z.string().trim().max(300).optional(),
  overview: z.string().trim().max(2000).optional().nullable(),
  posterPath: z.string().trim().max(500).optional().nullable(),
  backdropPath: z.string().trim().max(500).optional().nullable(),
  badge: z.string().trim().max(40).optional(),
  priority: z.coerce.number().int().min(0).max(1000).optional(),
  active: z.boolean().optional(),
});

router.get('/api/featured', authRequired, asyncHandler(adminController.listFeatured));
router.post('/api/featured', authRequired, adminRequired, validate({ body: featuredBody }), asyncHandler(adminController.createFeatured));
router.delete('/api/featured/:id', authRequired, adminRequired, asyncHandler(adminController.deleteFeatured));

module.exports = router;
