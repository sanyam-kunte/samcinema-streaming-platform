const tmdb = require('../services/tmdb');
const catalog = require('../services/catalog');

function formatPage(data, normalizer) {
  return {
    results: (data.results || []).map(normalizer),
    page: data.page || 1,
    total_pages: Math.min(data.total_pages || 1, 500),
    total_results: data.total_results || 0,
  };
}

async function trending(req, res) {
  const timeWindow = req.query.timeWindow === 'day' ? 'day' : 'week';
  const data = await tmdb.get(`/trending/movie/${timeWindow}`, { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeMovieSummary));
}

async function popular(req, res) {
  const data = await tmdb.get('/movie/popular', { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeMovieSummary));
}

async function topRated(req, res) {
  const data = await tmdb.get('/movie/top_rated', { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeMovieSummary));
}

async function upcoming(req, res) {
  const data = await tmdb.get('/movie/upcoming', { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeMovieSummary));
}

async function nowPlaying(req, res) {
  const data = await tmdb.get('/movie/now_playing', { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeMovieSummary));
}

async function discover(req, res) {
  const { genre, year, sortBy, page } = req.query;
  const data = await tmdb.get('/discover/movie', {
    with_genres: genre || undefined,
    primary_release_year: year || undefined,
    sort_by: sortBy || 'popularity.desc',
    page: page || 1,
  });
  res.json(formatPage(data, tmdb.normalizeMovieSummary));
}

async function details(req, res) {
  const id = Number(req.params.id);
  const [data, assets] = await Promise.all([
    tmdb.get(`/movie/${id}`, { append_to_response: 'credits,videos,recommendations,similar' }),
    catalog.findAuthorizedAssetsForMovie(id),
  ]);

  const normalized = tmdb.normalizeMovieDetails(data);
  normalized.authorizedPlayback = {
    available: assets.length > 0,
    assetCount: assets.length,
    primaryAssetId: assets[0]?.id || null,
    duration: assets[0]?.duration || null,
  };
  res.json(normalized);
}

async function credits(req, res) {
  const data = await tmdb.get(`/movie/${req.params.id}/credits`);
  res.json(tmdb.normalizeCredits(data));
}

async function recommendations(req, res) {
  const data = await tmdb.get(`/movie/${req.params.id}/recommendations`, { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeMovieSummary));
}

async function similar(req, res) {
  const data = await tmdb.get(`/movie/${req.params.id}/similar`, { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeMovieSummary));
}

async function videos(req, res) {
  const data = await tmdb.get(`/movie/${req.params.id}/videos`);
  res.json({ results: tmdb.normalizeVideos(data) });
}

async function images(req, res) {
  const data = await tmdb.get(`/movie/${req.params.id}/images`);
  res.json({
    backdrops: (data.backdrops || []).slice(0, 12).map((b) => tmdb.imageUrl(b.file_path, 'w780')),
    posters: (data.posters || []).slice(0, 12).map((p) => tmdb.imageUrl(p.file_path, 'w500')),
  });
}

async function genres(req, res) {
  const data = await tmdb.get('/genre/movie/list', {}, 86_400_000);
  res.json({ genres: data.genres || [] });
}

module.exports = {
  trending,
  popular,
  topRated,
  upcoming,
  nowPlaying,
  discover,
  details,
  credits,
  recommendations,
  similar,
  videos,
  images,
  genres,
};
