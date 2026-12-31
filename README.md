# SamCinema — Complete OTT Streaming Platform

SamCinema is a full-stack OTT streaming and discovery platform built on the original **HTML + CSS + Vanilla JavaScript** frontend and powered by a **Node.js + Express + Prisma + PostgreSQL** backend with **TMDB**, **Watchmode**, **Cloudflare Stream**, and **Video.js HLS** integration.

## Features

- **Preserved Frontend Identity & Upgraded Dark OTT Design**: Built with the `#080B14` / `#111827` / `#172033` / `#E50914` / `#8B5CF6` design system, responsive grids/carousels, loading skeletons, empty states, and strict Content Security Policy (zero inline scripts).
- **13 Complete Frontend Pages**:
  1. Home (`main.html`, also served at `/`)
  2. Movies (`Movies.html`)
  3. TV Shows (`Series.html`)
  4. Movie Details (`detail.html?type=movie&id=<tmdbId>`)
  5. Series Details (`detail.html?type=tv&id=<tmdbId>`)
  6. Search (`search.html` with live autocomplete suggestions, tabs, genre & year filters, pagination)
  7. Watchlist & Favorites (`watchlist.html`)
  8. Continue Watching & History (`continue-watching.html`)
  9. Video Player (`player.html` using local Video.js 7 + HLS, playback speed, subtitles, audio/quality tracks, resume watching, previous/next episode, autoplay next)
  10. Login (`sign_in.html`)
  11. Registration (`create new acount.html` and `/register.html`)
  12. User Profile & Preferences (`profile.html`)
  13. Admin Dashboard (`admin.html`)
- **Backend REST Architecture**:
  - `src/controllers/*`, `src/services/*`, `src/routes/*`, `src/middleware/*`, `src/utils/*`
  - Zod input validation (`src/utils/validate.js`)
  - In-memory TTL caching with request coalescing (`src/utils/cache.js`)
  - Structured request logging (`src/utils/logger.js`)
  - Centralized error handling (`src/middleware/errorHandler.js`)
  - Helmet security headers, rate limiting, bcrypt password hashing, and JWT in HTTP-only cookies.
- **Legal Streaming & Authorized Playback Separation**:
  - **TMDB**: Real-time movies, TV series, seasons, episodes, cast/crew, trailers, recommendations, similar titles, and multi-search.
  - **Watchmode**: Regional legal streaming availability (defaulting to India `IN`) grouped into Subscription, Free, Rent, and Buy with provider logos and official external links (`Watch on Provider`).
  - **Cloudflare Stream**: Internal playback (`Play Authorized Stream`) is enabled **only** for titles/episodes linked to a ready `VideoAsset` in PostgreSQL and authorized per-request with signed playback URLs. No fake streaming links are ever generated.

---

## Updated Project Structure

```text
├── prisma/
│   ├── migrations/              # PostgreSQL Prisma migrations
│   ├── schema.prisma            # User, UserPreference, Movie, TVShow, Season, Episode, VideoAsset, WatchlistItem, Favorite, WatchHistory, PlaybackProgress, Featured, NewsletterSubscriber
│   └── seed.js                  # Idempotent admin seed script
├── public/
│   ├── js/
│   │   ├── api.js               # Same-origin API client SDK (window.SamCinema)
│   │   ├── ui.js                # Shared navbar, live search suggestions, card renderer, skeletons, toasts
│   │   └── pages/               # CSP-compliant page controllers (home, browse, detail, search, watchlist, continue-watching, player, auth, profile, admin)
│   └── vendor/                  # Local Video.js 7 assets (video.min.js, video-js.css)
├── src/
│   ├── config/env.js            # Environment config & credential normalization
│   ├── controllers/             # authController, moviesController, tvController, searchController, userController, watchmodeController, playbackController, adminController
│   ├── middleware/              # auth.js, errorHandler.js
│   ├── routes/                  # Express route modules with Zod validation
│   ├── services/                # tmdb.js, watchmode.js, cloudflare.js, catalog.js
│   ├── utils/                   # cache.js, errors.js, jwt.js, logger.js, prisma.js, validate.js
│   └── server.js                # Express app factory & startup
├── tests/
│   └── verify.js                # End-to-end integration & security verification suite
├── web images/                  # Local fallback/hero imagery
├── main.html, Movies.html, Series.html, detail.html, search.html,
│   watchlist.html, continue-watching.html, player.html,
│   sign_in.html, create new acount.html, profile.html, admin.html
├── style.css
├── .env.example
├── .env
└── package.json
```

---

## Setup & Localhost Startup

