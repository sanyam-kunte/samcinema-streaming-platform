(async function () {
  const mediaType = document.body.dataset.mediaType === 'tv' ? 'tv' : 'movie';
  const apiClient = mediaType === 'tv' ? window.SamCinema.tv : window.SamCinema.movies;
  const genreLoader = mediaType === 'tv' ? window.SamCinema.genres.tv : window.SamCinema.genres.movies;
  const { updateAuthUI, renderGrid, renderSkeletons, emptyStateHtml, renderAuthGate, escapeHtml } = window.SamCinemaUI;

  const user = await updateAuthUI();
  const authGateEl = document.getElementById('browse-auth-gate');
  const browseContentEl = document.getElementById('browse-content');
  if (!user) {
    if (browseContentEl) browseContentEl.hidden = true;
    renderAuthGate(authGateEl, {
      title: `Sign In or Join Free to Explore ${mediaType === 'tv' ? 'TV Series' : 'Movies'}`,
      message: 'Browse live catalogs, genre & year filters, ratings, trailers, and streaming availability after signing in or creating a free account.',
    });
    return;
  }
  if (browseContentEl) browseContentEl.hidden = false;

  const box = document.querySelector('.movie-box');
  const filterBar = document.querySelector('.filter-bar');
  const categoryTabs = document.getElementById('category-tabs');
  const yearSelect = document.getElementById('year-filter');
  const sortSelect = document.getElementById('sort-filter');
  const pageInfo = document.getElementById('page-info');
  const prevBtn = document.getElementById('prev-page');
  const nextBtn = document.getElementById('next-page');

  const state = {
    category: 'popular',
    genre: '',
    year: '',
    sortBy: 'popularity.desc',
    page: 1,
    totalPages: 1,
  };

  if (yearSelect) {
    const currentYear = new Date().getFullYear();
    const years = ['<option value="">All Years</option>'];
    for (let y = currentYear + 1; y >= 1970; y -= 1) {
      years.push(`<option value="${y}">${y}</option>`);
    }
    yearSelect.innerHTML = years.join('');
  }

  async function loadGenres() {
    if (!filterBar) return;
    try {
      const data = await genreLoader();
      const list = data.genres || [];
      filterBar.innerHTML =
        `<button type="button" class="active" data-genre="">All Genres</button>` +
        list.map((g) => `<button type="button" data-genre="${g.id}">${escapeHtml(g.name)}</button>`).join('');
      filterBar.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          filterBar.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          state.genre = btn.dataset.genre || '';
          state.page = 1;
          loadTitles();
        });
      });
    } catch {
      // Keep page functional even if TMDB isn't configured yet
    }
  }

  async function loadTitles() {
    renderSkeletons(box, 12);
    try {
      let data;
      if (state.genre || state.year || state.sortBy !== 'popularity.desc') {
        data = await apiClient.discover({
          genre: state.genre || undefined,
          year: state.year || undefined,
          sortBy: state.sortBy,
          page: state.page,
        });
      } else if (state.category === 'trending') {
        data = await apiClient.trending(state.page, 'week');
      } else if (state.category === 'top-rated') {
        data = await apiClient.topRated(state.page);
      } else if (state.category === 'now-playing') {
        data = await apiClient.nowPlaying(state.page);
      } else if (state.category === 'upcoming') {
        data = await apiClient.upcoming(state.page);
      } else if (state.category === 'on-the-air') {
        data = await apiClient.onTheAir(state.page);
      } else if (state.category === 'airing-today') {
        data = await apiClient.airingToday(state.page);
      } else {
        data = await apiClient.popular(state.page);
      }

      state.totalPages = data.total_pages || 1;
      renderGrid(box, data.results || [], {
        mediaType,
        emptyTitle: `No ${mediaType === 'tv' ? 'series' : 'movies'} matched`,
        emptyMessage: 'Try clearing genre or year filters.',
      });
      if (pageInfo) pageInfo.textContent = `Page ${state.page} of ${state.totalPages}`;
      if (prevBtn) prevBtn.disabled = state.page <= 1;
      if (nextBtn) nextBtn.disabled = state.page >= state.totalPages;
    } catch (err) {
      const msg =
        err.code === 'TMDB_NOT_CONFIGURED'
          ? 'Add TMDB_ACCESS_TOKEN or TMDB_API_KEY in .env and restart the server to browse live titles.'
          : err.message;
      box.innerHTML = emptyStateHtml('Catalog Unavailable', msg);
    }
  }

  categoryTabs?.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      categoryTabs.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.category = btn.dataset.category || 'popular';
      state.genre = '';
      state.year = '';
      state.sortBy = 'popularity.desc';
      if (yearSelect) yearSelect.value = '';
      if (sortSelect) sortSelect.value = 'popularity.desc';
      filterBar?.querySelectorAll('button').forEach((b, idx) => b.classList.toggle('active', idx === 0));
      state.page = 1;
      loadTitles();
    });
  });

  yearSelect?.addEventListener('change', () => {
    state.year = yearSelect.value;
    state.page = 1;
    loadTitles();
  });

  sortSelect?.addEventListener('change', () => {
    state.sortBy = sortSelect.value;
    state.page = 1;
    loadTitles();
  });

  prevBtn?.addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      loadTitles();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  nextBtn?.addEventListener('click', () => {
    if (state.page < state.totalPages) {
      state.page += 1;
      loadTitles();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  await Promise.all([loadGenres(), loadTitles()]);
})();
