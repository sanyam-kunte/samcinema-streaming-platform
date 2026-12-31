(async function () {
  const { progress, history } = window.SamCinema;
  const { updateAuthUI, emptyStateHtml, renderAuthGate, itemPosterUrl, escapeHtml, formatTime, toast } = window.SamCinemaUI;

  const user = await updateAuthUI();
  const cwContainer = document.getElementById('cw-list-container');
  const histContainer = document.getElementById('history-list-container');
  const clearHistBtn = document.getElementById('clear-history-btn');

  if (!user) {
    renderAuthGate(cwContainer, {
      title: 'Sign In or Join Free to Resume Watching',
      message: 'Track your playback progress and watch history across devices.',
      next: 'continue-watching.html',
    });
    if (histContainer) histContainer.innerHTML = '';
    if (clearHistBtn) clearHistBtn.hidden = true;
    return;
  }

  async function loadContinueWatching() {
    cwContainer.innerHTML = '<div style="color:var(--text-secondary);">Loading progress...</div>';
    try {
      const res = await progress.list();
      const items = res.items || [];
      if (items.length === 0) {
        cwContainer.innerHTML = emptyStateHtml(
          'Nothing In Progress',
          'Start watching an authorized movie or episode and your resume point will appear here.',
          '<a href="main.html" class="btn btn-primary">Browse Home</a>'
        );
        return;
      }

      cwContainer.innerHTML = `
        <div class="list-grid">
          ${items
            .map((item) => {
              const resumeHref =
                item.mediaType === 'tv' && item.seasonNumber && item.episodeNumber
                  ? `player.html?type=episode&id=${item.tmdbId}&season=${item.seasonNumber}&episode=${item.episodeNumber}`
                  : `player.html?type=movie&id=${item.tmdbId}`;
              return `
                <article class="media-row-card">
                  <img src="${escapeHtml(itemPosterUrl(item, 'w500'))}" alt="${escapeHtml(item.title)}" loading="lazy">
                  <div class="media-row-body">
                    <strong>${escapeHtml(item.title)}</strong>
                    <span style="font-size:12px;color:var(--text-secondary);">
                      ${item.seasonNumber ? `S${item.seasonNumber}E${item.episodeNumber}${item.episodeName ? `: ${escapeHtml(item.episodeName)}` : ''} &bull; ` : ''}
                      ${formatTime(item.positionSec)}${item.durationSec ? ` / ${formatTime(item.durationSec)}` : ''} (${item.percent || 0}%)
                    </span>
                    <div class="progress-track"><div class="progress-fill" style="width:${item.percent || 5}%"></div></div>
                    <div style="display:flex;gap:8px;margin-top:auto;padding-top:8px;">
                      <a href="${resumeHref}" class="btn btn-primary" style="flex:1;padding:8px 10px;font-size:13px;">&#9658; Resume</a>
                      <a href="detail.html?type=${escapeHtml(item.mediaType)}&id=${escapeHtml(item.tmdbId)}" class="btn btn-secondary" style="padding:8px 10px;font-size:13px;">Details</a>
                      <button type="button" class="btn btn-danger rm-progress" data-id="${escapeHtml(item.id)}" style="padding:8px 10px;font-size:13px;">&times;</button>
                    </div>
                  </div>
                </article>
              `;
            })
            .join('')}
        </div>
      `;

      cwContainer.querySelectorAll('.rm-progress').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await progress.remove(btn.dataset.id);
            toast('Removed from Continue Watching', 'success');
            loadContinueWatching();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      cwContainer.innerHTML = emptyStateHtml('Failed to Load Continue Watching', err.message);
    }
  }

  async function loadHistory() {
    if (!histContainer) return;
    histContainer.innerHTML = '<div style="color:var(--text-secondary);">Loading watch history...</div>';
    try {
      const res = await history.list();
      const items = res.items || [];
      if (items.length === 0) {
        histContainer.innerHTML = emptyStateHtml('No Watch History Yet', 'Titles you watch will appear here.');
        if (clearHistBtn) clearHistBtn.hidden = true;
        return;
      }
      if (clearHistBtn) clearHistBtn.hidden = false;

      histContainer.innerHTML = `
        <div class="list-grid">
          ${items
            .map(
              (h) => `
            <article class="media-row-card">
              <img src="${escapeHtml(h.episode?.stillUrl || itemPosterUrl(h, 'w500'))}" alt="${escapeHtml(h.title)}" loading="lazy">
              <div class="media-row-body">
                <strong>${escapeHtml(h.title)}</strong>
                <span style="font-size:12px;color:var(--text-secondary);">
                  ${h.episode ? `S${h.episode.seasonNumber || '?'}E${h.episode.number}: ${escapeHtml(h.episode.name)} &bull; ` : ''}
                  Watched ${new Date(h.watchedAt).toLocaleDateString()}
                </span>
                <a href="detail.html?type=${escapeHtml(h.mediaType)}&id=${escapeHtml(h.tmdbId)}" class="btn btn-secondary" style="margin-top:auto;padding:8px 10px;font-size:13px;">Open Title</a>
              </div>
            </article>
          `
            )
            .join('')}
        </div>
      `;
    } catch (err) {
      histContainer.innerHTML = emptyStateHtml('Failed to Load History', err.message);
    }
  }

  clearHistBtn?.addEventListener('click', async () => {
    try {
      await history.clear();
      toast('Watch history cleared', 'success');
      loadHistory();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  await Promise.all([loadContinueWatching(), loadHistory()]);
})();
