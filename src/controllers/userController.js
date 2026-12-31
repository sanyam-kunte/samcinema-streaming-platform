const prisma = require('../utils/prisma');
const catalog = require('../services/catalog');
const tmdb = require('../services/tmdb');
const config = require('../config/env');
const { AppError } = require('../utils/errors');

function normalizeUserMediaEntry(row) {
  if (row.movie) {
    return {
      id: row.id,
      mediaType: 'movie',
      tmdbId: row.movie.tmdbId,
      title: row.movie.title,
      name: row.movie.title,
      overview: row.movie.overview,
      posterPath: row.movie.posterPath,
      posterUrl: tmdb.imageUrl(row.movie.posterPath, 'w500'),
      backdropPath: row.movie.backdropPath,
      backdropUrl: tmdb.imageUrl(row.movie.backdropPath, 'w1280'),
      releaseDate: row.movie.releaseDate || '',
      voteAverage: row.movie.voteAverage || 0,
      createdAt: row.createdAt || row.watchedAt || row.updatedAt,
    };
  }
  if (row.tvShow) {
    return {
      id: row.id,
      mediaType: 'tv',
      tmdbId: row.tvShow.tmdbId,
      title: row.tvShow.name,
      name: row.tvShow.name,
      overview: row.tvShow.overview,
      posterPath: row.tvShow.posterPath,
      posterUrl: tmdb.imageUrl(row.tvShow.posterPath, 'w500'),
      backdropPath: row.tvShow.backdropPath,
      backdropUrl: tmdb.imageUrl(row.tvShow.backdropPath, 'w1280'),
      releaseDate: row.tvShow.firstAirDate || '',
      voteAverage: row.tvShow.voteAverage || 0,
      createdAt: row.createdAt || row.watchedAt || row.updatedAt,
    };
  }
  return null;
}

async function getWatchlist(req, res) {
  const rows = await prisma.watchlistItem.findMany({
    where: { userId: req.user.id },
    include: { movie: true, tvShow: true },
    orderBy: { createdAt: 'desc' },
  });
  const items = rows.map(normalizeUserMediaEntry).filter(Boolean);
  res.json({ items });
}

async function addWatchlist(req, res) {
  const resolved = await catalog.resolveMediaIds(req.body);
  try {
    const item = await prisma.watchlistItem.create({
      data: {
        userId: req.user.id,
        mediaType: resolved.mediaType,
        mediaKey: resolved.mediaKey,
        movieId: resolved.movieId,
        tvShowId: resolved.tvShowId,
      },
      include: { movie: true, tvShow: true },
    });
    res.status(201).json({ item: normalizeUserMediaEntry(item) });
  } catch (err) {
    if (err.code === 'P2002') throw new AppError('Already in watchlist', 409, 'ALREADY_IN_WATCHLIST');
    throw err;
  }
}

async function removeWatchlist(req, res) {
  const item = await prisma.watchlistItem.findUnique({ where: { id: req.params.id } });
  if (!item || item.userId !== req.user.id) throw new AppError('Watchlist item not found', 404, 'NOT_FOUND');
  await prisma.watchlistItem.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
}

async function removeWatchlistByMedia(req, res) {
  const mediaKey = `${req.params.mediaType}:${Number(req.params.tmdbId)}`;
  await prisma.watchlistItem.deleteMany({ where: { userId: req.user.id, mediaKey } });
  res.json({ ok: true });
}

async function getFavorites(req, res) {
  const rows = await prisma.favorite.findMany({
    where: { userId: req.user.id },
    include: { movie: true, tvShow: true },
    orderBy: { createdAt: 'desc' },
  });
  const items = rows.map(normalizeUserMediaEntry).filter(Boolean);
  res.json({ items });
}

async function addFavorite(req, res) {
  const resolved = await catalog.resolveMediaIds(req.body);
  try {
    const item = await prisma.favorite.create({
      data: {
        userId: req.user.id,
        mediaType: resolved.mediaType,
        mediaKey: resolved.mediaKey,
        movieId: resolved.movieId,
        tvShowId: resolved.tvShowId,
      },
      include: { movie: true, tvShow: true },
    });
    res.status(201).json({ item: normalizeUserMediaEntry(item) });
  } catch (err) {
    if (err.code === 'P2002') throw new AppError('Already in favorites', 409, 'ALREADY_IN_FAVORITES');
    throw err;
  }
}

async function removeFavorite(req, res) {
  const item = await prisma.favorite.findUnique({ where: { id: req.params.id } });
  if (!item || item.userId !== req.user.id) throw new AppError('Favorite item not found', 404, 'NOT_FOUND');
  await prisma.favorite.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
}

