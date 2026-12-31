const prisma = require('../utils/prisma');
const catalog = require('../services/catalog');
const cf = require('../services/cloudflare');
const tmdb = require('../services/tmdb');
const watchmode = require('../services/watchmode');
const { AppError } = require('../utils/errors');

async function getStats(req, res) {
  const [countsRow] = await prisma.$queryRaw`
    SELECT
      (SELECT COUNT(*)::int FROM "User") AS users,
      (SELECT COUNT(*)::int FROM "Movie") AS movies,
      (SELECT COUNT(*)::int FROM "TVShow") AS "tvShows",
      (SELECT COUNT(*)::int FROM "Season") AS seasons,
      (SELECT COUNT(*)::int FROM "Episode") AS episodes,
      (SELECT COUNT(*)::int FROM "VideoAsset") AS "totalAssets",
      (SELECT COUNT(*)::int FROM "VideoAsset" WHERE "playbackReady" = true AND "status" = 'ready') AS "readyAssets",
      (SELECT COALESCE(SUM("viewCount"), 0)::int FROM "VideoAsset") AS "totalViews",
      (SELECT COUNT(*)::int FROM "WatchlistItem") AS watchlist,
      (SELECT COUNT(*)::int FROM "Favorite") AS favorites,
      (SELECT COUNT(*)::int FROM "WatchHistory") AS history,
      (SELECT COUNT(*)::int FROM "Featured" WHERE "active" = true) AS featured,
      (SELECT COUNT(*)::int FROM "NewsletterSubscriber") AS subscribers
  `;

  const topAssets = await prisma.videoAsset.findMany({
    orderBy: { viewCount: 'desc' },
    take: 10,
    include: { movie: true, tvShow: true, episode: { include: { season: true } } },
  });

  const recentHistory = await prisma.watchHistory.findMany({
    orderBy: { watchedAt: 'desc' },
    take: 15,
    include: {
      user: { select: { username: true, email: true } },
      movie: { select: { title: true, tmdbId: true } },
      tvShow: { select: { name: true, tmdbId: true } },
      episode: { select: { name: true, number: true } },
    },
  });

  res.json({
    stats: countsRow,
    integrations: {
      tmdb: tmdb.isConfigured(),
      watchmode: watchmode.isConfigured(),
      cloudflare: cf.isConfigured(),
    },
    topAssets,
    recentHistory,
  });
}

async function listUsers(req, res) {
  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      username: true,
      displayName: true,
      role: true,
      createdAt: true,
      _count: { select: { watchlist: true, favorites: true, watchHistory: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ users });
}

async function updateUserRole(req, res) {
  const { role } = req.body;
  if (req.params.id === req.user.id && role !== 'ADMIN') {
    throw new AppError('You cannot remove your own administrator role', 400, 'CANNOT_DEMOTE_SELF');
  }
  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: { role },
    select: { id: true, email: true, username: true, role: true },
  });
  res.json({ user });
}

