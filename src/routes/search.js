const express = require('express');
const { z } = require('zod');
const router = express.Router();
const searchController = require('../controllers/searchController');
const { authRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

router.use(['/api/search', '/api/tmdb'], authRequired);

const searchQuery = z.object({
  query: z.string().trim().min(2, 'Search query must be at least 2 characters').max(120),
  type: z.enum(['all', 'movie', 'tv', 'person']).optional(),
  genre: z.string().trim().optional(),
  year: z.coerce.number().int().min(1900).max(2035).optional(),
  page: z.coerce.number().int().min(1).max(500).optional(),
});

const suggestQuery = z.object({
  query: z.string().trim().min(2, 'Search query must be at least 2 characters').max(120),
});

router.get('/api/search', validate({ query: searchQuery }), asyncHandler(searchController.multi));
router.get('/api/search/movies', validate({ query: searchQuery }), asyncHandler(searchController.movies));
router.get('/api/search/tv', validate({ query: searchQuery }), asyncHandler(searchController.tv));
router.get('/api/search/people', validate({ query: searchQuery }), asyncHandler(searchController.people));
router.get('/api/search/suggestions', validate({ query: suggestQuery }), asyncHandler(searchController.suggestions));
router.get('/api/tmdb/configuration', asyncHandler(searchController.tmdbConfig));

module.exports = router;
