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
  const data = await tmdb.get(`/trending/tv/${timeWindow}`, { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeTvSummary));
}

async function popular(req, res) {
  const data = await tmdb.get('/tv/popular', { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeTvSummary));
}

async function topRated(req, res) {
  const data = await tmdb.get('/tv/top_rated', { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeTvSummary));
}

async function onTheAir(req, res) {
  const data = await tmdb.get('/tv/on_the_air', { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeTvSummary));
}

async function airingToday(req, res) {
  const data = await tmdb.get('/tv/airing_today', { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeTvSummary));
}

async function discover(req, res) {
  const { genre, year, sortBy, page } = req.query;
  const data = await tmdb.get('/discover/tv', {
    with_genres: genre || undefined,
    first_air_date_year: year || undefined,
    sort_by: sortBy || 'popularity.desc',
    page: page || 1,
  });
  res.json(formatPage(data, tmdb.normalizeTvSummary));
}

async function details(req, res) {
  const id = Number(req.params.id);
  const [data, assetMap] = await Promise.all([
    tmdb.get(`/tv/${id}`, { append_to_response: 'credits,videos,recommendations,similar' }),
    catalog.findAuthorizedAssetsForTv(id),
  ]);
  const normalized = tmdb.normalizeTvDetails(data);
  normalized.authorizedPlayback = {
    available: assetMap.size > 0,
    authorizedEpisodeCount: assetMap.size,
  };
  res.json(normalized);
}

async function credits(req, res) {
  const data = await tmdb.get(`/tv/${req.params.id}/credits`);
  res.json(tmdb.normalizeCredits(data));
}

async function recommendations(req, res) {
  const data = await tmdb.get(`/tv/${req.params.id}/recommendations`, { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeTvSummary));
}

async function similar(req, res) {
  const data = await tmdb.get(`/tv/${req.params.id}/similar`, { page: req.query.page || 1 });
  res.json(formatPage(data, tmdb.normalizeTvSummary));
}

async function seasons(req, res) {
  const data = await tmdb.get(`/tv/${req.params.id}`);
  const list = (data.seasons || []).map((s) => ({
    id: s.id || s.season_number,
    tmdbId: s.id || null,
    number: s.season_number,
    seasonNumber: s.season_number,
    name: s.name || `Season ${s.season_number}`,
    overview: s.overview || '',
    episodeCount: s.episode_count || 0,
    posterPath: s.poster_path || null,
    posterUrl: tmdb.imageUrl(s.poster_path, 'w342'),
    airDate: s.air_date || '',
  }));
  res.json({ results: list });
}

async function episodes(req, res) {
  const tvId = Number(req.params.tvId);
  const seasonNumber = Number(req.params.seasonNumber);
  const [data, assetMap] = await Promise.all([
    tmdb.get(`/tv/${tvId}/season/${seasonNumber}`),
    catalog.findAuthorizedAssetsForTv(tvId),
  ]);

  const list = (data.episodes || []).map((ep) => {
    const item = tmdb.normalizeEpisode(ep, seasonNumber);
    const authEntry = assetMap.get(`${seasonNumber}:${item.number}`);
    item.authorizedPlayback = authEntry
      ? { available: true, assetId: authEntry.asset.id, episodeId: authEntry.episodeId }
      : { available: false, assetId: null, episodeId: null };
    return item;
  });

  res.json({ results: list, seasonName: data.name || `Season ${seasonNumber}` });
}

async function episodeDetails(req, res) {
  const tvId = Number(req.params.tvId);
  const seasonNumber = Number(req.params.seasonNumber);
  const episodeNumber = Number(req.params.episodeNumber);
  const [data, assetMap] = await Promise.all([
    tmdb.get(`/tv/${tvId}/season/${seasonNumber}/episode/${episodeNumber}`, {
      append_to_response: 'credits,videos',
    }),
    catalog.findAuthorizedAssetsForTv(tvId),
  ]);
  const ep = tmdb.normalizeEpisode(data, seasonNumber);
  const authEntry = assetMap.get(`${seasonNumber}:${episodeNumber}`);
  ep.authorizedPlayback = authEntry
    ? { available: true, assetId: authEntry.asset.id, episodeId: authEntry.episodeId }
    : { available: false, assetId: null, episodeId: null };
  ep.credits = tmdb.normalizeCredits(data.credits);
  ep.videos = { results: tmdb.normalizeVideos(data.videos) };
  res.json(ep);
}

async function videos(req, res) {
  const data = await tmdb.get(`/tv/${req.params.id}/videos`);
  res.json({ results: tmdb.normalizeVideos(data) });
}

async function images(req, res) {
  const data = await tmdb.get(`/tv/${req.params.id}/images`);
  res.json({
    backdrops: (data.backdrops || []).slice(0, 12).map((b) => tmdb.imageUrl(b.file_path, 'w780')),
    posters: (data.posters || []).slice(0, 12).map((p) => tmdb.imageUrl(p.file_path, 'w500')),
  });
}

async function genres(req, res) {
  const data = await tmdb.get('/genre/tv/list', {}, 86_400_000);
  res.json({ genres: data.genres || [] });
}

module.exports = {
  trending,
  popular,
  topRated,
  onTheAir,
  airingToday,
  discover,
  details,
  credits,
  recommendations,
  similar,
  seasons,
  episodes,
  episodeDetails,
  videos,
  images,
  genres,
};
