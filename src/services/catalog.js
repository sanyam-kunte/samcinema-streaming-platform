const prisma = require('../utils/prisma');
const tmdb = require('./tmdb');

function normalizePosterOrPath(val) {
  if (!val) return null;
  if (val.startsWith('https://image.tmdb.org/t/p/')) {
    const idx = val.indexOf('/', 'https://image.tmdb.org/t/p/'.length);
    return idx >= 0 ? val.slice(idx) : val;
  }
  return val;
}

async function ensureMovieRecord({ tmdbId, title, overview, posterPath, backdropPath, releaseDate, runtime, voteAverage, genres, tagline, status }) {
  const idNum = Number(tmdbId);
  let movie = await prisma.movie.findUnique({ where: { tmdbId: idNum } });
  if (movie) return movie;

  let enriched = {};
  if ((!title || !overview) && tmdb.isConfigured()) {
    try {
      const details = await tmdb.get(`/movie/${idNum}`);
      enriched = {
        title: details.title,
        tagline: details.tagline || null,
        overview: details.overview || '',
        posterPath: details.poster_path || null,
        backdropPath: details.backdrop_path || null,
        releaseDate: details.release_date || null,
        runtime: details.runtime || null,
        voteAverage: details.vote_average || null,
        status: details.status || null,
        genres: (details.genres || []).map((g) => g.name),
      };
    } catch {
      enriched = {};
    }
  }

  return prisma.movie.create({
    data: {
      tmdbId: idNum,
      title: title || enriched.title || `Movie #${idNum}`,
      tagline: tagline ?? enriched.tagline ?? null,
      overview: overview ?? enriched.overview ?? '',
      posterPath: normalizePosterOrPath(posterPath) ?? enriched.posterPath ?? null,
      backdropPath: normalizePosterOrPath(backdropPath) ?? enriched.backdropPath ?? null,
      releaseDate: releaseDate ?? enriched.releaseDate ?? null,
      runtime: runtime ? Number(runtime) : enriched.runtime ?? null,
      voteAverage: voteAverage !== undefined && voteAverage !== null ? Number(voteAverage) : enriched.voteAverage ?? null,
      status: status ?? enriched.status ?? null,
      genres: Array.isArray(genres) ? genres : enriched.genres || [],
    },
  });
}

async function ensureTvShowRecord({ tmdbId, title, name, overview, posterPath, backdropPath, firstAirDate, voteAverage, genres, tagline, status, numberOfSeasons, numberOfEpisodes }) {
  const idNum = Number(tmdbId);
  let show = await prisma.tVShow.findUnique({ where: { tmdbId: idNum } });
  if (show) return show;

  let enriched = {};
  if ((!title && !name || !overview) && tmdb.isConfigured()) {
    try {
      const details = await tmdb.get(`/tv/${idNum}`);
      enriched = {
        name: details.name,
        tagline: details.tagline || null,
        overview: details.overview || '',
        posterPath: details.poster_path || null,
        backdropPath: details.backdrop_path || null,
        firstAirDate: details.first_air_date || null,
        voteAverage: details.vote_average || null,
        status: details.status || null,
        numberOfSeasons: details.number_of_seasons || null,
        numberOfEpisodes: details.number_of_episodes || null,
        genres: (details.genres || []).map((g) => g.name),
      };
    } catch {
      enriched = {};
    }
  }

  return prisma.tVShow.create({
    data: {
      tmdbId: idNum,
      name: name || title || enriched.name || `Series #${idNum}`,
      tagline: tagline ?? enriched.tagline ?? null,
      overview: overview ?? enriched.overview ?? '',
      posterPath: normalizePosterOrPath(posterPath) ?? enriched.posterPath ?? null,
      backdropPath: normalizePosterOrPath(backdropPath) ?? enriched.backdropPath ?? null,
      firstAirDate: firstAirDate ?? enriched.firstAirDate ?? null,
      voteAverage: voteAverage !== undefined && voteAverage !== null ? Number(voteAverage) : enriched.voteAverage ?? null,
      status: status ?? enriched.status ?? null,
      numberOfSeasons: numberOfSeasons ? Number(numberOfSeasons) : enriched.numberOfSeasons ?? null,
      numberOfEpisodes: numberOfEpisodes ? Number(numberOfEpisodes) : enriched.numberOfEpisodes ?? null,
      genres: Array.isArray(genres) ? genres : enriched.genres || [],
    },
  });
}

