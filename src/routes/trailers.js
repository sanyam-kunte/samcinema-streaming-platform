const express = require('express');
const { z } = require('zod');
const router = express.Router();
const moviesController = require('../controllers/moviesController');
const tvController = require('../controllers/tvController');
const { authRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

router.use('/api/trailers', authRequired);

const idParam = z.object({ id: z.coerce.number().int().positive() });

router.get('/api/trailers/movie/:id', validate({ params: idParam }), asyncHandler(moviesController.videos));
router.get('/api/trailers/tv/:id', validate({ params: idParam }), asyncHandler(tvController.videos));

module.exports = router;
