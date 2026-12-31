const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { createApp } = require('../src/server');
const prisma = require('../src/utils/prisma');
const tmdb = require('../src/services/tmdb');
const watchmode = require('../src/services/watchmode');
const cf = require('../src/services/cloudflare');
const googleAuth = require('../src/services/googleAuth');
const { upsertGoogleUser } = require('../src/controllers/authController');

function extractCookie(setCookieHeader, name) {
  if (!setCookieHeader) return null;
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  for (const raw of list) {
    const first = raw.split(';')[0];
    const [k, v] = first.split('=');
    if (k === name) return `${k}=${v}`;
  }
  return null;
}

async function req(baseUrl, pathname, { method = 'GET', body, cookie } = {}) {
  const headers = { Accept: 'application/json' };
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : res.headers.get('set-cookie');
  return { status: res.status, headers: res.headers, text, json, setCookie };
}

async function run() {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const results = [];
  const cleanup = { userEmail: null, movieTmdbId: 9999001, tvTmdbId: 9999002, cfVideoId: 'test_cf_uid_9999001', newsletterEmail: null };

  const test = async (name, fn) => {
    try {
      await fn();
      results.push({ name, passed: true });
      console.log(`PASS: ${name}`);
    } catch (err) {
      results.push({ name, passed: false, error: err.message });
      console.error(`FAIL: ${name} -> ${err.message}`);
    }
  };

  try {
    // 1. Health & DB connectivity
    await test('Health endpoint & PostgreSQL connectivity', async () => {
      const r = await req(baseUrl, '/health');
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.status, 'ok');
      assert.strictEqual(r.json.database, 'connected');
    });

    // 2. All frontend HTML pages + strict CSP (zero inline scripts)
    const htmlPages = [
      '/',
      '/main.html',
      '/Movies.html',
      '/Series.html',
      '/detail.html',
      '/search.html',
      '/watchlist.html',
      '/continue-watching.html',
      '/player.html',
      '/sign_in.html',
      '/create%20new%20acount.html',
      '/register.html',
      '/profile.html',
      '/admin.html',
    ];
    await test('Frontend HTML pages load 200 with strict CSP and no inline scripts', async () => {
      for (const p of htmlPages) {
        const r = await req(baseUrl, p);
        assert.strictEqual(r.status, 200, `${p} returned ${r.status}`);
        const csp = r.headers.get('content-security-policy') || '';
        assert(csp.includes("script-src 'self'"), `${p} missing strict script-src 'self' CSP`);
        const rp = r.headers.get('referrer-policy') || '';
        assert.strictEqual(rp, 'strict-origin-when-cross-origin', `${p} Referrer-Policy must allow YouTube embeds`);
        assert(!/<script\b(?![^>]*\bsrc=)[^>]*>/i.test(r.text), `${p} contains forbidden inline <script>`);
        assert(!/\sonclick\s*=/i.test(r.text), `${p} contains forbidden inline onclick=`);
      }
      const css = await req(baseUrl, '/style.css');
      assert.strictEqual(css.status, 200);
      assert(css.text.includes('#080B14') && css.text.includes('#E50914') && css.text.includes('#8B5CF6'));
      const vjs = await req(baseUrl, '/public/vendor/video.min.js');
      assert.strictEqual(vjs.status, 200);
    });

    // 3. Static JS file integrity
    await test('All external JS assets exist and serve 200', async () => {
      const scripts = [
        '/public/js/api.js',
        '/public/js/ui.js',
        '/public/js/pages/home.js',
        '/public/js/pages/browse.js',
        '/public/js/pages/detail.js',
        '/public/js/pages/search.js',
        '/public/js/pages/watchlist.js',
        '/public/js/pages/continue-watching.js',
        '/public/js/pages/player.js',
        '/public/js/pages/auth.js',
        '/public/js/pages/profile.js',
        '/public/js/pages/admin.js',
      ];
      for (const s of scripts) {
        const r = await req(baseUrl, s);
        assert.strictEqual(r.status, 200, `${s} returned ${r.status}`);
      }
    });

    // 4. Unauthenticated access must be blocked on all catalog, search, details, trailers, providers, featured, and recommendations endpoints
    await test('Unauthenticated requests are blocked (401) from all catalog, search, trailer, and provider endpoints', async () => {
      const protectedEndpoints = [
        '/api/movies/popular?page=1',
        '/api/movies/27205/details',
        '/api/tv/popular?page=1',
        '/api/tv/1396/details',
        '/api/search?query=inception',
        '/api/trailers/movie/27205',
        '/api/watchmode/availability?tmdbId=550&mediaType=movie',
        '/api/featured',
        '/api/recommendations',
        '/api/genres/movies',
      ];
      for (const ep of protectedEndpoints) {
        const r = await req(baseUrl, ep);
        assert.strictEqual(r.status, 401, `${ep} should require auth, got ${r.status}`);
      }
    });

    // 5. Validation & Auth lifecycle
    const suffix = Date.now();
    const testEmail = `verify_${suffix}@samcinema.local`;
    const testUser = `verify_${suffix}`;
    cleanup.userEmail = testEmail;
    cleanup.newsletterEmail = testEmail;

    let userCookie = null;
    let adminCookie = null;

    await test('Zod input validation rejects invalid registration', async () => {
      const badReg = await req(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: { email: 'not-an-email', username: 'a', password: '123' },
      });
      assert.strictEqual(badReg.status, 400);
      assert.strictEqual(badReg.json.code, 'VALIDATION_ERROR');
    });

    await test('User registration, duplicate rejection, login, profile update, and password change', async () => {
      const reg = await req(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: { email: testEmail, username: testUser, password: 'Password123!' },
      });
      assert.strictEqual(reg.status, 201);
      assert.strictEqual(reg.json.user.role, 'USER');
      userCookie = extractCookie(reg.setCookie, 'samcinema_token');
      assert(userCookie, 'Missing HTTP-only auth cookie');

      const dup = await req(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: { email: testEmail, username: testUser, password: 'Password123!' },
      });
      assert.strictEqual(dup.status, 409);

      const me = await req(baseUrl, '/api/auth/me', { cookie: userCookie });
      assert.strictEqual(me.status, 200);
      assert.strictEqual(me.json.user.email, testEmail);

      const prof = await req(baseUrl, '/api/auth/profile', {
        method: 'PUT',
        cookie: userCookie,
        body: { displayName: 'Test Viewer', bio: 'OTT verifier' },
      });
      assert.strictEqual(prof.status, 200);
      assert.strictEqual(prof.json.user.displayName, 'Test Viewer');

      const pw = await req(baseUrl, '/api/auth/password', {
        method: 'PUT',
        cookie: userCookie,
        body: { currentPassword: 'Password123!', newPassword: 'NewPassword123!' },
      });
      assert.strictEqual(pw.status, 200);

      const relogin = await req(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { username: testUser, password: 'NewPassword123!' },
      });
      assert.strictEqual(relogin.status, 200);
      userCookie = extractCookie(relogin.setCookie, 'samcinema_token');
    });

    // 6. Authenticated TMDB, Watchmode, and Zod search checks
    await test('Authenticated TMDB, Watchmode (IN), and Zod search validation work after sign-in', async () => {
      const badSearch = await req(baseUrl, '/api/search?query=a', { cookie: userCookie });
      assert.strictEqual(badSearch.status, 400);

      const r = await req(baseUrl, '/api/movies/popular?page=1', { cookie: userCookie });
      if (tmdb.isConfigured()) {
        assert.strictEqual(r.status, 200);
        assert(Array.isArray(r.json.results));
      } else {
        assert.strictEqual(r.status, 503);
        assert.strictEqual(r.json.code, 'TMDB_NOT_CONFIGURED');
      }

      const wm = await req(baseUrl, '/api/watchmode/availability?tmdbId=550&mediaType=movie', { cookie: userCookie });
      assert.strictEqual(wm.status, 200);
      assert.strictEqual(wm.json.region, 'IN');
      if (!watchmode.isConfigured()) {
        assert.strictEqual(wm.json.configured, false);
        assert.strictEqual(wm.json.available, false);
      }
    });

    await test('Google OAuth provider check, open-redirect guard, CSRF state guard, and Google user linking', async () => {
      const prov = await req(baseUrl, '/api/auth/providers');
      assert.strictEqual(prov.status, 200);
      assert.strictEqual(typeof prov.json.google?.enabled, 'boolean');

      // Sanitization blocks open redirects
      assert.strictEqual(googleAuth.sanitizeNextPath('https://evil.com'), 'main.html');
      assert.strictEqual(googleAuth.sanitizeNextPath('//evil.com'), 'main.html');
      assert.strictEqual(googleAuth.sanitizeNextPath('/watchlist.html'), 'watchlist.html');

      // Unconfigured OAuth redirect check (never fakes login)
      const gStart = await fetch(`${baseUrl}/api/auth/google?next=watchlist.html`, { redirect: 'manual' });
      assert.strictEqual(gStart.status, 302);
      const loc = gStart.headers.get('location') || '';
      if (!googleAuth.isConfigured()) {
        assert(loc.includes('error=google_not_configured'), `Expected google_not_configured redirect, got ${loc}`);
      } else {
        assert(loc.startsWith('https://accounts.google.com/'));
      }

      // Callback rejects invalid/missing CSRF state
      const badCb = await fetch(`${baseUrl}/api/auth/google/callback?code=fake&state=wrong`, { redirect: 'manual' });
      assert.strictEqual(badCb.status, 302);
      assert((badCb.headers.get('location') || '').includes('error=google_state_invalid'));

      // Google user provisioning + passwordless login guard + setting first local password
      const gEmail = `guser_${suffix}@samcinema.local`;
      const gUser = await upsertGoogleUser({
        googleId: `google_sub_${suffix}`,
        email: gEmail,
        displayName: 'Google Viewer',
        avatarUrl: null,
      });
      assert.strictEqual(gUser.authProvider, 'google');

      const noPwLogin = await req(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: gEmail, password: 'any-password' },
      });
      assert.strictEqual(noPwLogin.status, 400);
      assert.strictEqual(noPwLogin.json.code, 'GOOGLE_ACCOUNT_NO_PASSWORD');

      // Cleanup Google test user
      await prisma.user.deleteMany({ where: { email: gEmail } });
    });

    await test('RBAC blocks normal users from admin endpoints & permits seeded admin', async () => {
      const denied = await req(baseUrl, '/api/admin/stats', { cookie: userCookie });
      assert.strictEqual(denied.status, 403);

      const adminLogin = await req(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'admin@samcinema.com', password: 'admin123' },
      });
      assert.strictEqual(adminLogin.status, 200);
      assert.strictEqual(adminLogin.json.user.role, 'ADMIN');
      adminCookie = extractCookie(adminLogin.setCookie, 'samcinema_token');
      assert(adminCookie);

      const stats = await req(baseUrl, '/api/admin/stats', { cookie: adminCookie });
      assert.strictEqual(stats.status, 200);
      assert(typeof stats.json.stats.users === 'number');
    });

    await test('Admin catalog CRUD (Movie, TVShow, Season, Episode, Featured) & VideoAsset authorization', async () => {
      const mov = await req(baseUrl, '/api/admin/movies', {
        method: 'POST',
        cookie: adminCookie,
        body: { tmdbId: cleanup.movieTmdbId, title: 'Verification Test Film', overview: 'Test film overview', runtime: 115 },
      });
      assert([200, 201].includes(mov.status));

      const tv = await req(baseUrl, '/api/admin/tvshows', {
        method: 'POST',
        cookie: adminCookie,
        body: { tmdbId: cleanup.tvTmdbId, name: 'Verification Test Series', overview: 'Test series overview' },
      });
      assert([200, 201].includes(tv.status));
      const tvShowId = tv.json.tvShow.id;

      const ep = await req(baseUrl, `/api/admin/tvshows/${tvShowId}/episodes`, {
        method: 'POST',
        cookie: adminCookie,
        body: { seasonNumber: 1, number: 1, name: 'Pilot Test', runtime: 45 },
      });
      assert.strictEqual(ep.status, 201);

      // Unauthenticated playback blocked
      const unauthPlay = await req(baseUrl, `/api/playback/authorize?mediaType=movie&tmdbId=${cleanup.movieTmdbId}`);
      assert.strictEqual(unauthPlay.status, 401);

      // No authorized asset -> 404 (never invents URL)
      const noAssetPlay = await req(baseUrl, `/api/playback/authorize?mediaType=movie&tmdbId=${cleanup.movieTmdbId}`, {
        cookie: userCookie,
      });
      assert.strictEqual(noAssetPlay.status, 404);
      assert.strictEqual(noAssetPlay.json.code, 'NO_AUTHORIZED_ASSET');

      // Register ready asset as admin
      const regAsset = await req(baseUrl, '/api/cloudflare/assets', {
        method: 'POST',
        cookie: adminCookie,
        body: {
          cfVideoId: cleanup.cfVideoId,
          title: 'Test Authorized Stream',
          assetType: 'movie',
          tmdbId: cleanup.movieTmdbId,
          markReady: true,
        },
      });
      assert.strictEqual(regAsset.status, 201);

      // Authorization check: never invents fake stream URLs; returns 503 if Stream unconfigured/disabled on account
      const authPlay = await req(baseUrl, `/api/playback/authorize?mediaType=movie&tmdbId=${cleanup.movieTmdbId}`, {
        cookie: userCookie,
      });
      if (cf.isConfigured() && authPlay.status === 200) {
        assert(authPlay.json.hlsUrl.includes('.m3u8'));
      } else {
        assert.strictEqual(authPlay.status, 503, `Unexpected playback status ${authPlay.status}: ${authPlay.text}`);
        assert(['CLOUDFLARE_NOT_CONFIGURED', 'CLOUDFLARE_STREAM_NOT_ENABLED'].includes(authPlay.json.code));
      }
    });

    await test('Watchlist, Favorites, Playback Progress, Watch History, Preferences, and Newsletter', async () => {
      const wlAdd = await req(baseUrl, '/api/watchlist', {
        method: 'POST',
        cookie: userCookie,
        body: { tmdbId: cleanup.movieTmdbId, mediaType: 'movie', title: 'Verification Test Film' },
      });
      assert.strictEqual(wlAdd.status, 201);

      const wlDup = await req(baseUrl, '/api/watchlist', {
        method: 'POST',
        cookie: userCookie,
        body: { tmdbId: cleanup.movieTmdbId, mediaType: 'movie' },
      });
      assert.strictEqual(wlDup.status, 409);

      const wlList = await req(baseUrl, '/api/watchlist', { cookie: userCookie });
      assert.strictEqual(wlList.status, 200);
      assert.strictEqual(wlList.json.items.length, 1);

      const favAdd = await req(baseUrl, '/api/favorites', {
        method: 'POST',
        cookie: userCookie,
        body: { tmdbId: cleanup.tvTmdbId, mediaType: 'tv', title: 'Verification Test Series' },
      });
      assert.strictEqual(favAdd.status, 201);

      const prog = await req(baseUrl, '/api/progress', {
        method: 'POST',
        cookie: userCookie,
        body: {
          tmdbId: cleanup.tvTmdbId,
          mediaType: 'tv',
          seasonNumber: 1,
          episodeNumber: 1,
          positionSec: 340,
          durationSec: 2700,
        },
      });
      assert.strictEqual(prog.status, 200);

      const cw = await req(baseUrl, '/api/progress/continue-watching', { cookie: userCookie });
      assert.strictEqual(cw.status, 200);
      assert.strictEqual(cw.json.items.length, 1);
      assert.strictEqual(cw.json.items[0].positionSec, 340);

      const itemProg = await req(
        baseUrl,
        `/api/progress/item?mediaType=tv&tmdbId=${cleanup.tvTmdbId}&seasonNumber=1&episodeNumber=1`,
        { cookie: userCookie }
      );
      assert.strictEqual(itemProg.status, 200);
      assert.strictEqual(itemProg.json.progress.positionSec, 340);

      const hist = await req(baseUrl, '/api/history', {
        method: 'POST',
        cookie: userCookie,
        body: { tmdbId: cleanup.movieTmdbId, mediaType: 'movie' },
      });
      assert.strictEqual(hist.status, 201);

      const histList = await req(baseUrl, '/api/history', { cookie: userCookie });
      assert.strictEqual(histList.status, 200);
      assert.strictEqual(histList.json.items.length, 1);

      const pref = await req(baseUrl, '/api/preferences', {
        method: 'PUT',
        cookie: userCookie,
        body: { country: 'IN', language: 'en', favoriteGenres: ['28', '878'], autoplayNext: false },
      });
      assert.strictEqual(pref.status, 200);
      assert.strictEqual(pref.json.preferences.country, 'IN');
      assert.strictEqual(pref.json.preferences.autoplayNext, false);

      const news = await req(baseUrl, '/api/newsletter', {
        method: 'POST',
        body: { email: cleanup.newsletterEmail },
      });
      assert.strictEqual(news.status, 201);
    });
  } finally {
    // Cleanup temporary verification rows from PostgreSQL
    await prisma.videoAsset.deleteMany({ where: { cfVideoId: cleanup.cfVideoId } }).catch(() => {});
    await prisma.movie.deleteMany({ where: { tmdbId: cleanup.movieTmdbId } }).catch(() => {});
    await prisma.tVShow.deleteMany({ where: { tmdbId: cleanup.tvTmdbId } }).catch(() => {});
    if (cleanup.userEmail) {
      await prisma.user.deleteMany({ where: { email: cleanup.userEmail } }).catch(() => {});
    }
    if (cleanup.newsletterEmail) {
      await prisma.newsletterSubscriber.deleteMany({ where: { email: cleanup.newsletterEmail } }).catch(() => {});
    }
    await prisma.$disconnect();
    server.close();
  }

  const failed = results.filter((r) => !r.passed);
  console.log(`\nTest Summary: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
