(function () {
  const { search, auth, newsletter } = window.SamCinema;

  const FALLBACK_POSTER =
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 450" fill="none"><rect width="300" height="450" fill="#172033"/><rect x="16" y="16" width="268" height="418" rx="12" stroke="#263247" stroke-width="2"/><text x="150" y="218" text-anchor="middle" fill="#9CA3AF" font-family="sans-serif" font-size="18" font-weight="bold">SAMCINEMA</text><text x="150" y="246" text-anchor="middle" fill="#6B7280" font-family="sans-serif" font-size="13">No Poster Available</text></svg>`
    );

  function posterUrl(path, size = 'w500') {
    if (!path) return FALLBACK_POSTER;
    if (/^(https?:)?\/\//i.test(path) || path.startsWith('./') || path.startsWith('/') && path.startsWith('/web') || path.startsWith('data:')) {
      return path;
    }
    const clean = path.startsWith('/') ? path : `/${path}`;
    return `https://image.tmdb.org/t/p/${size}${clean}`;
  }

  function itemPosterUrl(item, size = 'w500') {
    if (!item) return FALLBACK_POSTER;
    if (item.posterUrl) return item.posterUrl;
    if (item.profileUrl) return item.profileUrl;
    if (item.stillUrl) return item.stillUrl;
    return posterUrl(item.posterPath || item.profilePath || item.stillPath, size);
  }

  function itemBackdropUrl(item, size = 'w1280') {
    if (!item) return FALLBACK_POSTER;
    if (item.backdropUrl) return item.backdropUrl;
    if (item.backdropPath) return posterUrl(item.backdropPath, size);
    return itemPosterUrl(item, size);
  }

  function mediaTypeOf(item) {
    return item.mediaType || item.media_type || (item.firstAirDate || (item.name && !item.title) ? 'tv' : 'movie');
  }

  function titleOf(item) {
    return item.title || item.name || 'Untitled';
  }

  function yearOf(item) {
    const d = item.releaseDate || item.firstAirDate || item.airDate || '';
    if (!d) return '';
    const y = String(d).slice(0, 4);
    return /^\d{4}$/.test(y) ? y : '';
  }

  function ratingOf(item) {
    const v = Number(item.voteAverage);
    return v > 0 ? v.toFixed(1) : '–';
  }

  function escapeHtml(s) {
    const d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  }

  function toast(msg, kind = 'info') {
    let el = document.getElementById('sam-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sam-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.className = `sam-toast sam-toast-${kind}`;
    el.textContent = msg;
    el.classList.add('visible');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => {
      el.classList.remove('visible');
    }, 3000);
  }

  function formatTime(sec) {
    if (sec === null || sec === undefined || Number.isNaN(Number(sec))) return '0:00';
    const total = Math.max(0, Math.floor(Number(sec)));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function cardFor(item, { clickable = true, mediaType, badge, showProgress = false } = {}) {
    const type = mediaType || mediaTypeOf(item);
    const id = item.tmdbId || item.id;
    const poster = itemPosterUrl(item);
    const title = escapeHtml(titleOf(item));
    const yr = yearOf(item);
    const rating = ratingOf(item);
    const isPerson = type === 'person';
    const detailLink = isPerson
      ? `search.html?query=${encodeURIComponent(titleOf(item))}&type=person`
      : clickable
      ? `detail.html?type=${type}&id=${id}`
      : '#';

    const pct = showProgress && item.percent ? Math.min(100, Math.max(3, item.percent)) : 0;
    const badgeText = badge || (type === 'tv' ? 'Series' : type === 'person' ? 'Talent' : '');

    return `
      <article class="movie-card" data-type="${escapeHtml(type)}" data-id="${escapeHtml(id)}">
        ${badgeText ? `<span class="badge">${escapeHtml(badgeText)}</span>` : ''}
        ${rating !== '–' && !isPerson ? `<span class="rating-pill">&#9733; ${rating}</span>` : ''}
        <img class="movie-img" src="${escapeHtml(poster)}" alt="${title}" loading="lazy">
        ${showProgress && item.positionSec ? `<div class="card-progress"><span style="width:${pct}%"></span></div>` : ''}
        <div class="overlay">
          <h3 class="movie-title">${title}</h3>
          <div class="movie-meta-line">
            ${yr ? `<span>${yr}</span>` : ''}
            ${rating !== '–' && !isPerson ? `<span>&#9733; ${rating}</span>` : ''}
            ${item.knownForDepartment ? `<span>${escapeHtml(item.knownForDepartment)}</span>` : ''}
          </div>
          ${item.overview ? `<p class="movie-info">${escapeHtml(item.overview.slice(0, 110))}${item.overview.length > 110 ? '...' : ''}</p>` : ''}
          <div class="card-actions">
            <a href="${detailLink}" class="detail-link">${isPerson ? 'View Credits' : 'Open Details'}</a>
          </div>
        </div>
      </article>
    `;
  }

  function renderGrid(containerEl, items, opts = {}) {
    if (!containerEl) return;
    if (!items || items.length === 0) {
      containerEl.innerHTML = emptyStateHtml(opts.emptyTitle || 'No titles found', opts.emptyMessage || 'Try changing your filters or check back later.');
      return;
    }
    containerEl.innerHTML = items.map((i) => cardFor(i, opts)).join('');
  }

  function renderSkeletons(containerEl, count = 10) {
    if (!containerEl) return;
    containerEl.innerHTML = Array.from({ length: count })
      .map(() => `<div class="skeleton-card" aria-hidden="true"></div>`)
      .join('');
  }

  function emptyStateHtml(title, message, actionHtml = '') {
    return `
      <div class="empty-state">
        <div class="empty-icon">&#127916;</div>
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(message)}</p>
        ${actionHtml}
      </div>
    `;
  }

  function currentRelativeTarget() {
    const file = decodeURIComponent(window.location.pathname.split('/').pop() || 'main.html');
    return `${file}${window.location.search || ''}`;
  }

  function authGateHtml({
    title = 'Sign In or Join Free to Unlock SamCinema',
    message = 'Full movie & series catalogs, cast details, official trailers, legal streaming providers, watchlists, and playback are exclusive to registered SamCinema members (free to join).',
    next = currentRelativeTarget(),
  } = {}) {
    const encodedNext = encodeURIComponent(next);
    return `
      <div class="empty-state" style="max-width:680px;margin:28px auto;padding:42px 28px;border-style:solid;">
        <div class="empty-icon">&#128274;</div>
        <h3 style="font-size:26px;margin-bottom:10px;">${escapeHtml(title)}</h3>
        <p style="margin-bottom:24px;">${escapeHtml(message)}</p>
        <div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:center;">
          <a href="sign_in.html?next=${encodedNext}" class="btn btn-primary">Sign In</a>
          <a href="create new acount.html?next=${encodedNext}" class="btn btn-purple">Join Free</a>
          <a href="/api/auth/google?next=${encodedNext}" class="google-btn" style="width:auto;padding:10px 18px;">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"/>
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"/>
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"/>
            </svg>
            <span>Continue with Google</span>
          </a>
        </div>
      </div>
    `;
  }

  function renderAuthGate(containerEl, opts = {}) {
    if (!containerEl) return;
    containerEl.innerHTML = authGateHtml(opts);
  }

  function enhanceNavbar(activeUser) {
    const nav = document.querySelector('.header nav');
    if (!nav) return;

    const current = decodeURIComponent(window.location.pathname.split('/').pop() || 'main.html').toLowerCase();
    const links = activeUser
      ? [
          { href: 'main.html', label: 'Home' },
          { href: 'Movies.html', label: 'Movies' },
          { href: 'Series.html', label: 'Series' },
          { href: 'search.html', label: 'Search' },
          { href: 'watchlist.html', label: 'Watchlist' },
          { href: 'continue-watching.html', label: 'Continue Watching' },
        ]
      : [{ href: 'main.html', label: 'Home' }];

    const ul = nav.querySelector('ul');
    if (!ul) return;

    const navLinksHtml = links
      .map((l) => {
        const isActive = current === l.href.toLowerCase() || (current === '' && l.href === 'main.html');
        return `<li><a href="${l.href}" class="${isActive ? 'nav-active' : ''}">${l.label}</a></li>`;
      })
      .join('');

    const authHtml = activeUser
      ? `
        <li class="nav-user-menu">
          <a href="profile.html" class="nav-profile-pill ${current === 'profile.html' ? 'nav-active' : ''}">
            <span class="avatar-dot">${escapeHtml((activeUser.displayName || activeUser.username || 'U')[0].toUpperCase())}</span>
            <span>${escapeHtml(activeUser.displayName || activeUser.username)}</span>
          </a>
        </li>
        ${activeUser.role === 'ADMIN' ? `<li><a href="admin.html" class="nav-admin-link ${current === 'admin.html' ? 'nav-active' : ''}">Admin</a></li>` : ''}
        <li><a href="#" id="nav-logout">Log out</a></li>
      `
      : `
        <li><a href="sign_in.html" class="${current === 'sign_in.html' ? 'nav-active' : ''}">Sign In</a></li>
        <li><a href="create new acount.html" class="nav-register-btn ${current === 'create new acount.html' ? 'nav-active' : ''}">Join Free</a></li>
      `;

    const searchHtml = activeUser
      ? `
      <li class="nav-search-li">
        <div class="nav-search-wrap">
          <input type="search" id="global-nav-search" placeholder="Search movies, series, actors..." autocomplete="off" aria-label="Search titles">
          <div class="nav-suggestions" id="global-nav-suggestions" hidden></div>
        </div>
      </li>`
      : '';

    ul.innerHTML = `
      ${navLinksHtml}
      ${searchHtml}
      ${authHtml}
    `;

    // Mobile toggle button
    let toggle = nav.querySelector('.nav-toggle');
    if (!toggle) {
      toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'nav-toggle';
      toggle.setAttribute('aria-label', 'Toggle navigation menu');
      toggle.innerHTML = '&#9776;';
      nav.insertBefore(toggle, ul);
      toggle.addEventListener('click', () => {
        ul.classList.toggle('open');
      });
    }

    // Wire logout
    document.getElementById('nav-logout')?.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        await auth.logout();
        toast('Signed out', 'success');
        setTimeout(() => {
          window.location.href = 'main.html';
        }, 400);
      } catch {
        window.location.reload();
      }
    });

    // Wire global search autocomplete + Enter submit
    const searchInput = document.getElementById('global-nav-search');
    const suggestBox = document.getElementById('global-nav-suggestions');
    if (searchInput && suggestBox) {
      let timer = null;
      searchInput.addEventListener('input', () => {
        clearTimeout(timer);
        const q = searchInput.value.trim();
        if (q.length < 2) {
          suggestBox.hidden = true;
          suggestBox.innerHTML = '';
          return;
        }
        timer = setTimeout(async () => {
          try {
            const data = await search.suggestions(q);
            const list = data.suggestions || [];
            if (list.length === 0) {
              suggestBox.innerHTML = '<div class="suggest-empty">No quick matches</div>';
              suggestBox.hidden = false;
              return;
            }
            suggestBox.innerHTML = list
              .map((item) => {
                const href =
                  item.mediaType === 'person'
                    ? `search.html?query=${encodeURIComponent(item.name)}&type=person`
                    : `detail.html?type=${item.mediaType}&id=${item.id}`;
                const yr = yearOf(item);
                const sub = item.mediaType === 'person' ? item.knownForDepartment || 'Person' : `${item.mediaType === 'tv' ? 'TV Series' : 'Movie'}${yr ? ` • ${yr}` : ''}`;
                return `
                  <a href="${href}" class="suggest-item">
                    <img src="${escapeHtml(itemPosterUrl(item, 'w185'))}" alt="" loading="lazy">
                    <div>
                      <strong>${escapeHtml(titleOf(item))}</strong>
                      <span>${escapeHtml(sub)}</span>
                    </div>
                  </a>
                `;
              })
              .join('') +
              `<a href="search.html?query=${encodeURIComponent(q)}" class="suggest-all">View all results for "${escapeHtml(q)}" &rarr;</a>`;
            suggestBox.hidden = false;
          } catch {
            suggestBox.hidden = true;
          }
        }, 280);
      });

      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const q = searchInput.value.trim();
          if (q.length >= 2) {
            e.preventDefault();
            window.location.href = `search.html?query=${encodeURIComponent(q)}`;
          }
        }
      });

      document.addEventListener('click', (e) => {
        if (!e.target.closest('.nav-search-wrap')) suggestBox.hidden = true;
      });
    }
  }

  function wireNewsletterForms() {
    document.querySelectorAll('.newsletter form').forEach((form) => {
      if (form.dataset.wired) return;
      form.dataset.wired = '1';
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = form.querySelector('input[type="email"]');
        const email = input?.value.trim();
        if (!email) return;
        try {
          const res = await newsletter.subscribe(email);
          toast(res.message || 'Subscribed!', 'success');
          if (input) input.value = '';
        } catch (err) {
          toast(err.message || 'Subscription failed', 'error');
        }
      });
    });
  }

  function ensureFooterAttribution() {
    const bottom = document.querySelector('.footer-bottom');
    if (bottom && !bottom.querySelector('.tmdb-attribution')) {
      const p = document.createElement('p');
      p.className = 'tmdb-attribution';
      p.innerHTML = 'Movie &amp; TV metadata powered by <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">TMDB</a>. This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability powered by <a href="https://api.watchmode.com/" target="_blank" rel="noopener noreferrer">Watchmode</a>.';
      bottom.appendChild(p);
    }
  }

  async function updateAuthUI() {
    let me = null;
    try {
      const res = await auth.me();
      me = res.user || null;
    } catch {
      me = null;
    }
    enhanceNavbar(me);
    wireNewsletterForms();
    ensureFooterAttribution();
    return me;
  }

  window.SamCinemaUI = {
    FALLBACK_POSTER,
    posterUrl,
    itemPosterUrl,
    itemBackdropUrl,
    titleOf,
    yearOf,
    ratingOf,
    mediaTypeOf,
    cardFor,
    renderGrid,
    renderSkeletons,
    emptyStateHtml,
    authGateHtml,
    renderAuthGate,
    toast,
    formatTime,
    updateAuthUI,
    escapeHtml,
  };
})();