async function removeFavoriteByMedia(req, res) {
  const mediaKey = `${req.params.mediaType}:${Number(req.params.tmdbId)}`;
  await prisma.favorite.deleteMany({ where: { userId: req.user.id, mediaKey } });
  res.json({ ok: true });
}

async function getHistory(req, res) {
  const rows = await prisma.watchHistory.findMany({
    where: { userId: req.user.id },
    include: {
      movie: true,
      tvShow: true,
      episode: { include: { season: true } },
    },
    orderBy: { watchedAt: 'desc' },
    take: 50,
  });
  const items = rows
    .map((r) => {
      const base = normalizeUserMediaEntry(r);
      if (!base) return null;
      return {
        ...base,
        watchedAt: r.watchedAt,
        completed: r.completed,
        durationSec: r.durationSec,
        episode: r.episode
          ? {
              id: r.episode.id,
              number: r.episode.number,
              seasonNumber: r.episode.season?.number ?? null,
              name: r.episode.name,
              stillUrl: tmdb.imageUrl(r.episode.stillPath, 'w300'),
            }
          : null,
      };
    })
    .filter(Boolean);
  res.json({ items });
}

async function addHistory(req, res) {
  const resolved = await catalog.resolveMediaIds(req.body);
  const item = await prisma.watchHistory.create({
    data: {
      userId: req.user.id,
      mediaType: resolved.mediaType,
      movieId: resolved.movieId,
      tvShowId: resolved.tvShowId,
      episodeId: resolved.episodeId || null,
      durationSec: req.body.durationSec ? Number(req.body.durationSec) : null,
      completed: Boolean(req.body.completed),
    },
  });
  res.status(201).json({ ok: true, id: item.id });
}

async function clearHistory(req, res) {
  await prisma.watchHistory.deleteMany({ where: { userId: req.user.id } });
  res.json({ ok: true });
}

function buildProgressKey({ mediaType, tmdbId, seasonNumber, episodeNumber }) {
  if (mediaType === 'tv' && seasonNumber !== undefined && episodeNumber !== undefined) {
    return `tv:${Number(tmdbId)}:s${Number(seasonNumber)}:e${Number(episodeNumber)}`;
  }
  return `${mediaType}:${Number(tmdbId)}`;
}

async function getContinueWatching(req, res) {
  const rows = await prisma.playbackProgress.findMany({
    where: { userId: req.user.id, positionSec: { gt: 0 } },
    include: {
      movie: true,
      tvShow: true,
      episode: { include: { season: true } },
    },
    orderBy: { updatedAt: 'desc' },
    take: 24,
  });

  const items = rows
    .map((r) => {
      const base = normalizeUserMediaEntry(r);
      if (!base) return null;
      const pct = r.durationSec && r.durationSec > 0
        ? Math.min(100, Math.round((r.positionSec / r.durationSec) * 100))
        : 0;
      return {
        ...base,
        positionSec: r.positionSec,
        durationSec: r.durationSec,
        percent: pct,
        updatedAt: r.updatedAt,
        seasonNumber: r.episode?.season?.number ?? null,
        episodeNumber: r.episode?.number ?? null,
        episodeName: r.episode?.name ?? null,
      };
    })
    .filter(Boolean);

  res.json({ items });
}

async function getItemProgress(req, res) {
  const { mediaType, tmdbId, seasonNumber, episodeNumber } = req.query;
  const progressKey = buildProgressKey({
    mediaType,
    tmdbId,
    seasonNumber: seasonNumber !== undefined ? Number(seasonNumber) : undefined,
    episodeNumber: episodeNumber !== undefined ? Number(episodeNumber) : undefined,
  });
  const row = await prisma.playbackProgress.findUnique({
    where: { userId_progressKey: { userId: req.user.id, progressKey } },
  });
  res.json({
    progress: row
      ? { positionSec: row.positionSec, durationSec: row.durationSec, updatedAt: row.updatedAt }
      : { positionSec: 0, durationSec: null, updatedAt: null },
  });
}

async function upsertProgress(req, res) {
  const resolved = await catalog.resolveMediaIds(req.body);
  const progressKey = buildProgressKey(req.body);
  const positionSec = Math.max(0, Number(req.body.positionSec) || 0);
  const durationSec = req.body.durationSec ? Number(req.body.durationSec) : null;

  const progress = await prisma.playbackProgress.upsert({
    where: { userId_progressKey: { userId: req.user.id, progressKey } },
    create: {
      userId: req.user.id,
      mediaType: resolved.mediaType,
      progressKey,
      movieId: resolved.movieId,
      tvShowId: resolved.tvShowId,
      episodeId: resolved.episodeId || null,
      positionSec,
      durationSec,
    },
    update: {
      positionSec,
      durationSec: durationSec ?? undefined,
      episodeId: resolved.episodeId || undefined,
    },
  });

  res.json({ ok: true, progress });
}