async function ensureSeasonAndEpisode({ tvShowId, tvTmdbId, seasonNumber, episodeNumber, episodeTitle, episodeOverview, stillPath, runtime, airDate }) {
  const sNum = Number(seasonNumber);
  const eNum = Number(episodeNumber);

  let season = await prisma.season.findUnique({
    where: { tvShowId_number: { tvShowId, number: sNum } },
  });
  if (!season) {
    let sMeta = {};
    if (tvTmdbId && tmdb.isConfigured()) {
      try {
        const sd = await tmdb.get(`/tv/${tvTmdbId}/season/${sNum}`);
        sMeta = {
          tmdbId: sd.id || null,
          name: sd.name || `Season ${sNum}`,
          overview: sd.overview || null,
          posterPath: sd.poster_path || null,
          airDate: sd.air_date || null,
        };
      } catch {
        sMeta = {};
      }
    }
    season = await prisma.season.create({
      data: {
        tvShowId,
        number: sNum,
        tmdbId: sMeta.tmdbId ?? null,
        name: sMeta.name || `Season ${sNum}`,
        overview: sMeta.overview ?? null,
        posterPath: sMeta.posterPath ?? null,
        airDate: sMeta.airDate ?? null,
      },
    });
  }

  let episode = await prisma.episode.findUnique({
    where: { seasonId_number: { seasonId: season.id, number: eNum } },
  });
  if (!episode) {
    let eMeta = {};
    if (tvTmdbId && tmdb.isConfigured() && (!episodeTitle || !stillPath)) {
      try {
        const ed = await tmdb.get(`/tv/${tvTmdbId}/season/${sNum}/episode/${eNum}`);
        eMeta = {
          tmdbId: ed.id || null,
          name: ed.name || `Episode ${eNum}`,
          overview: ed.overview || null,
          stillPath: ed.still_path || null,
          airDate: ed.air_date || null,
          runtime: ed.runtime || null,
        };
      } catch {
        eMeta = {};
      }
    }
    episode = await prisma.episode.create({
      data: {
        seasonId: season.id,
        number: eNum,
        tmdbId: eMeta.tmdbId ?? null,
        name: episodeTitle || eMeta.name || `Episode ${eNum}`,
        overview: episodeOverview ?? eMeta.overview ?? null,
        stillPath: normalizePosterOrPath(stillPath) ?? eMeta.stillPath ?? null,
        airDate: airDate ?? eMeta.airDate ?? null,
        runtime: runtime ? Number(runtime) : eMeta.runtime ?? null,
      },
    });
  }

  return { season, episode };
}

async function resolveMediaIds(payload) {
  const mediaType = payload.mediaType === 'tv' ? 'tv' : 'movie';
  const tmdbId = Number(payload.tmdbId);
  if (mediaType === 'movie') {
    const movie = await ensureMovieRecord({ ...payload, tmdbId });
    return { mediaType, movieId: movie.id, tvShowId: null, episodeId: null, mediaKey: `movie:${tmdbId}`, movie, tvShow: null };
  }
  const tvShow = await ensureTvShowRecord({ ...payload, tmdbId });
  let episode = null;
  if (payload.seasonNumber !== undefined && payload.episodeNumber !== undefined) {
    const res = await ensureSeasonAndEpisode({
      tvShowId: tvShow.id,
      tvTmdbId: tmdbId,
      seasonNumber: payload.seasonNumber,
      episodeNumber: payload.episodeNumber,
      episodeTitle: payload.episodeTitle,
    });
    episode = res.episode;
  } else if (payload.episodeId) {
    episode = await prisma.episode.findUnique({ where: { id: payload.episodeId } });
  }
  return {
    mediaType,
    movieId: null,
    tvShowId: tvShow.id,
    episodeId: episode ? episode.id : null,
    mediaKey: `tv:${tmdbId}`,
    movie: null,
    tvShow,
    episode,
  };
}

async function findAuthorizedAssetsForMovie(tmdbId) {
  const movie = await prisma.movie.findUnique({
    where: { tmdbId: Number(tmdbId) },
    include: {
      videoAssets: {
        where: { status: 'ready', playbackReady: true },
        orderBy: { createdAt: 'desc' },
      },
    },
  });
  return movie?.videoAssets || [];
}

async function findAuthorizedAssetsForTv(tmdbId) {
  const show = await prisma.tVShow.findUnique({
    where: { tmdbId: Number(tmdbId) },
    include: {
      seasons: {
        include: {
          episodes: {
            include: {
              videoAssets: {
                where: { status: 'ready', playbackReady: true },
                orderBy: { createdAt: 'desc' },
              },
            },
          },
        },
      },
    },
  });
  if (!show) return new Map();
  const map = new Map();
  for (const s of show.seasons) {
    for (const ep of s.episodes) {
      if (ep.videoAssets.length > 0) {
        map.set(`${s.number}:${ep.number}`, {
          asset: ep.videoAssets[0],
          episodeId: ep.id,
          seasonNumber: s.number,
          episodeNumber: ep.number,
        });
      }
    }
  }
  return map;
}

module.exports = {
  normalizePosterOrPath,
  ensureMovieRecord,
  ensureTvShowRecord,
  ensureSeasonAndEpisode,
  resolveMediaIds,
  findAuthorizedAssetsForMovie,
  findAuthorizedAssetsForTv,
};
