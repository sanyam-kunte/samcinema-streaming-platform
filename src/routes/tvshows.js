const express = require('express');
const { z } = require('zod');
const router = express.Router();
const tvController = require('../controllers/tvController');
const searchController = require('../controllers/searchController');
const { authRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

router.use(['/api/tv', '/api/genres/tv'], authRequired);

const idParam = z.object({ id: z.coerce.number().int().positive() });
const seasonParam = z.object({
  tvId: z.coerce.number().int().positive(),
  seasonNumber: z.coerce.number().int().min(0),
});
const episodeParam = z.object({
  tvId: z.coerce.number().int().positive(),
  seasonNumber: z.coerce.number().int().min(0),
  episodeNumber: z.coerce.number().int().min(0),
});
const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(500).optional(),
  timeWindow: z.enum(['day', 'week']).optional(),
});
const discoverQuery = z.object({
  genre: z.string().trim().optional(),
  year: z.coerce.number().int().min(1900).max(2035).optional(),
  sortBy: z.enum(['popularity.desc', 'vote_average.desc', 'first_air_date.desc']).optional(),
  page: z.coerce.number().int().min(1).max(500).optional(),
});

router.get('/api/tv/trending', validate({ query: pageQuery }), asyncHandler(tvController.trending));
router.get('/api/tv/popular', validate({ query: pageQuery }), asyncHandler(tvController.popular));
router.get('/api/tv/top-rated', validate({ query: pageQuery }), asyncHandler(tvController.topRated));
router.get('/api/tv/on-the-air', validate({ query: pageQuery }), asyncHandler(tvController.onTheAir));
router.get('/api/tv/airing-today', validate({ query: pageQuery }), asyncHandler(tvController.airingToday));
router.get('/api/tv/discover', validate({ query: discoverQuery }), asyncHandler(tvController.discover));
router.get('/api/tv/search', asyncHandler(searchController.tv));
router.get('/api/tv/:id/details', validate({ params: idParam }), asyncHandler(tvController.details));
router.get('/api/tv/:id/credits', validate({ params: idParam }), asyncHandler(tvController.credits));
router.get('/api/tv/:id/recommendations', validate({ params: idParam, query: pageQuery }), asyncHandler(tvController.recommendations));
router.get('/api/tv/:id/similar', validate({ params: idParam, query: pageQuery }), asyncHandler(tvController.similar));
router.get('/api/tv/:id/seasons', validate({ params: idParam }), asyncHandler(tvController.seasons));
router.get('/api/tv/:tvId/seasons/:seasonNumber/episodes', validate({ params: seasonParam }), asyncHandler(tvController.episodes));
router.get('/api/tv/:tvId/seasons/:seasonNumber/episodes/:episodeNumber', validate({ params: episodeParam }), asyncHandler(tvController.episodeDetails));
router.get('/api/tv/:id/videos', validate({ params: idParam }), asyncHandler(tvController.videos));
router.get('/api/tv/:id/images', validate({ params: idParam }), asyncHandler(tvController.images));
router.get('/api/genres/tv', asyncHandler(tvController.genres));

module.exports = router;
