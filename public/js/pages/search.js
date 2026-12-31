(async function () {
  const { search, genres } = window.SamCinema;
  const { updateAuthUI, renderGrid, renderSkeletons, emptyStateHtml, renderAuthGate, escapeHtml, itemPosterUrl } = window.SamCinemaUI;

  const user = await updateAuthUI();
  const searchGateEl = document.getElementById('search-auth-gate');
  const searchContentEl = document.getElementById('search-content');
  if (!user) {
    if (searchContentEl) searchContentEl.hidden = true;
    renderAuthGate(searchGateEl, {
      title: 'Sign In or Join Free to Search SamCinema',
      message: 'Search across movies, TV series, and actors once you sign in or create a free account.',
    });
    return;
  }
  if (searchContentEl) searchContentEl.hidden = false;

  const params = new URLSearchParams(window.location.search);
  const queryInput = document.getElementById('search-page-input');
  const typeTabs = document.getElementById('search-type-tabs');
  const genreSelect = document.getElementById('search-genre-filter');
  const yearSelect = document.getElementById('search-year-filter');
  const suggestStrip = document.getElementById('search-suggestions-strip');
  const resultsGrid = document.getElementById('search-results-grid');
  const statusLine = document.getElementById('search-status-line');
  const prevBtn = document.getElementById('search-prev');
  const nextBtn = document.getElementById('search-next');
  const pageLabel = document.getElementById('search-page-label');

  const state = {
    query: (params.get('query') || '').trim(),
    type: params.get('type') || 'all',
    genre: params.get('genre') || '',
    year: params.get('year') || '',
    page: Number(params.get('page')) || 1,
    totalPages: 1,
  };

  if (queryInput) queryInput.value = state.query;
  typeTabs?.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.type === state.type));

  if (yearSelect) {
    const cy = new Date().getFullYear();
    const opts = ['<option value="">All Years</option>'];
    for (let y = cy + 1; y >= 1960; y -= 1) opts.push(`<option value="${y}">${y}</option>`);
    yearSelect.innerHTML = opts.join('');
    yearSelect.value = state.year;
  }

  async function loadGenres() {
    if (!genreSelect) return;
    try {
      const [mg, tg] = await Promise.all([genres.movies(), genres.tv()]);
      const map = new Map();
      for (const g of [...(mg.genres || []), ...(tg.genres || [])]) map.set(g.id, g.name);
      genreSelect.innerHTML =
        '<option value="">All Genres</option>' +
        Array.from(map.entries())
          .sort((a, b) => a[1].localeCompare(b[1]))
          .map(([id, name]) => `<option value="${id}">${escapeHtml(name)}</option>`)
          .join('');
      genreSelect.value = state.genre;
    } catch {
      // ignore if TMDB unconfigured
    }
  }

  function syncUrl() {
    const q = new URLSearchParams();
    if (state.query) q.set('query', state.query);
    if (state.type !== 'all') q.set('type', state.type);
    if (state.genre) q.set('genre', state.genre);
    if (state.year) q.set('year', state.year);
    if (state.page > 1) q.set('page', String(state.page));
    history.replaceState(null, '', `search.html${q.toString() ? `?${q.toString()}` : ''}`);
  }

  async function runSearch() {
    syncUrl();
    if (!state.query || state.query.length < 2) {
      if (statusLine) statusLine.textContent = 'Enter at least 2 characters to search movies, TV series, and actors.';
      resultsGrid.innerHTML = emptyStateHtml(
        'Search SamCinema',
        'Type a movie title, TV series, or actor name above to search live TMDB results.'
      );
      if (pageLabel) pageLabel.textContent = 'Page 1 of 1';
      if (prevBtn) prevBtn.disabled = true;
      if (nextBtn) nextBtn.disabled = true;
      return;
    }

    renderSkeletons(resultsGrid, 10);
    if (statusLine) statusLine.textContent = `Searching for "${state.query}"...`;

    try {
      const data = await search.multi({
        query: state.query,
        type: state.type,
        genre: state.genre || undefined,
        year: state.year || undefined,
        page: state.page,
      });
      state.totalPages = data.total_pages || 1;
      const results = data.results || [];
      if (statusLine) {
        statusLine.textContent = `${results.length} matches on page ${state.page} (${data.total_results || results.length} total results)`;
      }
      renderGrid(resultsGrid, results, {
        emptyTitle: 'No Matching Results',
        emptyMessage: `No titles or people matched "${state.query}" with the selected filters.`,
      });
      if (pageLabel) pageLabel.textContent = `Page ${state.page} of ${state.totalPages}`;
      if (prevBtn) prevBtn.disabled = state.page <= 1;
      if (nextBtn) nextBtn.disabled = state.page >= state.totalPages;
    } catch (err) {
      resultsGrid.innerHTML = emptyStateHtml(
        err.code === 'TMDB_NOT_CONFIGURED' ? 'TMDB API Key Required' : 'Search Failed',
        err.message
      );
    }
  }

  let suggestTimer = null;
  queryInput?.addEventListener('input', () => {
    clearTimeout(suggestTimer);
    const val = queryInput.value.trim();
    if (val.length < 2) {
      if (suggestStrip) suggestStrip.innerHTML = '';
      return;
    }
    suggestTimer = setTimeout(async () => {
      try {
        const res = await search.suggestions(val);
        const list = res.suggestions || [];
        if (!suggestStrip) return;
        suggestStrip.innerHTML = list
          .map((item) => {
            const href =
              item.mediaType === 'person'
                ? `search.html?query=${encodeURIComponent(item.name)}&type=person`
                : `detail.html?type=${item.mediaType}&id=${item.id}`;
            return `<a href="${href}" class="chip-btn" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;"><img src="${escapeHtml(itemPosterUrl(item, 'w185'))}" alt="" style="width:20px;height:28px;border-radius:4px;object-fit:cover;">${escapeHtml(item.title || item.name)}</a>`;
          })
          .join('');
      } catch {
        if (suggestStrip) suggestStrip.innerHTML = '';
      }
    }, 260);
  });

  document.getElementById('search-page-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    state.query = queryInput.value.trim();
    state.page = 1;
    runSearch();
  });

  typeTabs?.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      typeTabs.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.type = btn.dataset.type || 'all';
      state.page = 1;
      runSearch();
    });
  });

  genreSelect?.addEventListener('change', () => {
    state.genre = genreSelect.value;
    state.page = 1;
    runSearch();
  });

  yearSelect?.addEventListener('change', () => {
    state.year = yearSelect.value;
    state.page = 1;
    runSearch();
  });

  prevBtn?.addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      runSearch();
    }
  });

  nextBtn?.addEventListener('click', () => {
    if (state.page < state.totalPages) {
      state.page += 1;
      runSearch();
    }
  });

  await Promise.all([loadGenres(), runSearch()]);
})();
