const API_BASE = '';

async function api(path, { method = 'GET', body } = {}) {
  const opts = {
    method,
    credentials: 'include',
    headers: { Accept: 'application/json' },
  };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(`${API_BASE}${path}`, opts);
  if (res.status === 204) return null;
  const text = await res.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }
  if (!res.ok) {
    const err = new Error(parsed?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = parsed?.code || 'API_ERROR';
    err.details = parsed?.details;
    throw err;
  }
  return parsed;
}

const movies = {
  trending: (page = 1, timeWindow = 'week') => api(`/api/movies/trending?timeWindow=${timeWindow}&page=${page}`),
  popular: (page = 1) => api(`/api/movies/popular?page=${page}`),
  topRated: (page = 1) => api(`/api/movies/top-rated?page=${page}`),
  upcoming: (page = 1) => api(`/api/movies/upcoming?page=${page}`),
  nowPlaying: (page = 1) => api(`/api/movies/now-playing?page=${page}`),
  discover: ({ genre, year, sortBy, page = 1 } = {}) => {
    const q = new URLSearchParams();
    if (genre) q.set('genre', genre);
    if (year) q.set('year', year);
    if (sortBy) q.set('sortBy', sortBy);
    q.set('page', String(page));
    return api(`/api/movies/discover?${q.toString()}`);
  },
  details: (id) => api(`/api/movies/${id}/details`),
  credits: (id) => api(`/api/movies/${id}/credits`),
  recommendations: (id, page = 1) => api(`/api/movies/${id}/recommendations?page=${page}`),
  similar: (id, page = 1) => api(`/api/movies/${id}/similar?page=${page}`),
  videos: (id) => api(`/api/movies/${id}/videos`),
  images: (id) => api(`/api/movies/${id}/images`),
};

const tv = {
  trending: (page = 1, timeWindow = 'week') => api(`/api/tv/trending?timeWindow=${timeWindow}&page=${page}`),
  popular: (page = 1) => api(`/api/tv/popular?page=${page}`),
  topRated: (page = 1) => api(`/api/tv/top-rated?page=${page}`),
  onTheAir: (page = 1) => api(`/api/tv/on-the-air?page=${page}`),
  airingToday: (page = 1) => api(`/api/tv/airing-today?page=${page}`),
  discover: ({ genre, year, sortBy, page = 1 } = {}) => {
    const q = new URLSearchParams();
    if (genre) q.set('genre', genre);
    if (year) q.set('year', year);
    if (sortBy) q.set('sortBy', sortBy);
    q.set('page', String(page));
    return api(`/api/tv/discover?${q.toString()}`);
  },
  details: (id) => api(`/api/tv/${id}/details`),
  credits: (id) => api(`/api/tv/${id}/credits`),
  recommendations: (id, page = 1) => api(`/api/tv/${id}/recommendations?page=${page}`),
  similar: (id, page = 1) => api(`/api/tv/${id}/similar?page=${page}`),
  seasons: (id) => api(`/api/tv/${id}/seasons`),
  episodes: (tvId, seasonNumber) => api(`/api/tv/${tvId}/seasons/${seasonNumber}/episodes`),
  episodeDetails: (tvId, seasonNumber, episodeNumber) =>
    api(`/api/tv/${tvId}/seasons/${seasonNumber}/episodes/${episodeNumber}`),
  videos: (id) => api(`/api/tv/${id}/videos`),
  images: (id) => api(`/api/tv/${id}/images`),
};

const search = {
  multi: ({ query, type = 'all', genre, year, page = 1 } = {}) => {
    const q = new URLSearchParams({ query, type, page: String(page) });
    if (genre) q.set('genre', genre);
    if (year) q.set('year', year);
    return api(`/api/search?${q.toString()}`);
  },
  suggestions: (query) => api(`/api/search/suggestions?query=${encodeURIComponent(query)}`),
  tmdbConfig: () => api('/api/tmdb/configuration'),
};

const watchmode = {
  availability: ({ tmdbId, mediaType = 'movie', country = 'IN', title } = {}) => {
    const q = new URLSearchParams({ mediaType, country });
    if (tmdbId) q.set('tmdbId', String(tmdbId));
    if (title) q.set('title', title);
    return api(`/api/watchmode/availability?${q.toString()}`);
  },
};

const playback = {
  authorize: ({ assetId, mediaType, tmdbId, seasonNumber, episodeNumber } = {}) => {
    const q = new URLSearchParams();
    if (assetId) q.set('assetId', assetId);
    if (mediaType) q.set('mediaType', mediaType);
    if (tmdbId) q.set('tmdbId', String(tmdbId));
    if (seasonNumber !== undefined && seasonNumber !== null) q.set('seasonNumber', String(seasonNumber));
    if (episodeNumber !== undefined && episodeNumber !== null) q.set('episodeNumber', String(episodeNumber));
    return api(`/api/playback/authorize?${q.toString()}`);
  },
};

