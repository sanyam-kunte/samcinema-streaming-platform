const express = require('express');
const { z } = require('zod');
const router = express.Router();
const watchmodeController = require('../controllers/watchmodeController');
const { authRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

router.use('/api/watchmode', authRequired);

const availQuery = z.object({
  tmdbId: z.coerce.number().int().positive().optional(),
  mediaType: z.enum(['movie', 'tv']).optional(),
  country: z.string().trim().length(2).optional(),
  title: z.string().trim().min(1).max(200).optional(),
}).refine((d) => Boolean(d.tmdbId || d.title), {
  message: 'Either tmdbId or title is required',
});

router.get('/api/watchmode/availability', validate({ query: availQuery }), asyncHandler(watchmodeController.availability));
router.get('/api/watchmode/sources', asyncHandler(watchmodeController.sources));

module.exports = router;
