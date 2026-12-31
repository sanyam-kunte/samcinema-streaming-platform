(async function () {
  const { movies, tv, watchmode, watchlist, favorites, preferences } = window.SamCinema;
  const {
    itemPosterUrl,
    itemBackdropUrl,
    titleOf,
    yearOf,
    ratingOf,
    toast,
    updateAuthUI,
    escapeHtml,
    renderGrid,
    emptyStateHtml,
    renderAuthGate,
  } = window.SamCinemaUI;

  const user = await updateAuthUI();
  const params = new URLSearchParams(window.location.search);
  const type = params.get('type') === 'tv' ? 'tv' : 'movie';
  const id = params.get('id');
  const container = document.getElementById('detail-container');

  if (!user) {
    renderAuthGate(container, {
      title: 'Sign In or Join Free to View Full Details',
      message: 'Overviews, cast credits, official trailers, episode guides, and legal streaming providers are available to signed-in members (free to join).',
    });
    return;
  }

  if (!id) {
    container.innerHTML = `<div class="page-shell">${emptyStateHtml('Missing Title ID', 'Select a movie or series from Home, Movies, Series, or Search.')}</div>`;
    return;
  }

  let defaultCountry = 'IN';
  if (user) {
    try {
      const prefRes = await preferences.get();
      if (prefRes.preferences?.country) defaultCountry = prefRes.preferences.country;
    } catch {
      defaultCountry = 'IN';
    }
  }

  try {
    const data = type === 'tv' ? await tv.details(id) : await movies.details(id);
    const title = titleOf(data);
    const yr = yearOf(data);
    const rating = ratingOf(data);
    const poster = itemPosterUrl(data, 'w500');
    const backdrop = itemBackdropUrl(data, 'w1280');
    document.title = `${title} — SamCinema`;

    const videos = data.videos?.results || [];
    const primaryTrailer =
      videos.find((v) => v.type === 'Trailer' && v.official) ||
      videos.find((v) => v.type === 'Trailer') ||
      videos[0] ||
      null;

    const genresList = (data.genres || []).map((g) => (typeof g === 'string' ? g : g.name)).filter(Boolean);
    const castList = data.credits?.cast || [];
    const similarList = (data.similar || []).length ? data.similar : data.recommendations || [];
    const canPlayMovie = type === 'movie' && data.authorizedPlayback?.available;

    function buildTrailerIframe(key, label = 'Trailer') {
      const safeKey = encodeURIComponent(key);
      return `<iframe src="https://www.youtube.com/embed/${safeKey}?rel=0&playsinline=1" title="${escapeHtml(label)}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
    }

    container.innerHTML = `
      <section class="detail-hero" style="background-image: url('${escapeHtml(backdrop)}');">
        <div class="detail-content">
          <img src="${escapeHtml(poster)}" alt="${escapeHtml(title)}" class="detail-poster">
          <div class="detail-info">
            <h1>${escapeHtml(title)}</h1>
            ${data.tagline ? `<p class="detail-tagline">${escapeHtml(data.tagline)}</p>` : ''}
            <div class="detail-meta">
              ${yr ? `<span>${yr}</span>` : ''}
              ${rating !== '–' ? `<span class="badge-rating">&#9733; ${rating}</span>` : ''}
              ${data.runtime ? `<span>${data.runtime} min</span>` : ''}
              ${data.numberOfSeasons ? `<span>${data.numberOfSeasons} Seasons &bull; ${data.numberOfEpisodes || 0} Episodes</span>` : ''}
              ${data.status ? `<span>${escapeHtml(data.status)}</span>` : ''}
            </div>
            ${genresList.length ? `<div class="genre-pills">${genresList.map((g) => `<span class="genre-pill">${escapeHtml(g)}</span>`).join('')}</div>` : ''}
            <p class="detail-overview">${escapeHtml(data.overview || 'No description available.')}</p>
            <div class="detail-actions">
              ${
                canPlayMovie
                  ? `<a href="player.html?type=movie&id=${encodeURIComponent(id)}" class="btn btn-primary">&#9658; Play Authorized Stream</a>`
                  : `<a href="#watch-providers" class="btn btn-primary">Where to Watch</a>`
              }
              <a href="#trailer-area" class="btn btn-secondary">&#9654; Watch Trailer</a>
              <button type="button" class="btn btn-secondary" id="btn-watchlist">+ Watchlist</button>
              <button type="button" class="btn btn-secondary" id="btn-favorite">&#9829; Favorite</button>
            </div>
          </div>
        </div>
      </section>

      <section class="detail-section" id="watch-providers">
        <div class="providers-panel">
          <div class="providers-header">
            <h2>Legal Streaming Availability</h2>
            <div style="display:flex;align-items:center;gap:10px;">
              <label for="country-select" style="color:var(--text-secondary);font-size:13px;">Region:</label>
              <select id="country-select" class="select-input">
                <option value="IN">India (IN)</option>
                <option value="US">United States (US)</option>
                <option value="GB">United Kingdom (GB)</option>
                <option value="CA">Canada (CA)</option>
                <option value="AU">Australia (AU)</option>
                <option value="DE">Germany (DE)</option>
                <option value="JP">Japan (JP)</option>
              </select>
            </div>
          </div>
          <div id="providers-body">Loading streaming availability...</div>
        </div>
      </section>

      <section class="detail-section" id="trailer-area">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
          <h2 style="margin:0;">Official Trailer &amp; Videos</h2>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            ${
              videos.length > 1
                ? `<select id="trailer-select" class="select-input">${videos.map((v) => `<option value="${escapeHtml(v.key)}">${escapeHtml(v.name)} (${escapeHtml(v.type)})</option>`).join('')}</select>`
                : ''
            }
            ${
              primaryTrailer
                ? `<a id="trailer-external-link" href="https://www.youtube.com/watch?v=${encodeURIComponent(primaryTrailer.key)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" style="padding:8px 12px;font-size:13px;">Watch on YouTube &nearr;</a>`
                : ''
            }
          </div>
        </div>
        <div class="player-wrapper" id="trailer-frame-wrap">
          ${
            primaryTrailer
              ? buildTrailerIframe(primaryTrailer.key, primaryTrailer.name)
              : `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--text-secondary);">No official trailer returned by TMDB for this title.</div>`
          }
        </div>
      </section>

      ${
        type === 'tv'
          ? `
      <section class="detail-section" id="seasons-section">
        <h2>Seasons &amp; Episodes</h2>
        <div class="seasons-tabs" id="seasons-tabs"></div>
        <div class="episodes-grid" id="episodes-grid"></div>
      </section>
      `
          : ''
      }

      ${
        castList.length > 0
          ? `
      <section class="detail-section">
        <h2>Top Cast</h2>
        <div class="cast-strip">
          ${castList
            .map(
              (c) => `
            <div class="cast-card">
              <img src="${escapeHtml(itemPosterUrl(c, 'w185'))}" alt="${escapeHtml(c.name)}" loading="lazy">
              <div class="cast-card-body">
                <strong>${escapeHtml(c.name)}</strong>
                <span>${escapeHtml(c.character || '')}</span>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </section>
      `
          : ''
      }

      <section class="detail-section">
        <h2>Similar &amp; Recommended Titles</h2>
        <div class="movie-container" id="similar-grid" style="margin:0;"></div>
      </section>
    `;

    // Trailer switch
    const trailerSelect = document.getElementById('trailer-select');
    const trailerWrap = document.getElementById('trailer-frame-wrap');
    const trailerExtLink = document.getElementById('trailer-external-link');
    trailerSelect?.addEventListener('change', () => {
      const selectedOpt = trailerSelect.options[trailerSelect.selectedIndex];
      trailerWrap.innerHTML = buildTrailerIframe(trailerSelect.value, selectedOpt?.textContent || 'Trailer');
      if (trailerExtLink) {
        trailerExtLink.href = `https://www.youtube.com/watch?v=${encodeURIComponent(trailerSelect.value)}`;
      }
    });

    // Similar titles
    renderGrid(document.getElementById('similar-grid'), similarList, {
      mediaType: type,
      emptyTitle: 'No similar titles',
      emptyMessage: 'No recommendations returned for this title.',
    });

    // Watchlist & Favorite toggles
    const btnWatchlist = document.getElementById('btn-watchlist');
    const btnFavorite = document.getElementById('btn-favorite');
    let inWatchlist = false;
    let inFavorite = false;

    if (user) {
      try {
        const [wl, fv] = await Promise.all([watchlist.list(), favorites.list()]);
        inWatchlist = (wl.items || []).some((x) => String(x.tmdbId) === String(id) && x.mediaType === type);
        inFavorite = (fv.items || []).some((x) => String(x.tmdbId) === String(id) && x.mediaType === type);
        if (inWatchlist) btnWatchlist.textContent = '✓ In Watchlist';
        if (inFavorite) btnFavorite.textContent = '♥ Favorited';
      } catch {
        // ignore
      }
    }

    btnWatchlist.addEventListener('click', async () => {
      try {
        if (inWatchlist) {
          await watchlist.removeByMedia(type, id);
          inWatchlist = false;
          btnWatchlist.textContent = '+ Watchlist';
          toast('Removed from watchlist', 'success');
        } else {
          await watchlist.add({
            tmdbId: Number(id),
            mediaType: type,
            title,
            posterPath: data.posterPath || null,
            backdropPath: data.backdropPath || null,
            releaseDate: data.releaseDate || data.firstAirDate || null,
            voteAverage: data.voteAverage || null,
          });
          inWatchlist = true;
          btnWatchlist.textContent = '✓ In Watchlist';
          toast('Added to watchlist', 'success');
        }
      } catch (e) {
        toast(e.status === 401 ? 'Please sign in to save titles' : e.message, 'error');
      }
    });

    btnFavorite.addEventListener('click', async () => {
      try {
        if (inFavorite) {
          await favorites.removeByMedia(type, id);
          inFavorite = false;
          btnFavorite.textContent = '♥ Favorite';
          toast('Removed from favorites', 'success');
        } else {
          await favorites.add({
            tmdbId: Number(id),
            mediaType: type,
            title,
            posterPath: data.posterPath || null,
            backdropPath: data.backdropPath || null,
            releaseDate: data.releaseDate || data.firstAirDate || null,
            voteAverage: data.voteAverage || null,
          });
          inFavorite = true;
          btnFavorite.textContent = '♥ Favorited';
          toast('Added to favorites', 'success');
        }
      } catch (e) {
        toast(e.status === 401 ? 'Please sign in to favorite titles' : e.message, 'error');
      }
    });

    // Watchmode streaming availability
    const countrySelect = document.getElementById('country-select');
    const providersBody = document.getElementById('providers-body');
    if (countrySelect) countrySelect.value = defaultCountry;

    function renderProviderGroup(heading, items) {
      if (!items || items.length === 0) return '';
      return `
        <div class="provider-group">
          <h4>${heading}</h4>
          <div class="provider-cards">
            ${items
              .map(
                (p) => `
              <div class="provider-card">
                <div class="provider-card-left">
                  ${p.logoUrl ? `<img src="${escapeHtml(p.logoUrl)}" alt="${escapeHtml(p.name)}" loading="lazy">` : ''}
                  <div>
                    <div class="provider-name">${escapeHtml(p.name)}</div>
                    <div class="provider-sub">${[p.format, p.price ? `${p.price}` : null].filter(Boolean).join(' • ') || p.region}</div>
                  </div>
                </div>
                ${
                  p.webUrl
                    ? `<a href="${escapeHtml(p.webUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" style="padding:6px 10px;font-size:12px;">Watch on Provider &nearr;</a>`
                    : ''
                }
              </div>`
              )
              .join('')}
          </div>
        </div>
      `;
    }

    async function loadAvailability(country) {
      providersBody.innerHTML = '<div style="color:var(--text-secondary);">Checking legal streaming providers...</div>';
      try {
        const res = await watchmode.availability({ tmdbId: id, mediaType: type, country, title });
        if (!res.configured) {
          providersBody.innerHTML = emptyStateHtml(
            'Watchmode Not Configured',
            res.message || 'Configure WATCHMODE_API_KEY in .env to display regional streaming availability.'
          );
          return;
        }
        if (!res.available) {
          providersBody.innerHTML = emptyStateHtml(
            `Unavailable in ${country}`,
            'No legal subscription, rental, or purchase providers were found for this region via Watchmode.'
          );
          return;
        }
        providersBody.innerHTML =
          renderProviderGroup('Included with Subscription', res.subscription) +
          renderProviderGroup('Free / Ad-Supported', res.free) +
          renderProviderGroup('Rent', res.rent) +
          renderProviderGroup('Buy', res.buy) +
          `<p style="font-size:12px;color:var(--text-secondary);margin:10px 0 0;">External provider links open the official streaming service. SamCinema does not bypass provider subscriptions.</p>`;
      } catch (err) {
        providersBody.innerHTML = emptyStateHtml('Availability Lookup Failed', err.message);
      }
    }

    countrySelect?.addEventListener('change', () => loadAvailability(countrySelect.value));
    loadAvailability(countrySelect?.value || defaultCountry);

    // TV Seasons & Episodes
    if (type === 'tv') {
      const seasonsTabs = document.getElementById('seasons-tabs');
      const episodesGrid = document.getElementById('episodes-grid');
      const seasons = (data.seasons || []).filter((s) => s.number >= 0);

      async function loadEpisodes(seasonNum) {
        episodesGrid.innerHTML = '<div style="color:var(--text-secondary);padding:16px;">Loading episodes...</div>';
        try {
          const epData = await tv.episodes(id, seasonNum);
          const eps = epData.results || [];
          if (eps.length === 0) {
            episodesGrid.innerHTML = emptyStateHtml('No Episodes Found', 'TMDB has no episode metadata for this season.');
            return;
          }
          episodesGrid.innerHTML = eps
            .map((ep, idx) => {
              const canPlayEp = ep.authorizedPlayback?.available;
              const prevEp = idx > 0 ? eps[idx - 1] : null;
              const nextEp = idx < eps.length - 1 ? eps[idx + 1] : null;
              return `
                <article class="episode-card">
                  <img src="${escapeHtml(itemPosterUrl(ep, 'w500'))}" alt="${escapeHtml(ep.name)}" class="episode-thumb" loading="lazy">
                  <div class="episode-info">
                    <h4 class="episode-title">E${ep.number}. ${escapeHtml(ep.name)}</h4>
                    <div class="episode-meta">
                      ${ep.airDate ? escapeHtml(ep.airDate) : ''}
                      ${ep.runtime ? ` &bull; ${ep.runtime} min` : ''}
                    </div>
                    <p class="episode-desc">${escapeHtml(ep.overview || 'No episode description available.')}</p>
                    <div style="margin-top:auto;padding-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                      ${
                        canPlayEp
                          ? `<a href="player.html?type=episode&id=${encodeURIComponent(id)}&season=${encodeURIComponent(seasonNum)}&episode=${encodeURIComponent(ep.number)}" class="btn btn-primary" style="padding:7px 12px;font-size:12px;">&#9658; Play Episode</a>`
                          : `<a href="#watch-providers" class="btn btn-secondary" style="padding:7px 12px;font-size:12px;">Watch on Provider</a>`
                      }
                      ${prevEp ? `<span style="font-size:11px;color:var(--text-secondary);">Prev: E${prevEp.number}</span>` : ''}
                      ${nextEp ? `<span style="font-size:11px;color:var(--text-secondary);">Next: E${nextEp.number}</span>` : ''}
                    </div>
                  </div>
                </article>
              `;
            })
            .join('');
        } catch (err) {
          episodesGrid.innerHTML = emptyStateHtml('Failed to Load Episodes', err.message);
        }
      }

      if (seasons.length > 0) {
        const defaultIdx = seasons.findIndex((s) => s.number >= 1);
        const startIdx = defaultIdx >= 0 ? defaultIdx : 0;

        seasonsTabs.innerHTML = seasons
          .map(
            (s, idx) =>
              `<button type="button" class="season-btn ${idx === startIdx ? 'active' : ''}" data-season="${s.number}">${escapeHtml(s.name || `Season ${s.number}`)}</button>`
          )
          .join('');

        seasonsTabs.querySelectorAll('.season-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            seasonsTabs.querySelectorAll('.season-btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            loadEpisodes(btn.dataset.season);
          });
        });

        await loadEpisodes(seasons[startIdx].number);
      } else {
        episodesGrid.innerHTML = emptyStateHtml('No Seasons Available', 'TMDB has not published seasons for this show.');
      }
    }
  } catch (err) {
    container.innerHTML = `<div class="page-shell">${emptyStateHtml('Could Not Load Details', err.message)}</div>`;
  }
})();
