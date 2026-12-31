const watchmode = require('../services/watchmode');

async function availability(req, res) {
  const { tmdbId, mediaType, country, title } = req.query;
  const result = await watchmode.getAvailability({
    tmdbId: tmdbId ? Number(tmdbId) : undefined,
    mediaType: mediaType || 'movie',
    country,
    title,
  });
  res.json(result);
}

async function sources(req, res) {
  const catalog = await watchmode.getSourceCatalog();
  res.json({
    configured: watchmode.isConfigured(),
    sources: Array.from(catalog.values()),
  });
}

module.exports = { availability, sources };
