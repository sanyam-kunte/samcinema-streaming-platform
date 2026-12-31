const config = require('../config/env');
const cache = require('../utils/cache');
const { AppError } = require('../utils/errors');

function isConfigured() {
  return Boolean(config.tmdb.accessToken || config.tmdb.apiKey);
}

function ensureConfigured() {
  if (!isConfigured()) {
    throw new AppError(
      'TMDB API credentials are not configured. Set TMDB_ACCESS_TOKEN (or TMDB_API_KEY) in .env.',
      503,
      'TMDB_NOT_CONFIGURED'
    );
  }
}

function imageUrl(filePath, size = 'w500') {
  if (!filePath) return null;
  if (/^(https?:)?\/\//i.test(filePath) || filePath.startsWith('./') || filePath.startsWith('data:')) {
    return filePath;
  }
  const normalized = filePath.startsWith('/') ? filePath : `/${filePath}`;
  return `${config.tmdb.imageBaseUrl}/${size}${normalized}`;
}

async function get(pathname, params = {}, ttlMs = 300_000) {
  ensureConfigured();
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  );
  const cacheKey = `tmdb:${pathname}:${JSON.stringify(cleanParams)}`;
  return cache.remember(cacheKey, ttlMs, async () => {
    const url = new URL(`${config.tmdb.baseUrl}${pathname}`);
    for (const [k, v] of Object.entries(cleanParams)) {
      url.searchParams.set(k, String(v));
    }
    const headers = { Accept: 'application/json' };
    if (config.tmdb.accessToken) {
      headers.Authorization = `Bearer ${config.tmdb.accessToken}`;
    } else if (config.tmdb.apiKey) {
      url.searchParams.set('api_key', config.tmdb.apiKey);
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const res = await fetch(url.toString(), {
          headers,
          signal: AbortSignal.timeout(12000),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = data?.status_message || res.statusText || 'TMDB request failed';
          const status = res.status === 404 ? 404 : 502;
          throw new AppError(`TMDB error (${res.status}): ${msg}`, status, 'TMDB_UPSTREAM_ERROR');
        }
        return data;
      } catch (err) {
        if (err instanceof AppError) throw err;
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
          continue;
        }
        throw new AppError('TMDB is currently unreachable. Please try again shortly.', 502, 'TMDB_UNAVAILABLE');
      }
    }
  });
}

async function getImageConfig() {
  const attribution = {
    provider: 'TMDB',
    notice: 'This product uses the TMDB API but is not endorsed or certified by TMDB.',
    url: 'https://www.themoviedb.org/',
  };
  if (!isConfigured()) {
    return {
      configured: false,
      baseUrl: config.tmdb.imageBaseUrl,
      posterSizes: ['w185', 'w342', 'w500', 'w780', 'original'],
      backdropSizes: ['w300', 'w780', 'w1280', 'original'],
      stillSizes: ['w185', 'w300', 'original'],
      profileSizes: ['w185', 'h632', 'original'],
      attribution,
    };
  }
  const data = await get('/configuration', {}, 86_400_000);
  return {
    configured: true,
    baseUrl: data.images?.secure_base_url || config.tmdb.imageBaseUrl,
    posterSizes: data.images?.poster_sizes || ['w185', 'w342', 'w500', 'w780', 'original'],
    backdropSizes: data.images?.backdrop_sizes || ['w300', 'w780', 'w1280', 'original'],
    stillSizes: data.images?.still_sizes || ['w185', 'w300', 'original'],
    profileSizes: data.images?.profile_sizes || ['w185', 'h632', 'original'],
    attribution,
  };
}

function normalizeMovieSummary(r) {
  return {
    id: r.id,
    tmdbId: r.id,
    title: r.title || r.original_title || 'Untitled',
    name: r.title || r.original_title || 'Untitled',
    overview: r.overview || '',
    posterPath: r.poster_path || null,
    posterUrl: imageUrl(r.poster_path, 'w500'),
    backdropPath: r.backdrop_path || null,
    backdropUrl: imageUrl(r.backdrop_path, 'w1280'),
    releaseDate: r.release_date || '',
    voteAverage: Number(r.vote_average || 0),
    voteCount: r.vote_count || 0,
    popularity: r.popularity || 0,
    genreIds: r.genre_ids || (r.genres ? r.genres.map((g) => g.id) : []),
    genres: r.genres ? r.genres.map((g) => g.name) : [],
    mediaType: 'movie',
  };
}

function normalizeTvSummary(r) {
  return {
    id: r.id,
    tmdbId: r.id,
    title: r.name || r.original_name || 'Untitled',
    name: r.name || r.original_name || 'Untitled',
    overview: r.overview || '',
    posterPath: r.poster_path || null,
    posterUrl: imageUrl(r.poster_path, 'w500'),
    backdropPath: r.backdrop_path || null,
    backdropUrl: imageUrl(r.backdrop_path, 'w1280'),
    releaseDate: r.first_air_date || '',
    firstAirDate: r.first_air_date || '',
    voteAverage: Number(r.vote_average || 0),
    voteCount: r.vote_count || 0,
    popularity: r.popularity || 0,
    genreIds: r.genre_ids || (r.genres ? r.genres.map((g) => g.id) : []),
    genres: r.genres ? r.genres.map((g) => g.name) : [],
    mediaType: 'tv',
  };
}

