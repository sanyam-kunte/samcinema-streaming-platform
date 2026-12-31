const express = require('express');
const { z } = require('zod');
const router = express.Router();
const userController = require('../controllers/userController');
const { authRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

const mediaBody = z.object({
  tmdbId: z.coerce.number().int().positive(),
  mediaType: z.enum(['movie', 'tv']),
  title: z.string().trim().max(300).optional(),
  posterPath: z.string().trim().max(500).optional().nullable(),
  backdropPath: z.string().trim().max(500).optional().nullable(),
  releaseDate: z.string().trim().max(30).optional().nullable(),
  voteAverage: z.coerce.number().min(0).max(10).optional().nullable(),
});

const byMediaParams = z.object({
  mediaType: z.enum(['movie', 'tv']),
  tmdbId: z.coerce.number().int().positive(),
});

router.get('/api/watchlist', authRequired, asyncHandler(userController.getWatchlist));
router.post('/api/watchlist', authRequired, validate({ body: mediaBody }), asyncHandler(userController.addWatchlist));
router.delete('/api/watchlist/by-media/:mediaType/:tmdbId', authRequired, validate({ params: byMediaParams }), asyncHandler(userController.removeWatchlistByMedia));
router.delete('/api/watchlist/:id', authRequired, asyncHandler(userController.removeWatchlist));

module.exports = router;
