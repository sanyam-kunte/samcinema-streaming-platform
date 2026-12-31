const prisma = require('../utils/prisma');
const cf = require('../services/cloudflare');
const catalog = require('../services/catalog');
const tmdb = require('../services/tmdb');
const { AppError } = require('../utils/errors');

async function authorizePlayback(req, res) {
  const { assetId, mediaType, tmdbId, seasonNumber, episodeNumber } = req.query;

  let asset = null;
  let movie = null;
  let tvShow = null;
  let episode = null;

  if (assetId) {
    asset = await prisma.videoAsset.findUnique({
      where: { id: assetId },
      include: { movie: true, tvShow: true, episode: { include: { season: { include: { tvShow: true } } } } },
    });
    if (asset) {
      movie = asset.movie;
      tvShow = asset.tvShow || asset.episode?.season?.tvShow || null;
      episode = asset.episode || null;
    }
  } else if (mediaType === 'movie' && tmdbId) {
    movie = await prisma.movie.findUnique({ where: { tmdbId: Number(tmdbId) } });
    if (movie) {
      asset = await prisma.videoAsset.findFirst({
        where: { movieId: movie.id, status: 'ready', playbackReady: true },
        orderBy: { createdAt: 'desc' },
      });
    }
  } else if ((mediaType === 'episode' || mediaType === 'tv') && tmdbId && seasonNumber !== undefined && episodeNumber !== undefined) {
    tvShow = await prisma.tVShow.findUnique({ where: { tmdbId: Number(tmdbId) } });
    if (tvShow) {
      const season = await prisma.season.findUnique({
        where: { tvShowId_number: { tvShowId: tvShow.id, number: Number(seasonNumber) } },
      });
      if (season) {
        episode = await prisma.episode.findUnique({
          where: { seasonId_number: { seasonId: season.id, number: Number(episodeNumber) } },
          include: { season: true },
        });
        if (episode) {
          asset = await prisma.videoAsset.findFirst({
            where: { episodeId: episode.id, status: 'ready', playbackReady: true },
            orderBy: { createdAt: 'desc' },
          });
        }
      }
    }
  }

  if (!asset || !asset.playbackReady || asset.status !== 'ready') {
    throw new AppError(
      'No authorized internal stream is available for this title. Please check legal streaming providers.',
      404,
      'NO_AUTHORIZED_ASSET'
    );
  }

  const playback = await cf.getAuthorizedPlayback(asset);

  // Increment view count & track watch history asynchronously
  await prisma.videoAsset.update({
    where: { id: asset.id },
    data: { viewCount: { increment: 1 } },
  });

  await prisma.watchHistory.create({
    data: {
      userId: req.user.id,
      mediaType: episode ? 'tv' : 'movie',
      movieId: movie?.id || null,
      tvShowId: tvShow?.id || null,
      episodeId: episode?.id || null,
      durationSec: asset.duration || episode?.runtime ? (episode.runtime * 60) : null,
    },
  });

  // Lookup saved playback progress
  const resolvedMediaType = episode ? 'tv' : 'movie';
  const resolvedTmdbId = movie?.tmdbId || tvShow?.tmdbId;
  const sNum = episode?.season?.number ?? (seasonNumber !== undefined ? Number(seasonNumber) : undefined);
  const eNum = episode?.number ?? (episodeNumber !== undefined ? Number(episodeNumber) : undefined);

  const progressKey = resolvedMediaType === 'tv' && sNum !== undefined && eNum !== undefined
    ? `tv:${resolvedTmdbId}:s${sNum}:e${eNum}`
    : `${resolvedMediaType}:${resolvedTmdbId}`;

  const progress = await prisma.playbackProgress.findUnique({
    where: { userId_progressKey: { userId: req.user.id, progressKey } },
  });

  // Next & Previous episode lookup if TV episode
  let prevEpisode = null;
  let nextEpisode = null;
  if (episode && tvShow) {
    const seasonEps = await prisma.episode.findMany({
      where: { seasonId: episode.seasonId },
      include: { videoAssets: { where: { status: 'ready', playbackReady: true } } },
      orderBy: { number: 'asc' },
    });
    const idx = seasonEps.findIndex((x) => x.id === episode.id);
    if (idx > 0) {
      const p = seasonEps[idx - 1];
      prevEpisode = {
        seasonNumber: sNum,
        episodeNumber: p.number,
        name: p.name,
        authorized: p.videoAssets.length > 0,
        assetId: p.videoAssets[0]?.id || null,
      };
    }
    if (idx >= 0 && idx < seasonEps.length - 1) {
      const n = seasonEps[idx + 1];
      nextEpisode = {
        seasonNumber: sNum,
        episodeNumber: n.number,
        name: n.name,
        authorized: n.videoAssets.length > 0,
        assetId: n.videoAssets[0]?.id || null,
      };
    }
  }

  res.json({
    authorized: true,
    hlsUrl: playback.hlsUrl,
    signed: playback.signed,
    expiresInSec: playback.expiresInSec,
    asset: {
      id: asset.id,
      cfVideoId: asset.cfVideoId,
      title: asset.title,
      assetType: asset.assetType,
      duration: asset.duration,
      thumbnailUrl: asset.thumbnailUrl,
      subtitles: Array.isArray(asset.subtitles) ? asset.subtitles : [],
      audioTracks: Array.isArray(asset.audioTracks) ? asset.audioTracks : [],
    },
    media: {
      mediaType: resolvedMediaType,
      tmdbId: resolvedTmdbId,
      title: movie ? movie.title : tvShow ? tvShow.name : asset.title,
      backdropUrl: tmdb.imageUrl(movie?.backdropPath || tvShow?.backdropPath, 'w1280'),
      posterUrl: tmdb.imageUrl(movie?.posterPath || tvShow?.posterPath, 'w500'),
      seasonNumber: sNum ?? null,
      episodeNumber: eNum ?? null,
      episodeName: episode?.name || null,
      overview: episode?.overview || movie?.overview || tvShow?.overview || '',
    },
    resumePositionSec: progress?.positionSec || 0,
    prevEpisode,
    nextEpisode,
  });
}

