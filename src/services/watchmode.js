const axios = require('axios');
const config = require('../config/env');
const cache = require('../utils/cache');
const { AppError } = require('../utils/errors');

const http = axios.create({
  baseURL: config.watchmode.baseUrl,
  timeout: 12000,
});

function isConfigured() {
  return Boolean(config.watchmode.apiKey);
}

async function getSourceCatalog() {
  if (!isConfigured()) return new Map();
  return cache.remember('watchmode:sources:catalog', 86_400_000, async () => {
    try {
      const { data } = await http.get('/sources/', {
        params: { apiKey: config.watchmode.apiKey },
      });
      const map = new Map();
      for (const s of data || []) {
        map.set(s.id, {
          id: s.id,
          name: s.name,
          type: s.type,
          logoUrl: s.logo_100px || null,
          iosAppstoreUrl: s.ios_appstore_url || null,
          androidPlaystoreUrl: s.android_playstore_url || null,
        });
      }
      return map;
    } catch {
      return new Map();
    }
  });
}

function groupAndFormatSources(rawSources, catalog, region) {
  const byProviderType = new Map();

  for (const s of rawSources || []) {
    if (region && s.region && s.region.toUpperCase() !== region) continue;
    const type = s.type || 'sub';
    const key = `${s.source_id}:${type}`;
    const meta = catalog.get(s.source_id);
    const existing = byProviderType.get(key);

    if (!existing) {
      byProviderType.set(key, {
        sourceId: s.source_id,
        name: s.name || meta?.name || 'Streaming Provider',
        type, // sub | rent | buy | free | tve | ads
        region: s.region || region,
        formats: s.format ? [s.format] : [],
        format: s.format || null,
        price: s.price ?? null,
        seasons: s.seasons ?? null,
        episodes: s.episodes ?? null,
        webUrl: s.web_url || null,
        iosUrl: s.ios_url || null,
        androidUrl: s.android_url || null,
        logoUrl: meta?.logoUrl || null,
      });
    } else {
      if (s.format && !existing.formats.includes(s.format)) {
        existing.formats.push(s.format);
        existing.format = existing.formats.join('/');
      }
      if (s.price != null && (existing.price == null || s.price < existing.price)) {
        existing.price = s.price;
      }
      if (!existing.webUrl && s.web_url) existing.webUrl = s.web_url;
    }
  }

  const normalized = Array.from(byProviderType.values());

  return {
    subscription: normalized.filter((x) => x.type === 'sub' || x.type === 'tve'),
    rent: normalized.filter((x) => x.type === 'rent'),
    buy: normalized.filter((x) => x.type === 'buy'),
    free: normalized.filter((x) => x.type === 'free' || x.type === 'ads'),
    sources: normalized,
  };
}

async function resolveWatchmodeIdByTitle(title, mediaType) {
  const { data } = await http.get('/search/', {
    params: {
      apiKey: config.watchmode.apiKey,
      search_field: 'name',
      search_value: title,
      types: mediaType === 'tv' ? 'tv' : 'movie',
    },
  });
  const first = data?.title_results?.[0];
  return first?.id || null;
}

async function getAvailability({ tmdbId, mediaType = 'movie', country, title } = {}) {
  const region = (country || config.watchmode.defaultRegion || 'IN').toUpperCase();
  if (!isConfigured()) {
    return {
      configured: false,
      available: false,
      region,
      subscription: [],
      rent: [],
      buy: [],
      free: [],
      sources: [],
      message: 'Streaming provider lookup is not configured (WATCHMODE_API_KEY missing).',
    };
  }

  const cacheKey = `watchmode:avail:${mediaType}:${tmdbId || title}:${region}`;
  return cache.remember(cacheKey, 21_600_000, async () => {
    try {
      const catalog = await getSourceCatalog();
      const lookupId = tmdbId
        ? `${mediaType === 'tv' ? 'tv' : 'movie'}-${Number(tmdbId)}`
        : await resolveWatchmodeIdByTitle(title, mediaType);

      if (!lookupId) {
        return {
          configured: true,
          available: false,
          region,
          subscription: [],
          rent: [],
          buy: [],
          free: [],
          sources: [],
        };
      }

      const { data } = await http.get(`/title/${lookupId}/sources/`, {
        params: {
          apiKey: config.watchmode.apiKey,
          regions: region,
        },
      });

      const grouped = groupAndFormatSources(Array.isArray(data) ? data : [], catalog, region);
      return {
        configured: true,
        available: grouped.sources.length > 0,
        region,
        ...grouped,
      };
    } catch (err) {
      if (err.response?.status === 404) {
        return {
          configured: true,
          available: false,
          region,
          subscription: [],
          rent: [],
          buy: [],
          free: [],
          sources: [],
        };
      }
      if (err.response?.status === 429) {
        throw new AppError('Watchmode API rate limit reached. Try again later.', 429, 'WATCHMODE_RATE_LIMIT');
      }
      if (err.response) {
        throw new AppError(`Watchmode error (${err.response.status})`, 502, 'WATCHMODE_UPSTREAM_ERROR');
      }
      throw new AppError('Watchmode unavailable, please try again.', 502, 'WATCHMODE_UNAVAILABLE');
    }
  });
}

module.exports = { isConfigured, getAvailability, getSourceCatalog };
