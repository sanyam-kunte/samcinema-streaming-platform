const express = require('express');
const { z } = require('zod');
const router = express.Router();
const userController = require('../controllers/userController');
const { authRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

const historyBody = z.object({
  tmdbId: z.coerce.number().int().positive(),
  mediaType: z.enum(['movie', 'tv']),
  title: z.string().trim().max(300).optional(),
  posterPath: z.string().trim().max(500).optional().nullable(),
  backdropPath: z.string().trim().max(500).optional().nullable(),
  seasonNumber: z.coerce.number().int().min(0).optional(),
  episodeNumber: z.coerce.number().int().min(0).optional(),
  episodeId: z.string().trim().optional().nullable(),
  durationSec: z.coerce.number().min(0).optional(),
  completed: z.boolean().optional(),
});

router.get('/api/history', authRequired, asyncHandler(userController.getHistory));
router.post('/api/history', authRequired, validate({ body: historyBody }), asyncHandler(userController.addHistory));
router.delete('/api/history', authRequired, asyncHandler(userController.clearHistory));
router.get('/api/recommendations', authRequired, asyncHandler(userController.getRecommendations));

module.exports = router;