const auth = {
  providers: () => api('/api/auth/providers'),
  me: () => api('/api/auth/me'),
  login: (data) => api('/api/auth/login', { method: 'POST', body: data }),
  register: (data) => api('/api/auth/register', { method: 'POST', body: data }),
  logout: () => api('/api/auth/logout', { method: 'POST' }),
  updateProfile: (data) => api('/api/auth/profile', { method: 'PUT', body: data }),
  changePassword: (data) => api('/api/auth/password', { method: 'PUT', body: data }),
};

const watchlist = {
  list: () => api('/api/watchlist'),
  add: (data) => api('/api/watchlist', { method: 'POST', body: data }),
  remove: (id) => api(`/api/watchlist/${id}`, { method: 'DELETE' }),
  removeByMedia: (mediaType, tmdbId) => api(`/api/watchlist/by-media/${mediaType}/${tmdbId}`, { method: 'DELETE' }),
};

const favorites = {
  list: () => api('/api/favorites'),
  add: (data) => api('/api/favorites', { method: 'POST', body: data }),
  remove: (id) => api(`/api/favorites/${id}`, { method: 'DELETE' }),
  removeByMedia: (mediaType, tmdbId) => api(`/api/favorites/by-media/${mediaType}/${tmdbId}`, { method: 'DELETE' }),
};

const history = {
  list: () => api('/api/history'),
  add: (data) => api('/api/history', { method: 'POST', body: data }),
  clear: () => api('/api/history', { method: 'DELETE' }),
};

const progress = {
  list: () => api('/api/progress/continue-watching'),
  item: ({ mediaType, tmdbId, seasonNumber, episodeNumber }) => {
    const q = new URLSearchParams({ mediaType, tmdbId: String(tmdbId) });
    if (seasonNumber !== undefined && seasonNumber !== null) q.set('seasonNumber', String(seasonNumber));
    if (episodeNumber !== undefined && episodeNumber !== null) q.set('episodeNumber', String(episodeNumber));
    return api(`/api/progress/item?${q.toString()}`);
  },
  update: (data) => api('/api/progress', { method: 'POST', body: data }),
  remove: (id) => api(`/api/progress/${id}`, { method: 'DELETE' }),
};

const preferences = {
  get: () => api('/api/preferences'),
  update: (data) => api('/api/preferences', { method: 'PUT', body: data }),
};

const recommendations = {
  list: () => api('/api/recommendations'),
};

const featured = {
  list: (all = false) => api(`/api/featured${all ? '?all=true' : ''}`),
  create: (data) => api('/api/featured', { method: 'POST', body: data }),
  remove: (id) => api(`/api/featured/${id}`, { method: 'DELETE' }),
};

const genres = {
  movies: () => api('/api/genres/movies'),
  tv: () => api('/api/genres/tv'),
};

const newsletter = {
  subscribe: (email) => api('/api/newsletter', { method: 'POST', body: { email } }),
};

const admin = {
  stats: () => api('/api/admin/stats'),
  users: () => api('/api/admin/users'),
  updateRole: (id, role) => api(`/api/admin/users/${id}/role`, { method: 'PUT', body: { role } }),
  content: () => api('/api/admin/content'),
  saveMovie: (data) => api('/api/admin/movies', { method: 'POST', body: data }),
  deleteMovie: (id) => api(`/api/admin/movies/${id}`, { method: 'DELETE' }),
  saveTvShow: (data) => api('/api/admin/tvshows', { method: 'POST', body: data }),
  deleteTvShow: (id) => api(`/api/admin/tvshows/${id}`, { method: 'DELETE' }),
  saveSeason: (tvShowId, data) => api(`/api/admin/tvshows/${tvShowId}/seasons`, { method: 'POST', body: data }),
  saveEpisode: (tvShowId, data) => api(`/api/admin/tvshows/${tvShowId}/episodes`, { method: 'POST', body: data }),
  deleteEpisode: (id) => api(`/api/admin/episodes/${id}`, { method: 'DELETE' }),
  assets: () => api('/api/admin/video-assets'),
  createUpload: (data) => api('/api/cloudflare/upload', { method: 'POST', body: data }),
  registerAsset: (data) => api('/api/cloudflare/assets', { method: 'POST', body: data }),
  syncAsset: (id) => api(`/api/cloudflare/assets/${id}/sync`, { method: 'POST' }),
  deleteAsset: (id) => api(`/api/cloudflare/video/${id}`, { method: 'DELETE' }),
};

window.SamCinema = {
  api,
  movies,
  tv,
  search,
  watchmode,
  playback,
  auth,
  watchlist,
  favorites,
  history,
  progress,
  preferences,
  recommendations,
  featured,
  genres,
  newsletter,
  admin,
};
