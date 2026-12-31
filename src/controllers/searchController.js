const tmdb = require('../services/tmdb');

function filterByGenreAndYear(items, genre, year) {
  let out = items;
  if (genre) {
    const gNum = Number(genre);
    if (!Number.isNaN(gNum)) {
      out = out.filter((i) => Array.isArray(i.genreIds) && i.genreIds.includes(gNum));
    }
  }
  if (year) {
    const yStr = String(year).trim();
    out = out.filter((i) => (i.releaseDate || '').startsWith(yStr));
  }
  return out;
}

async function multi(req, res) {
  const { query, type = 'all', genre, year, page = 1 } = req.query;

  if (type === 'movie') {
    const data = await tmdb.get('/search/movie', {
      query,
      page,
      primary_release_year: year || undefined,
    });
    const results = filterByGenreAndYear((data.results || []).map(tmdb.normalizeMovieSummary), genre, year);
    return res.json({ results, page: data.page || 1, total_pages: Math.min(data.total_pages || 1, 500), total_results: data.total_results || results.length });
  }

  if (type === 'tv') {
    const data = await tmdb.get('/search/tv', {
      query,
      page,
      first_air_date_year: year || undefined,
    });
    const results = filterByGenreAndYear((data.results || []).map(tmdb.normalizeTvSummary), genre, year);
    return res.json({ results, page: data.page || 1, total_pages: Math.min(data.total_pages || 1, 500), total_results: data.total_results || results.length });
  }

  if (type === 'person') {
    const data = await tmdb.get('/search/person', { query, page });
    const results = (data.results || []).map(tmdb.normalizePersonSummary);
    return res.json({ results, page: data.page || 1, total_pages: Math.min(data.total_pages || 1, 500), total_results: data.total_results || results.length });
  }

  const data = await tmdb.get('/search/multi', { query, page });
  const normalized = [];
  for (const r of data.results || []) {
    if (r.media_type === 'movie') normalized.push(tmdb.normalizeMovieSummary(r));
    else if (r.media_type === 'tv') normalized.push(tmdb.normalizeTvSummary(r));
    else if (r.media_type === 'person') normalized.push(tmdb.normalizePersonSummary(r));
  }
  const filtered = genre || year
    ? filterByGenreAndYear(normalized.filter((x) => x.mediaType !== 'person'), genre, year)
    : normalized;
  res.json({
    results: filtered,
    page: data.page || 1,
    total_pages: Math.min(data.total_pages || 1, 500),
    total_results: data.total_results || filtered.length,
  });
}

async function movies(req, res) {
  req.query.type = 'movie';
  return multi(req, res);
}

async function tv(req, res) {
  req.query.type = 'tv';
  return multi(req, res);
}

async function people(req, res) {
  req.query.type = 'person';
  return multi(req, res);
}

async function suggestions(req, res) {
  const { query } = req.query;
  const data = await tmdb.get('/search/multi', { query, page: 1 }, 120_000);
  const results = [];
  for (const r of data.results || []) {
    if (r.media_type === 'movie') results.push(tmdb.normalizeMovieSummary(r));
    else if (r.media_type === 'tv') results.push(tmdb.normalizeTvSummary(r));
    else if (r.media_type === 'person') results.push(tmdb.normalizePersonSummary(r));
    if (results.length >= 8) break;
  }
  res.json({ suggestions: results });
}

async function tmdbConfig(req, res) {
  const cfg = await tmdb.getImageConfig();
  res.json(cfg);
}

module.exports = { multi, movies, tv, people, suggestions, tmdbConfig };
