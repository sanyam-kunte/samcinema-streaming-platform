(async function () {
  const { movies, tv, featured, progress, genres, recommendations } = window.SamCinema;
  const {
    updateAuthUI,
    renderGrid,
    renderSkeletons,
    emptyStateHtml,
    itemBackdropUrl,
    titleOf,
    escapeHtml,
    cardFor,
  } = window.SamCinemaUI;

  const user = await updateAuthUI();
  const catalogSections = document.getElementById('home-catalog-sections');

  const heroImg = document.getElementById('hero-img');
  const heroTitle = document.getElementById('hero-title');
  const heroDesc = document.getElementById('hero-desc');
  const heroKicker = document.getElementById('hero-kicker');
  const heroActions = document.getElementById('hero-actions');

  if (!user) {
    if (catalogSections) catalogSections.hidden = true;
    if (heroKicker) heroKicker.textContent = 'Free Membership Required';
    if (heroTitle) heroTitle.textContent = 'Unlimited Movies, Series & Legal Streaming Discovery';
    if (heroDesc) {
      heroDesc.textContent =
        'Sign in or join SamCinema for free to unlock the complete catalog of movies, TV series, seasons, episodes, trailers, watchlists, and streaming providers.';
    }
    if (heroActions) {
      heroActions.innerHTML = `
        <a href="sign_in.html" class="hero-btn">Sign In</a>
        <a href="create new acount.html" class="hero-btn hero-btn-secondary">Join Free</a>
        <a href="/api/auth/google?next=main.html" class="google-btn" style="width:auto;padding:12px 20px;">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"/>
            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"/>
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"/>
          </svg>
          <span>Continue with Google</span>
        </a>
      `;
    }
    return;
  }

  if (catalogSections) catalogSections.hidden = false;

  const continueSection = document.getElementById('continue-watching-section');
  const continueRow = document.getElementById('continue-watching-row');
  const trendingMoviesRow = document.getElementById('trending-movies-row');
  const popularMoviesRow = document.getElementById('popular-movies-row');
  const popularTvRow = document.getElementById('popular-tv-row');
  const topRatedMoviesRow = document.getElementById('top-rated-movies-row');
  const nowPlayingRow = document.getElementById('now-playing-row');
  const upcomingRow = document.getElementById('upcoming-row');
  const genreChipsEl = document.getElementById('home-genre-chips');
  const genreRow = document.getElementById('genre-movies-row');
  const recommendedRow = document.getElementById('recommended-row');

  [
    trendingMoviesRow,
    popularMoviesRow,
    popularTvRow,
    topRatedMoviesRow,
    nowPlayingRow,
    upcomingRow,
    genreRow,
    recommendedRow,
  ].forEach((el) => renderSkeletons(el, 6));

  function applyHero(item, kickerText = 'Featured') {
    if (!item || !heroTitle || !heroDesc || !heroActions) return;
    const type = item.mediaType || (item.name && !item.title ? 'tv' : 'movie');
    const id = item.tmdbId || item.id;
    const backdrop = itemBackdropUrl(item, 'w1280');
    if (heroImg && backdrop && !backdrop.startsWith('data:')) {
      heroImg.src = backdrop;
      heroImg.alt = titleOf(item);
    }
    if (heroKicker) heroKicker.textContent = item.badge || kickerText;
    heroTitle.textContent = titleOf(item);
    heroDesc.textContent = item.overview || 'Explore full details, cast, trailers, and legal streaming availability on SamCinema.';
    heroActions.innerHTML = `
      <a href="detail.html?type=${escapeHtml(type)}&id=${escapeHtml(id)}" class="hero-btn">&#9658; Explore &amp; Watch</a>
      <a href="${type === 'tv' ? 'Series.html' : 'Movies.html'}" class="hero-btn hero-btn-secondary">Browse ${type === 'tv' ? 'Series' : 'Movies'}</a>
    `;
  }

  function renderSectionError(container, err, label) {
    if (!container) return;
    const isUnconfigured = err?.code === 'TMDB_NOT_CONFIGURED';
    container.innerHTML = emptyStateHtml(
      isUnconfigured ? 'TMDB API Key Required' : `Unable to load ${label}`,
      isUnconfigured
        ? 'Add a valid TMDB_ACCESS_TOKEN or TMDB_API_KEY to .env and restart the server to populate live catalog data.'
        : err?.message || 'Please check your connection and try again.'
    );
  }

  // Continue watching (signed-in users)
  if (user && continueSection && continueRow) {
    try {
      const cw = await progress.list();
      const items = cw.items || [];
      if (items.length > 0) {
        continueSection.hidden = false;
        continueRow.innerHTML = items
          .map((item) => {
            const detailUrl = item.mediaType === 'tv' && item.seasonNumber && item.episodeNumber
              ? `player.html?type=episode&id=${item.tmdbId}&season=${item.seasonNumber}&episode=${item.episodeNumber}`
              : `detail.html?type=${item.mediaType}&id=${item.tmdbId}`;
            return cardFor(
              { ...item, id: item.tmdbId },
              {
                mediaType: item.mediaType,
                showProgress: true,
                badge: item.seasonNumber ? `S${item.seasonNumber}E${item.episodeNumber}` : `${item.percent || 0}%`,
              }
            ).replace(`detail.html?type=${item.mediaType}&id=${item.tmdbId}`, detailUrl);
          })
          .join('');
      }
    } catch {
      continueSection.hidden = true;
    }
  }

  // Load featured hero + all TMDB rows concurrently
  const [featRes, trendRes, popMovRes, popTvRes, topMovRes, nowRes, upcRes, genreRes, recRes] =
    await Promise.allSettled([
      featured.list(),
      movies.trending(1, 'week'),
      movies.popular(1),
      tv.popular(1),
      movies.topRated(1),
      movies.nowPlaying(1),
      movies.upcoming(1),
      genres.movies(),
      recommendations.list(),
    ]);

  let heroSet = false;
  if (featRes.status === 'fulfilled' && featRes.value?.featured?.length > 0) {
    applyHero(featRes.value.featured[0], 'Featured Spotlight');
    heroSet = true;
  }

  if (trendRes.status === 'fulfilled') {
    const list = trendRes.value.results || [];
    if (!heroSet && list.length > 0) {
      applyHero(list[0], 'Trending This Week');
      heroSet = true;
    }
    renderGrid(trendingMoviesRow, list.slice(0, 12), { mediaType: 'movie', badge: 'Trending' });
  } else {
    renderSectionError(trendingMoviesRow, trendRes.reason, 'Trending Movies');
  }

  if (popMovRes.status === 'fulfilled') {
    renderGrid(popularMoviesRow, (popMovRes.value.results || []).slice(0, 12), { mediaType: 'movie' });
  } else {
    renderSectionError(popularMoviesRow, popMovRes.reason, 'Popular Movies');
  }

  if (popTvRes.status === 'fulfilled') {
    renderGrid(popularTvRow, (popTvRes.value.results || []).slice(0, 12), { mediaType: 'tv', badge: 'Series' });
  } else {
    renderSectionError(popularTvRow, popTvRes.reason, 'Popular TV Series');
  }

  if (topMovRes.status === 'fulfilled') {
    renderGrid(topRatedMoviesRow, (topMovRes.value.results || []).slice(0, 12), { mediaType: 'movie', badge: 'Top Rated' });
  } else {
    renderSectionError(topRatedMoviesRow, topMovRes.reason, 'Top Rated Movies');
  }

  if (nowRes.status === 'fulfilled') {
    renderGrid(nowPlayingRow, (nowRes.value.results || []).slice(0, 12), { mediaType: 'movie', badge: 'In Cinemas' });
  } else {
    renderSectionError(nowPlayingRow, nowRes.reason, 'Recently Released');
  }

  if (upcRes.status === 'fulfilled') {
    renderGrid(upcomingRow, (upcRes.value.results || []).slice(0, 12), { mediaType: 'movie', badge: 'Upcoming' });
  } else {
    renderSectionError(upcomingRow, upcRes.reason, 'Upcoming Titles');
  }

  if (recRes.status === 'fulfilled') {
    const recItems = recRes.value.results || [];
    if (recItems.length > 0) {
      renderGrid(recommendedRow, recItems.slice(0, 12));
    } else {
      recommendedRow.innerHTML = emptyStateHtml(
        'Personalized Picks',
        'Sign in and add movies or series to your Watchlist and Favorites to unlock personalized recommendations.'
      );
    }
  } else {
    renderSectionError(recommendedRow, recRes.reason, 'Recommendations');
  }

  async function loadGenreMovies(genreId) {
    renderSkeletons(genreRow, 6);
    try {
      const data = await movies.discover({ genre: genreId, page: 1 });
      renderGrid(genreRow, (data.results || []).slice(0, 12), { mediaType: 'movie' });
    } catch (err) {
      renderSectionError(genreRow, err, 'Genre Selection');
    }
  }

  if (genreRes.status === 'fulfilled' && genreChipsEl) {
    const list = (genreRes.value.genres || []).slice(0, 12);
    if (list.length > 0) {
      genreChipsEl.innerHTML = list
        .map(
          (g, idx) =>
            `<button type="button" class="chip-btn ${idx === 0 ? 'active' : ''}" data-genre-id="${g.id}">${escapeHtml(g.name)}</button>`
        )
        .join('');
      genreChipsEl.querySelectorAll('.chip-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          genreChipsEl.querySelectorAll('.chip-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          loadGenreMovies(btn.dataset.genreId);
        });
      });
      await loadGenreMovies(list[0].id);
    }
  } else if (genreRes.status === 'rejected') {
    renderSectionError(genreRow, genreRes.reason, 'Genres');
  }
})();
