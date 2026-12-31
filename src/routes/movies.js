const express = require('express');
const { z } = require('zod');
const router = express.Router();
const moviesController = require('../controllers/moviesController');
const searchController = require('../controllers/searchController');
const { authRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

router.use(['/api/movies', '/api/genres/movies'], authRequired);

const idParam = z.object({ id: z.coerce.number().int().positive() });
const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(500).optional(),
  timeWindow: z.enum(['day', 'week']).optional(),
});
const discoverQuery = z.object({
  genre: z.string().trim().optional(),
  year: z.coerce.number().int().min(1900).max(2035).optional(),
  sortBy: z.enum(['popularity.desc', 'vote_average.desc', 'primary_release_date.desc', 'revenue.desc']).optional(),
  page: z.coerce.number().int().min(1).max(500).optional(),
});

router.get('/api/movies/trending', validate({ query: pageQuery }), asyncHandler(moviesController.trending));
router.get('/api/movies/popular', validate({ query: pageQuery }), asyncHandler(moviesController.popular));
router.get('/api/movies/top-rated', validate({ query: pageQuery }), asyncHandler(moviesController.topRated));
router.get('/api/movies/upcoming', validate({ query: pageQuery }), asyncHandler(moviesController.upcoming));
router.get('/api/movies/now-playing', validate({ query: pageQuery }), asyncHandler(moviesController.nowPlaying));
router.get('/api/movies/discover', validate({ query: discoverQuery }), asyncHandler(moviesController.discover));
router.get('/api/movies/search', asyncHandler(searchController.movies));
router.get('/api/movies/:id/details', validate({ params: idParam }), asyncHandler(moviesController.details));
router.get('/api/movies/:id/credits', validate({ params: idParam }), asyncHandler(moviesController.credits));
router.get('/api/movies/:id/recommendations', validate({ params: idParam, query: pageQuery }), asyncHandler(moviesController.recommendations));
router.get('/api/movies/:id/similar', validate({ params: idParam, query: pageQuery }), asyncHandler(moviesController.similar));
router.get('/api/movies/:id/videos', validate({ params: idParam }), asyncHandler(moviesController.videos));
router.get('/api/movies/:id/images', validate({ params: idParam }), asyncHandler(moviesController.images));
router.get('/api/genres/movies', asyncHandler(moviesController.genres));

module.exports = router;