async function createDirectUpload(req, res) {
  const { title, maxDurationSeconds, requireSignedUrls = true } = req.body;
  const upload = await cf.createDirectUpload({
    maxDurationSeconds,
    requireSignedUrls,
    meta: { title: title || 'SamCinema Authorized Upload', uploadedBy: req.user.id },
  });
  res.json({ uploadURL: upload.uploadURL, uid: upload.uid });
}

async function registerAsset(req, res) {
  const {
    cfVideoId,
    title,
    assetType = 'movie',
    tmdbId,
    seasonNumber,
    episodeNumber,
    requireSignedUrls = true,
    subtitles = [],
    audioTracks = [],
    markReady = false,
  } = req.body;

  let movieId = null;
  let tvShowId = null;
  let episodeId = null;
  let resolvedTitle = title;

  if (tmdbId) {
    if (assetType === 'movie') {
      const movie = await catalog.ensureMovieRecord({ tmdbId, title });
      movieId = movie.id;
      if (!resolvedTitle) resolvedTitle = movie.title;
    } else {
      const show = await catalog.ensureTvShowRecord({ tmdbId, name: title });
      tvShowId = show.id;
      if (seasonNumber !== undefined && episodeNumber !== undefined) {
        const { episode } = await catalog.ensureSeasonAndEpisode({
          tvShowId: show.id,
          tvTmdbId: Number(tmdbId),
          seasonNumber,
          episodeNumber,
        });
        episodeId = episode.id;
        if (!resolvedTitle) resolvedTitle = `${show.name} S${seasonNumber}E${episodeNumber} - ${episode.name}`;
      }
    }
  }

  let status = markReady ? 'ready' : 'processing';
  let playbackReady = Boolean(markReady);
  let duration = null;
  let thumbnailUrl = null;
  let hlsUrl = null;

  if (cf.isConfigured()) {
    try {
      const remote = await cf.getVideo(cfVideoId);
      const ready = Boolean(remote.readyToStream || remote.status?.state === 'ready');
      status = ready ? 'ready' : remote.status?.state || 'processing';
      playbackReady = ready;
      duration = remote.duration ? Math.round(remote.duration) : null;
      thumbnailUrl = remote.thumbnail || null;
      hlsUrl = remote.playback?.hls || cf.buildHlsUrl(cfVideoId, null);
    } catch {
      // Video may still be uploading via direct creator upload URL
    }
  }

  const asset = await prisma.videoAsset.upsert({
    where: { cfVideoId },
    create: {
      cfVideoId,
      title: resolvedTitle || `Video ${cfVideoId}`,
      assetType,
      status,
      duration,
      requireSignedUrls: Boolean(requireSignedUrls),
      playbackReady,
      thumbnailUrl,
      hlsUrl,
      subtitles,
      audioTracks,
      movieId,
      tvShowId,
      episodeId,
      createdBy: req.user.id,
    },
    update: {
      title: resolvedTitle || undefined,
      assetType,
      status,
      duration,
      requireSignedUrls: Boolean(requireSignedUrls),
      playbackReady,
      thumbnailUrl,
      hlsUrl,
      subtitles,
      audioTracks,
      movieId,
      tvShowId,
      episodeId,
    },
    include: { movie: true, tvShow: true, episode: { include: { season: true } } },
  });

  res.status(201).json({ asset });
}

async function syncAsset(req, res) {
  const existing = await prisma.videoAsset.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new AppError('Video asset not found', 404, 'NOT_FOUND');

  const remote = await cf.getVideo(existing.cfVideoId);
  const ready = Boolean(remote.readyToStream || remote.status?.state === 'ready');
  const updated = await prisma.videoAsset.update({
    where: { id: existing.id },
    data: {
      status: ready ? 'ready' : remote.status?.state || existing.status,
      playbackReady: ready,
      duration: remote.duration ? Math.round(remote.duration) : existing.duration,
      thumbnailUrl: remote.thumbnail || existing.thumbnailUrl,
      hlsUrl: remote.playback?.hls || existing.hlsUrl,
    },
    include: { movie: true, tvShow: true, episode: { include: { season: true } } },
  });
  res.json({ asset: updated, remote });
}

async function getRemoteStatus(req, res) {
  const video = await cf.getVideo(req.params.cfVideoId);
  res.json({ video });
}

async function deleteAsset(req, res) {
  const { id } = req.params;
  const asset = await prisma.videoAsset.findFirst({
    where: { OR: [{ id }, { cfVideoId: id }] },
  });
  if (!asset) throw new AppError('Video asset not found', 404, 'NOT_FOUND');

  if (cf.isConfigured()) {
    await cf.deleteVideo(asset.cfVideoId);
  }
  await prisma.videoAsset.delete({ where: { id: asset.id } });
  res.json({ ok: true });
}

module.exports = {
  authorizePlayback,
  createDirectUpload,
  registerAsset,
  syncAsset,
  getRemoteStatus,
  deleteAsset,
};