async function listContent(req, res) {
  const [movies, tvShows] = await Promise.all([
    prisma.movie.findMany({
      include: { videoAssets: true },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.tVShow.findMany({
      include: {
        seasons: {
          orderBy: { number: 'asc' },
          include: {
            episodes: {
              orderBy: { number: 'asc' },
              include: { videoAssets: true },
            },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    }),
  ]);
  res.json({ movies, tvShows });
}

async function createOrUpdateMovie(req, res) {
  const data = req.body;
  const tmdbId = Number(data.tmdbId);
  const existing = await prisma.movie.findUnique({ where: { tmdbId } });

  if (!existing) {
    const created = await catalog.ensureMovieRecord(data);
    return res.status(201).json({ movie: created });
  }

  const updated = await prisma.movie.update({
    where: { id: existing.id },
    data: {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.tagline !== undefined ? { tagline: data.tagline } : {}),
      ...(data.overview !== undefined ? { overview: data.overview } : {}),
      ...(data.posterPath !== undefined ? { posterPath: catalog.normalizePosterOrPath(data.posterPath) } : {}),
      ...(data.backdropPath !== undefined ? { backdropPath: catalog.normalizePosterOrPath(data.backdropPath) } : {}),
      ...(data.releaseDate !== undefined ? { releaseDate: data.releaseDate } : {}),
      ...(data.runtime !== undefined ? { runtime: data.runtime ? Number(data.runtime) : null } : {}),
      ...(data.voteAverage !== undefined ? { voteAverage: Number(data.voteAverage) } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.genres !== undefined ? { genres: data.genres } : {}),
    },
  });
  res.json({ movie: updated });
}

async function updateMovieById(req, res) {
  const data = req.body;
  const movie = await prisma.movie.update({
    where: { id: req.params.id },
    data: {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.tagline !== undefined ? { tagline: data.tagline } : {}),
      ...(data.overview !== undefined ? { overview: data.overview } : {}),
      ...(data.posterPath !== undefined ? { posterPath: catalog.normalizePosterOrPath(data.posterPath) } : {}),
      ...(data.backdropPath !== undefined ? { backdropPath: catalog.normalizePosterOrPath(data.backdropPath) } : {}),
      ...(data.releaseDate !== undefined ? { releaseDate: data.releaseDate } : {}),
      ...(data.runtime !== undefined ? { runtime: data.runtime ? Number(data.runtime) : null } : {}),
      ...(data.voteAverage !== undefined ? { voteAverage: Number(data.voteAverage) } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.genres !== undefined ? { genres: data.genres } : {}),
    },
  });
  res.json({ movie });
}

async function deleteMovie(req, res) {
  await prisma.movie.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
}

async function createOrUpdateTvShow(req, res) {
  const data = req.body;
  const tmdbId = Number(data.tmdbId);
  const existing = await prisma.tVShow.findUnique({ where: { tmdbId } });

  if (!existing) {
    const created = await catalog.ensureTvShowRecord(data);
    return res.status(201).json({ tvShow: created });
  }

  const updated = await prisma.tVShow.update({
    where: { id: existing.id },
    data: {
      ...(data.name !== undefined || data.title !== undefined ? { name: data.name || data.title } : {}),
      ...(data.tagline !== undefined ? { tagline: data.tagline } : {}),
      ...(data.overview !== undefined ? { overview: data.overview } : {}),
      ...(data.posterPath !== undefined ? { posterPath: catalog.normalizePosterOrPath(data.posterPath) } : {}),
      ...(data.backdropPath !== undefined ? { backdropPath: catalog.normalizePosterOrPath(data.backdropPath) } : {}),
      ...(data.firstAirDate !== undefined ? { firstAirDate: data.firstAirDate } : {}),
      ...(data.voteAverage !== undefined ? { voteAverage: Number(data.voteAverage) } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.genres !== undefined ? { genres: data.genres } : {}),
    },
  });
  res.json({ tvShow: updated });
}

async function updateTvShowById(req, res) {
  const data = req.body;
  const tvShow = await prisma.tVShow.update({
    where: { id: req.params.id },
    data: {
      ...(data.name !== undefined || data.title !== undefined ? { name: data.name || data.title } : {}),
      ...(data.tagline !== undefined ? { tagline: data.tagline } : {}),
      ...(data.overview !== undefined ? { overview: data.overview } : {}),
      ...(data.posterPath !== undefined ? { posterPath: catalog.normalizePosterOrPath(data.posterPath) } : {}),
      ...(data.backdropPath !== undefined ? { backdropPath: catalog.normalizePosterOrPath(data.backdropPath) } : {}),
      ...(data.firstAirDate !== undefined ? { firstAirDate: data.firstAirDate } : {}),
      ...(data.voteAverage !== undefined ? { voteAverage: Number(data.voteAverage) } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.genres !== undefined ? { genres: data.genres } : {}),
    },
  });
  res.json({ tvShow });
}

async function deleteTvShow(req, res) {
  await prisma.tVShow.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
}

async function upsertSeason(req, res) {
  const tvShow = await prisma.tVShow.findUnique({ where: { id: req.params.tvShowId } });
  if (!tvShow) throw new AppError('TV Show not found', 404, 'NOT_FOUND');

  const number = Number(req.body.number);
  const season = await prisma.season.upsert({
    where: { tvShowId_number: { tvShowId: tvShow.id, number } },
    create: {
      tvShowId: tvShow.id,
      number,
      name: req.body.name || `Season ${number}`,
      overview: req.body.overview || null,
      posterPath: catalog.normalizePosterOrPath(req.body.posterPath),
      airDate: req.body.airDate || null,
    },
    update: {
      name: req.body.name || undefined,
      overview: req.body.overview ?? undefined,
      posterPath: req.body.posterPath !== undefined ? catalog.normalizePosterOrPath(req.body.posterPath) : undefined,
      airDate: req.body.airDate ?? undefined,
    },
  });
  res.status(201).json({ season });
}

async function upsertEpisode(req, res) {
  const tvShow = await prisma.tVShow.findUnique({ where: { id: req.params.tvShowId } });
  if (!tvShow) throw new AppError('TV Show not found', 404, 'NOT_FOUND');

  const { season, episode } = await catalog.ensureSeasonAndEpisode({
    tvShowId: tvShow.id,
    tvTmdbId: tvShow.tmdbId,
    seasonNumber: req.body.seasonNumber,
    episodeNumber: req.body.number,
    episodeTitle: req.body.name,
    episodeOverview: req.body.overview,
    stillPath: req.body.stillPath,
    runtime: req.body.runtime,
    airDate: req.body.airDate,
  });

  const updated = await prisma.episode.update({
    where: { id: episode.id },
    data: {
      ...(req.body.name ? { name: req.body.name } : {}),
      ...(req.body.overview !== undefined ? { overview: req.body.overview } : {}),
      ...(req.body.runtime !== undefined ? { runtime: req.body.runtime ? Number(req.body.runtime) : null } : {}),
      ...(req.body.airDate !== undefined ? { airDate: req.body.airDate } : {}),
      ...(req.body.stillPath !== undefined ? { stillPath: catalog.normalizePosterOrPath(req.body.stillPath) } : {}),
    },
  });

  res.status(201).json({ season, episode: updated });
}

async function deleteEpisode(req, res) {
  await prisma.episode.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
}

async function listAssets(req, res) {
  const assets = await prisma.videoAsset.findMany({
    include: {
      movie: true,
      tvShow: true,
      episode: { include: { season: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ assets });
}

async function listFeatured(req, res) {
  const featured = await prisma.featured.findMany({
    where: req.query.all === 'true' ? {} : { active: true },
    orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
  });
  res.json({
    featured: featured.map((f) => ({
      ...f,
      posterUrl: tmdb.imageUrl(f.posterPath, 'w500'),
      backdropUrl: tmdb.imageUrl(f.backdropPath, 'w1280'),
    })),
  });
}

async function createFeatured(req, res) {
  const { tmdbId, mediaType, title, overview, posterPath, backdropPath, badge, priority, active } = req.body;
  let enriched = {};
  if ((!title || !backdropPath || !overview) && tmdb.isConfigured()) {
    try {
      const details = await tmdb.get(`/${mediaType === 'tv' ? 'tv' : 'movie'}/${Number(tmdbId)}`);
      enriched = {
        title: details.title || details.name,
        overview: details.overview,
        posterPath: details.poster_path,
        backdropPath: details.backdrop_path,
      };
    } catch {
      enriched = {};
    }
  }

  const item = await prisma.featured.upsert({
    where: { tmdbId_mediaType: { tmdbId: Number(tmdbId), mediaType } },
    create: {
      tmdbId: Number(tmdbId),
      mediaType,
      title: title || enriched.title || `Title #${tmdbId}`,
      overview: overview ?? enriched.overview ?? null,
      posterPath: catalog.normalizePosterOrPath(posterPath) ?? enriched.posterPath ?? null,
      backdropPath: catalog.normalizePosterOrPath(backdropPath) ?? enriched.backdropPath ?? null,
      badge: badge || 'Featured',
      priority: Number(priority) || 0,
      active: active !== undefined ? Boolean(active) : true,
    },
    update: {
      title: title || enriched.title || undefined,
      overview: overview ?? enriched.overview ?? undefined,
      posterPath: posterPath !== undefined ? catalog.normalizePosterOrPath(posterPath) : enriched.posterPath ?? undefined,
      backdropPath: backdropPath !== undefined ? catalog.normalizePosterOrPath(backdropPath) : enriched.backdropPath ?? undefined,
      badge: badge || undefined,
      priority: priority !== undefined ? Number(priority) : undefined,
      active: active !== undefined ? Boolean(active) : undefined,
    },
  });
  res.status(201).json({ item });
}

async function deleteFeatured(req, res) {
  await prisma.featured.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
}

module.exports = {
  getStats,
  listUsers,
  updateUserRole,
  listContent,
  createOrUpdateMovie,
  updateMovieById,
  deleteMovie,
  createOrUpdateTvShow,
  updateTvShowById,
  deleteTvShow,
  upsertSeason,
  upsertEpisode,
  deleteEpisode,
  listAssets,
  listFeatured,
  createFeatured,
  deleteFeatured,
};
