const express = require('express');
const { z } = require('zod');
const router = express.Router();
const userController = require('../controllers/userController');
const { authRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

const progressBody = z.object({
  tmdbId: z.coerce.number().int().positive(),
  mediaType: z.enum(['movie', 'tv']),
  title: z.string().trim().max(300).optional(),
  posterPath: z.string().trim().max(500).optional().nullable(),
  backdropPath: z.string().trim().max(500).optional().nullable(),
  seasonNumber: z.coerce.number().int().min(0).optional(),
  episodeNumber: z.coerce.number().int().min(0).optional(),
  episodeTitle: z.string().trim().max(300).optional(),
  episodeId: z.string().trim().optional().nullable(),
  positionSec: z.coerce.number().min(0),
  durationSec: z.coerce.number().min(0).optional().nullable(),
});

const itemProgressQuery = z.object({
  mediaType: z.enum(['movie', 'tv']),
  tmdbId: z.coerce.number().int().positive(),
  seasonNumber: z.coerce.number().int().min(0).optional(),
  episodeNumber: z.coerce.number().int().min(0).optional(),
});

router.get('/api/progress/continue-watching', authRequired, asyncHandler(userController.getContinueWatching));
router.get('/api/progress/item', authRequired, validate({ query: itemProgressQuery }), asyncHandler(userController.getItemProgress));
router.post('/api/progress', authRequired, validate({ body: progressBody }), asyncHandler(userController.upsertProgress));
router.delete('/api/progress/:id', authRequired, asyncHandler(userController.removeProgress));

module.exports = router;
