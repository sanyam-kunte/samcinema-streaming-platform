const express = require('express');
const { z } = require('zod');
const router = express.Router();
const playbackController = require('../controllers/playbackController');
const { authRequired, adminRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

const authorizeQuery = z.object({
  assetId: z.string().trim().optional(),
  mediaType: z.enum(['movie', 'tv', 'episode']).optional(),
  tmdbId: z.coerce.number().int().positive().optional(),
  seasonNumber: z.coerce.number().int().min(0).optional(),
  episodeNumber: z.coerce.number().int().min(0).optional(),
}).refine((q) => Boolean(q.assetId || (q.mediaType && q.tmdbId)), {
  message: 'Provide either assetId or mediaType + tmdbId',
});

const uploadBody = z.object({
  title: z.string().trim().max(200).optional(),
  maxDurationSeconds: z.coerce.number().int().min(10).max(43200).optional(),
  requireSignedUrls: z.boolean().optional(),
});

const trackSchema = z.object({
  label: z.string().trim().min(1),
  language: z.string().trim().min(2).max(10),
  src: z.string().trim().url().optional(),
});

const registerAssetBody = z.object({
  cfVideoId: z.string().trim().min(6, 'Cloudflare Video UID is required').max(128),
  title: z.string().trim().max(300).optional(),
  assetType: z.enum(['movie', 'episode']).optional(),
  tmdbId: z.coerce.number().int().positive().optional(),
  seasonNumber: z.coerce.number().int().min(0).optional(),
  episodeNumber: z.coerce.number().int().min(0).optional(),
  requireSignedUrls: z.boolean().optional(),
  subtitles: z.array(trackSchema).optional(),
  audioTracks: z.array(trackSchema).optional(),
  markReady: z.boolean().optional(),
});

router.get('/api/playback/authorize', authRequired, validate({ query: authorizeQuery }), asyncHandler(playbackController.authorizePlayback));
router.post('/api/cloudflare/upload', authRequired, adminRequired, validate({ body: uploadBody }), asyncHandler(playbackController.createDirectUpload));
router.post('/api/cloudflare/assets', authRequired, adminRequired, validate({ body: registerAssetBody }), asyncHandler(playbackController.registerAsset));
router.post('/api/cloudflare/assets/:id/sync', authRequired, adminRequired, asyncHandler(playbackController.syncAsset));
router.get('/api/cloudflare/video/:cfVideoId', authRequired, asyncHandler(playbackController.getRemoteStatus));
router.delete('/api/cloudflare/video/:id', authRequired, adminRequired, asyncHandler(playbackController.deleteAsset));

module.exports = router;
