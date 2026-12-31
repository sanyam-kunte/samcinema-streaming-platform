(async function () {
  const { watchlist, favorites } = window.SamCinema;
  const { updateAuthUI, emptyStateHtml, renderAuthGate, itemPosterUrl, escapeHtml, toast, yearOf } = window.SamCinemaUI;

  const user = await updateAuthUI();
  const root = document.getElementById('watchlist-root');
  if (!user) {
    renderAuthGate(root, {
      title: 'Sign In or Join Free to Access Your Watchlist',
      message: 'Save movies and series to watch later and manage your favorites across devices.',
      next: 'watchlist.html',
    });
    return;
  }

  let activeTab = 'watchlist';
  const tabsEl = document.getElementById('watchlist-tabs');

  function renderItems(items, kind) {
    if (!items || items.length === 0) {
      root.innerHTML = emptyStateHtml(
        kind === 'favorites' ? 'No Favorites Yet' : 'Your Watchlist is Empty',
        'Browse Movies or TV Series and click "+ Watchlist" or "♥ Favorite" on any title.',
        '<a href="Movies.html" class="btn btn-primary">Explore Movies</a>'
      );
      return;
    }

    root.innerHTML = `
      <div class="list-grid">
        ${items
          .map(
            (item) => `
          <article class="media-row-card">
            <img src="${escapeHtml(itemPosterUrl(item, 'w500'))}" alt="${escapeHtml(item.title)}" loading="lazy">
            <div class="media-row-body">
              <strong style="font-size:16px;">${escapeHtml(item.title)}</strong>
              <span style="font-size:12px;color:var(--text-secondary);">
                ${item.mediaType === 'tv' ? 'TV Series' : 'Movie'}
                ${yearOf(item) ? ` &bull; ${yearOf(item)}` : ''}
                ${item.voteAverage ? ` &bull; &#9733; ${Number(item.voteAverage).toFixed(1)}` : ''}
              </span>
              <div style="display:flex;gap:8px;margin-top:auto;padding-top:8px;">
                <a href="detail.html?type=${escapeHtml(item.mediaType)}&id=${escapeHtml(item.tmdbId)}" class="btn btn-primary" style="flex:1;padding:8px 10px;font-size:13px;">Open Details</a>
                <button type="button" class="btn btn-danger remove-btn" data-id="${escapeHtml(item.id)}" style="padding:8px 12px;font-size:13px;">Remove</button>
              </div>
            </div>
          </article>
        `
          )
          .join('')}
      </div>
    `;

    root.querySelectorAll('.remove-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          if (kind === 'favorites') await favorites.remove(btn.dataset.id);
          else await watchlist.remove(btn.dataset.id);
          toast('Removed from list', 'success');
          loadTab(kind);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  async function loadTab(kind) {
    activeTab = kind;
    root.innerHTML = '<div style="padding:24px;color:var(--text-secondary);">Loading...</div>';
    try {
      const res = kind === 'favorites' ? await favorites.list() : await watchlist.list();
      renderItems(res.items || [], kind);
    } catch (err) {
      root.innerHTML = emptyStateHtml('Could Not Load List', err.message);
    }
  }

  tabsEl?.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      tabsEl.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      loadTab(btn.dataset.tab || 'watchlist');
    });
  });

  await loadTab(activeTab);
})();