function normalizeVideos(videosObj) {
  return (videosObj?.results || [])
    .filter((v) => v.site === 'YouTube')
    .map((v) => ({
      id: v.id,
      key: v.key,
      name: v.name,
      type: v.type,
      official: Boolean(v.official),
      size: v.size,
    }));
}

function normalizeCredits(creditsObj) {
  return {
    cast: (creditsObj?.cast || []).slice(0, 20).map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character || '',
      profilePath: c.profile_path || null,
      profileUrl: imageUrl(c.profile_path, 'w185'),
    })),
    crew: (creditsObj?.crew || [])
      .filter((c) => ['Director', 'Producer', 'Executive Producer', 'Creator', 'Writer', 'Screenplay'].includes(c.job))
      .slice(0, 12)
      .map((c) => ({
        id: c.id,
        name: c.name,
        job: c.job,
        department: c.department,
        profilePath: c.profile_path || null,
        profileUrl: imageUrl(c.profile_path, 'w185'),
      })),
  };
}

function normalizeMovieDetails(d) {
  return {
    ...normalizeMovieSummary(d),
    tagline: d.tagline || '',
    runtime: d.runtime || null,
    status: d.status || '',
    imdbId: d.imdb_id || null,
    budget: d.budget || 0,
    revenue: d.revenue || 0,
    originalLanguage: d.original_language || 'en',
    genres: (d.genres || []).map((g) => ({ id: g.id, name: g.name })),
    genreNames: (d.genres || []).map((g) => g.name),
    credits: normalizeCredits(d.credits),
    videos: { results: normalizeVideos(d.videos) },
    recommendations: (d.recommendations?.results || []).slice(0, 12).map(normalizeMovieSummary),
    similar: (d.similar?.results || []).slice(0, 12).map(normalizeMovieSummary),
  };
}

function normalizeTvDetails(d) {
  return {
    ...normalizeTvSummary(d),
    tagline: d.tagline || '',
    status: d.status || '',
    numberOfSeasons: d.number_of_seasons || 0,
    numberOfEpisodes: d.number_of_episodes || 0,
    episodeRunTime: d.episode_run_time || [],
    originalLanguage: d.original_language || 'en',
    genres: (d.genres || []).map((g) => ({ id: g.id, name: g.name })),
    genreNames: (d.genres || []).map((g) => g.name),
    seasons: (d.seasons || []).map((s) => ({
      id: s.id || s.season_number,
      tmdbId: s.id || null,
      number: s.season_number,
      seasonNumber: s.season_number,
      name: s.name || `Season ${s.season_number}`,
      overview: s.overview || '',
      episodeCount: s.episode_count || 0,
      airDate: s.air_date || '',
      posterPath: s.poster_path || null,
      posterUrl: imageUrl(s.poster_path, 'w342'),
    })),
    credits: normalizeCredits(d.credits),
    videos: { results: normalizeVideos(d.videos) },
    recommendations: (d.recommendations?.results || []).slice(0, 12).map(normalizeTvSummary),
    similar: (d.similar?.results || []).slice(0, 12).map(normalizeTvSummary),
  };
}

function normalizePersonSummary(r) {
  return {
    id: r.id,
    tmdbId: r.id,
    name: r.name || 'Unknown',
    title: r.name || 'Unknown',
    knownForDepartment: r.known_for_department || '',
    profilePath: r.profile_path || null,
    profileUrl: imageUrl(r.profile_path, 'w300'),
    posterPath: r.profile_path || null,
    posterUrl: imageUrl(r.profile_path, 'w300'),
    knownFor: (r.known_for || []).slice(0, 4).map((k) => ({
      id: k.id,
      mediaType: k.media_type,
      title: k.title || k.name || '',
      posterUrl: imageUrl(k.poster_path, 'w185'),
    })),
    mediaType: 'person',
  };
}

function normalizeEpisode(e, seasonNumber) {
  return {
    id: e.id || e.episode_number,
    tmdbId: e.id || null,
    number: e.episode_number,
    episodeNumber: e.episode_number,
    seasonNumber: e.season_number ?? Number(seasonNumber),
    name: e.name || `Episode ${e.episode_number}`,
    overview: e.overview || '',
    stillPath: e.still_path || null,
    stillUrl: imageUrl(e.still_path, 'w500'),
    airDate: e.air_date || '',
    runtime: e.runtime || null,
    voteAverage: Number(e.vote_average || 0),
  };
}

module.exports = {
  isConfigured,
  ensureConfigured,
  get,
  imageUrl,
  getImageConfig,
  normalizeMovieSummary,
  normalizeMovieDetails,
  normalizeTvSummary,
  normalizeTvDetails,
  normalizePersonSummary,
  normalizeEpisode,
  normalizeVideos,
  normalizeCredits,
};
