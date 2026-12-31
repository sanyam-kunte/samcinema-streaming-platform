const express = require('express');
const { z } = require('zod');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authRequired, adminRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

const roleBody = z.object({ role: z.enum(['USER', 'ADMIN']) });

const movieBody = z.object({
  tmdbId: z.coerce.number().int().positive(),
  title: z.string().trim().max(300).optional(),
  tagline: z.string().trim().max(500).optional().nullable(),
  overview: z.string().trim().max(4000).optional(),
  posterPath: z.string().trim().max(500).optional().nullable(),
  backdropPath: z.string().trim().max(500).optional().nullable(),
  releaseDate: z.string().trim().max(30).optional().nullable(),
  runtime: z.coerce.number().int().min(0).optional().nullable(),
  voteAverage: z.coerce.number().min(0).max(10).optional().nullable(),
  status: z.string().trim().max(60).optional().nullable(),
  genres: z.array(z.string().trim()).optional(),
});

const moviePatchBody = movieBody.partial();

const tvBody = z.object({
  tmdbId: z.coerce.number().int().positive(),
  name: z.string().trim().max(300).optional(),
  title: z.string().trim().max(300).optional(),
  tagline: z.string().trim().max(500).optional().nullable(),
  overview: z.string().trim().max(4000).optional(),
  posterPath: z.string().trim().max(500).optional().nullable(),
  backdropPath: z.string().trim().max(500).optional().nullable(),
  firstAirDate: z.string().trim().max(30).optional().nullable(),
  voteAverage: z.coerce.number().min(0).max(10).optional().nullable(),
  status: z.string().trim().max(60).optional().nullable(),
  genres: z.array(z.string().trim()).optional(),
});

const tvPatchBody = tvBody.partial();

const seasonBody = z.object({
  number: z.coerce.number().int().min(0),
  name: z.string().trim().max(300).optional(),
  overview: z.string().trim().max(4000).optional().nullable(),
  posterPath: z.string().trim().max(500).optional().nullable(),
  airDate: z.string().trim().max(30).optional().nullable(),
});

const episodeBody = z.object({
  seasonNumber: z.coerce.number().int().min(0),
  number: z.coerce.number().int().min(0),
  name: z.string().trim().max(300).optional(),
  overview: z.string().trim().max(4000).optional().nullable(),
  stillPath: z.string().trim().max(500).optional().nullable(),
  airDate: z.string().trim().max(30).optional().nullable(),
  runtime: z.coerce.number().int().min(0).optional().nullable(),
});

router.use('/api/admin', authRequired, adminRequired);

router.get('/api/admin/stats', asyncHandler(adminController.getStats));
router.get('/api/admin/users', asyncHandler(adminController.listUsers));
router.post('/api/admin/users/:id/role', validate({ body: roleBody }), asyncHandler(adminController.updateUserRole));
router.put('/api/admin/users/:id/role', validate({ body: roleBody }), asyncHandler(adminController.updateUserRole));

router.get('/api/admin/content', asyncHandler(adminController.listContent));
router.post('/api/admin/movies', validate({ body: movieBody }), asyncHandler(adminController.createOrUpdateMovie));
router.put('/api/admin/movies/:id', validate({ body: moviePatchBody }), asyncHandler(adminController.updateMovieById));
router.delete('/api/admin/movies/:id', asyncHandler(adminController.deleteMovie));

router.post('/api/admin/tvshows', validate({ body: tvBody }), asyncHandler(adminController.createOrUpdateTvShow));
router.put('/api/admin/tvshows/:id', validate({ body: tvPatchBody }), asyncHandler(adminController.updateTvShowById));
router.delete('/api/admin/tvshows/:id', asyncHandler(adminController.deleteTvShow));

router.post('/api/admin/tvshows/:tvShowId/seasons', validate({ body: seasonBody }), asyncHandler(adminController.upsertSeason));
router.post('/api/admin/tvshows/:tvShowId/episodes', validate({ body: episodeBody }), asyncHandler(adminController.upsertEpisode));
router.delete('/api/admin/episodes/:id', asyncHandler(adminController.deleteEpisode));

router.get('/api/admin/video-assets', asyncHandler(adminController.listAssets));

module.exports = router;