### 1. Prerequisites
- **Node.js** v18+ (tested on v24.20.0)
- **PostgreSQL** 14+ (running locally on port `5432`)

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Variables (`.env`)
Copy `.env.example` to `.env` (already created at project root) and configure your credentials:

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | Yes (default `5000`) | HTTP server port |
| `NODE_ENV` | Yes (`development`/`production`) | Controls secure cookies & error verbosity |
| `FRONTEND_URL` | Yes (`http://localhost:5000`) | CORS allowed origin |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | Long random secret for signing JWT cookies |
| `JWT_EXPIRES_IN` | Optional (`7d`) | JWT lifetime |
| `JWT_COOKIE_NAME` | Optional (`samcinema_token`) | Auth cookie name |
| `COOKIE_SECRET` | Yes | Long random secret for cookie parser |
| `TMDB_ACCESS_TOKEN` | Required for live catalog | TMDB API v4 Read Access Token (from https://www.themoviedb.org/settings/api) |
| `TMDB_API_KEY` | Optional alternative | TMDB v3 API key if not using Bearer token |
| `TMDB_BASE_URL` | Optional | Defaults to `https://api.themoviedb.org/3` |
| `TMDB_IMAGE_BASE_URL` | Optional | Defaults to `https://image.tmdb.org/t/p` |
| `WATCHMODE_API_KEY` | Required for streaming providers | Watchmode API v1 key (from https://api.watchmode.com/) |
| `WATCHMODE_REGION` | Optional (`IN`) | Default region code (India `IN`) |
| `CLOUDFLARE_ACCOUNT_ID` | Required for internal video upload/stream | Cloudflare account ID |
| `CLOUDFLARE_API_TOKEN` | Required for internal video upload/stream | Cloudflare API token with Stream:Edit permissions |
| `CLOUDFLARE_CUSTOMER_CODE` | Recommended for HLS | Your Cloudflare Stream customer subdomain code (`customer-<code>.cloudflarestream.com`) |
| `CLOUDFLARE_SIGNING_KEY_ID` & `CLOUDFLARE_SIGNING_KEY_PEM` | Optional | Sign Cloudflare Stream playback JWTs locally without calling `/token` per play |
| `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` | Optional (required for Google Sign-In) | OAuth 2.0 Web Client credentials from Google Cloud Console |
| `GOOGLE_CALLBACK_URL` | Optional | Defaults to `http://localhost:5000/api/auth/google/callback` |

### 4. Database Setup & Admin Seeding
Ensure PostgreSQL is running and `DATABASE_URL` points to an accessible database, then run:
```bash
npm run migrate:deploy
npm run generate
npm run seed
```
Default seeded administrator account (change password after first login in `profile.html`):
- **Email:** `admin@samcinema.com`
- **Username:** `admin`
- **Password:** `admin123`

### 5. Run the Platform Locally
```bash
npm run dev
```
Open `http://localhost:5000` (or `http://localhost:5000/main.html`) in your browser. Both frontend and backend are served from the same origin (`localhost:5000`).

### 6. Run Verification Tests
```bash
npm test
```

---

## API Configuration & Video Upload Guide

### Obtaining External API Keys
1. **TMDB**: Create an account at https://www.themoviedb.org/, open **Settings -> API**, generate an API Read Access Token, and set `TMDB_ACCESS_TOKEN` in `.env`.
2. **Watchmode**: Sign up at https://api.watchmode.com/, copy your API key, and set `WATCHMODE_API_KEY` in `.env`.
3. **Cloudflare Stream**: Enable Cloudflare Stream in your Cloudflare dashboard, create an API Token with `Stream:Edit`, note your Account ID and Customer Subdomain Code (`customer-<CODE>.cloudflarestream.com`), and set `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and `CLOUDFLARE_CUSTOMER_CODE` in `.env`.
4. **Google OAuth 2.0 (Sign in with Google)**:
   - Open [Google Cloud Console](https://console.cloud.google.com/apis/credentials) and create **OAuth 2.0 Client ID** (Application type: **Web application**).
   - Add **Authorized JavaScript origins**: `http://localhost:5000`
   - Add **Authorized redirect URIs**: `http://localhost:5000/api/auth/google/callback`
   - Copy the Client ID and Client Secret into `.env` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then restart `npm run dev`.

### Uploading & Connecting Authorized Videos
1. Sign in as `ADMIN` and open `http://localhost:5000/admin.html`.
2. Under **Upload & Connect Authorized Video**, either:
   - Choose a video file, enter the TMDB Movie ID (or TV TMDB ID + Season + Episode), and click **Upload to Cloudflare & Register** (uses Cloudflare Stream Direct Creator Upload so API tokens stay on the server).
   - Or paste an existing Cloudflare Stream UID, connect it to a TMDB Movie or TV Episode, and click **Sync** once Cloudflare finishes encoding.
3. Once `status` is `ready` (`playbackReady: true`), the **Play Authorized Stream** / **Play Episode** button automatically appears on `detail.html` for that title or episode.

---

## Production Deployment Guide

1. Provision a managed PostgreSQL database and set `DATABASE_URL`.
2. Set `NODE_ENV=production`, `FRONTEND_URL=https://your-domain.com`, and strong unique `JWT_SECRET` and `COOKIE_SECRET` values.
3. Configure `TMDB_ACCESS_TOKEN`, `WATCHMODE_API_KEY`, and Cloudflare Stream variables in your hosting environment.
4. Run database migrations on deploy:
   ```bash
   npx prisma migrate deploy
   npm run seed
   ```
5. Start the Express server behind HTTPS (reverse proxy / cloud load balancer so `trust proxy` and `secure: true` HTTP-only cookies work properly):
   ```bash
   npm start
   ```