async function removeProgress(req, res) {
  const item = await prisma.playbackProgress.findUnique({ where: { id: req.params.id } });
  if (!item || item.userId !== req.user.id) throw new AppError('Progress item not found', 404, 'NOT_FOUND');
  await prisma.playbackProgress.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
}

async function getPreferences(req, res) {
  const prefs = await prisma.userPreference.findUnique({ where: { userId: req.user.id } });
  res.json({
    preferences: prefs || {
      favoriteGenres: [],
      language: 'en',
      country: config.watchmode.defaultRegion || 'IN',
      autoplayNext: true,
    },
  });
}

async function updatePreferences(req, res) {
  const { favoriteGenres, language, country, autoplayNext } = req.body;
  const prefs = await prisma.userPreference.upsert({
    where: { userId: req.user.id },
    create: {
      userId: req.user.id,
      favoriteGenres: favoriteGenres || [],
      language: language || 'en',
      country: (country || config.watchmode.defaultRegion || 'IN').toUpperCase(),
      autoplayNext: autoplayNext !== undefined ? Boolean(autoplayNext) : true,
    },
    update: {
      ...(favoriteGenres !== undefined ? { favoriteGenres } : {}),
      ...(language !== undefined ? { language } : {}),
      ...(country !== undefined ? { country: country.toUpperCase() } : {}),
      ...(autoplayNext !== undefined ? { autoplayNext: Boolean(autoplayNext) } : {}),
    },
  });
  res.json({ preferences: prefs });
}

async function getRecommendations(req, res) {
  if (!tmdb.isConfigured()) {
    return res.json({ results: [], source: 'unconfigured' });
  }

  let seedItem = null;
  let favGenres = [];

  if (req.user) {
    const [lastHistory, lastFav, lastWl, prefs] = await Promise.all([
      prisma.watchHistory.findFirst({
        where: { userId: req.user.id },
        include: { movie: true, tvShow: true },
        orderBy: { watchedAt: 'desc' },
      }),
      prisma.favorite.findFirst({
        where: { userId: req.user.id },
        include: { movie: true, tvShow: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.watchlistItem.findFirst({
        where: { userId: req.user.id },
        include: { movie: true, tvShow: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.userPreference.findUnique({ where: { userId: req.user.id } }),
    ]);

    const candidate = lastFav || lastHistory || lastWl;
    if (candidate?.movie) seedItem = { type: 'movie', tmdbId: candidate.movie.tmdbId, title: candidate.movie.title };
    else if (candidate?.tvShow) seedItem = { type: 'tv', tmdbId: candidate.tvShow.tmdbId, title: candidate.tvShow.name };
    favGenres = prefs?.favoriteGenres || [];
  }

  if (seedItem) {
    try {
      const data = await tmdb.get(`/${seedItem.type}/${seedItem.tmdbId}/recommendations`, { page: 1 });
      const normalizer = seedItem.type === 'tv' ? tmdb.normalizeTvSummary : tmdb.normalizeMovieSummary;
      const list = (data.results || []).slice(0, 15).map(normalizer);
      if (list.length > 0) {
        return res.json({ results: list, source: 'personalized', basedOn: seedItem.title });
      }
    } catch {
      // Fall through to genre/trending
    }
  }

  if (favGenres.length > 0) {
    const data = await tmdb.get('/discover/movie', {
      with_genres: favGenres.join(','),
      sort_by: 'popularity.desc',
      page: 1,
    });
    const list = (data.results || []).slice(0, 15).map(tmdb.normalizeMovieSummary);
    if (list.length > 0) {
      return res.json({ results: list, source: 'genres' });
    }
  }

  const trending = await tmdb.get('/trending/all/week', { page: 1 });
  const results = (trending.results || [])
    .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
    .slice(0, 15)
    .map((r) => (r.media_type === 'tv' ? tmdb.normalizeTvSummary(r) : tmdb.normalizeMovieSummary(r)));
  res.json({ results, source: 'trending' });
}

async function subscribeNewsletter(req, res) {
  const email = req.body.email.trim().toLowerCase();
  await prisma.newsletterSubscriber.upsert({
    where: { email },
    create: { email },
    update: {},
  });
  res.status(201).json({ ok: true, message: 'Subscribed to SamCinema release alerts!' });
}

module.exports = {
  getWatchlist,
  addWatchlist,
  removeWatchlist,
  removeWatchlistByMedia,
  getFavorites,
  addFavorite,
  removeFavorite,
  removeFavoriteByMedia,
  getHistory,
  addHistory,
  clearHistory,
  getContinueWatching,
  getItemProgress,
  upsertProgress,
  removeProgress,
  getPreferences,
  updatePreferences,
  getRecommendations,
  subscribeNewsletter,
};
