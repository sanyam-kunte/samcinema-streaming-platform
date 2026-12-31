(async function () {
  const { admin, featured } = window.SamCinema;
  const { updateAuthUI, emptyStateHtml, escapeHtml, toast } = window.SamCinemaUI;

  const user = await updateAuthUI();
  const root = document.getElementById('admin-root');

  if (!user || user.role !== 'ADMIN') {
    root.innerHTML = emptyStateHtml(
      'Administrator Access Required',
      'Only accounts with the ADMIN role can access content management, video assets, and user administration.',
      '<a href="sign_in.html?next=admin.html" class="btn btn-primary">Sign In as Admin</a>'
    );
    return;
  }

  async function renderDashboard() {
    root.innerHTML = '<div class="panel-card">Loading administrator telemetry &amp; catalog...</div>';
    try {
      const [statsRes, usersRes, contentRes, assetsRes, featRes] = await Promise.all([
        admin.stats(),
        admin.users(),
        admin.content(),
        admin.assets(),
        featured.list(true),
      ]);

      const s = statsRes.stats;
      const integ = statsRes.integrations || {};
      const movies = contentRes.movies || [];
      const tvShows = contentRes.tvShows || [];
      const assets = assetsRes.assets || [];
      const users = usersRes.users || [];
      const featuredList = featRes.featured || [];

      root.innerHTML = `
        <div class="dashboard-grid">
          <div class="stat-card"><span>Users</span><strong>${s.users}</strong></div>
          <div class="stat-card"><span>Catalog Movies</span><strong>${s.movies}</strong></div>
          <div class="stat-card"><span>Catalog TV Shows</span><strong>${s.tvShows}</strong></div>
          <div class="stat-card"><span>Authorized Videos Ready</span><strong>${s.readyAssets} / ${s.totalAssets}</strong></div>
          <div class="stat-card"><span>Total Authorized Plays</span><strong>${s.totalViews}</strong></div>
          <div class="stat-card"><span>Watchlist &amp; Favorites</span><strong>${s.watchlist + s.favorites}</strong></div>
        </div>

        <div class="panel-card">
          <h3 style="margin-top:0;">Integration Status</h3>
          <div style="display:flex;flex-wrap:wrap;gap:12px;">
            <span class="status-pill ${integ.tmdb ? 'status-ready' : 'status-pending'}">TMDB: ${integ.tmdb ? 'Configured' : 'Missing Key'}</span>
            <span class="status-pill ${integ.watchmode ? 'status-ready' : 'status-pending'}">Watchmode: ${integ.watchmode ? 'Configured' : 'Missing Key'}</span>
            <span class="status-pill ${integ.cloudflare ? 'status-ready' : 'status-pending'}">Cloudflare Stream: ${integ.cloudflare ? 'Configured' : 'Missing Credentials'}</span>
            <span class="status-pill status-ready">PostgreSQL + Prisma: Connected</span>
          </div>
        </div>

        <div class="panel-card">
          <h2 style="margin:0 0 14px;font-size:22px;">Upload &amp; Connect Authorized Video (Cloudflare Stream)</h2>
          <form id="cf-upload-form" class="form-grid" style="margin-bottom:18px;padding-bottom:18px;border-bottom:1px solid var(--border-color);">
            <div class="field-group">
              <label for="up-file">Direct Video File Upload (Requires Cloudflare Stream Keys)</label>
              <input id="up-file" class="text-input" type="file" accept="video/*">
            </div>
            <div class="field-group">
              <label for="up-title">Asset Title</label>
              <input id="up-title" class="text-input" type="text" placeholder="e.g. Big Buck Bunny (Master)">
            </div>
            <div class="field-group">
              <label for="up-type">Attach To</label>
              <select id="up-type" class="select-input">
                <option value="movie">Movie (TMDB ID)</option>
                <option value="episode">TV Episode (TMDB ID + S/E)</option>
              </select>
            </div>
            <div class="field-group">
              <label for="up-tmdb">TMDB ID</label>
              <input id="up-tmdb" class="text-input" type="number" required placeholder="e.g. 550">
            </div>
            <div class="field-group">
              <label for="up-season">Season # (for Episode)</label>
              <input id="up-season" class="text-input" type="number" min="0" placeholder="1">
            </div>
            <div class="field-group">
              <label for="up-episode">Episode # (for Episode)</label>
              <input id="up-episode" class="text-input" type="number" min="0" placeholder="1">
            </div>
            <div style="grid-column:1 / -1;display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
              <button type="submit" class="btn btn-primary">Upload to Cloudflare &amp; Register</button>
              <span style="font-size:12px;color:var(--text-secondary);">Or register an existing Cloudflare Video UID below:</span>
            </div>
          </form>

          <form id="cf-register-form" class="form-grid">
            <div class="field-group">
              <label for="reg-uid">Existing Cloudflare Video UID</label>
              <input id="reg-uid" class="text-input" type="text" required placeholder="Cloudflare Stream UID">
            </div>
            <div class="field-group">
              <label for="reg-title">Title</label>
              <input id="reg-title" class="text-input" type="text" placeholder="Authorized Feature Film">
            </div>
            <div class="field-group">
              <label for="reg-type">Target Type</label>
              <select id="reg-type" class="select-input">
                <option value="movie">Movie</option>
                <option value="episode">TV Episode</option>
              </select>
            </div>
            <div class="field-group">
              <label for="reg-tmdb">TMDB ID</label>
              <input id="reg-tmdb" class="text-input" type="number" required placeholder="550">
            </div>
            <div class="field-group">
              <label for="reg-season">Season # (if Episode)</label>
              <input id="reg-season" class="text-input" type="number" min="0">
            </div>
            <div class="field-group">
              <label for="reg-episode">Episode # (if Episode)</label>
              <input id="reg-episode" class="text-input" type="number" min="0">
            </div>
            <div class="field-group" style="justify-content:center;">
              <label style="display:flex;align-items:center;gap:8px;color:var(--text-primary);">
                <input type="checkbox" id="reg-ready"> Mark playback ready immediately
              </label>
            </div>
            <div style="grid-column:1 / -1;">
              <button type="submit" class="btn btn-purple">Connect Video UID to TMDB Title</button>
            </div>
          </form>
        </div>

        <div class="panel-card">
          <h2 style="margin:0 0 14px;font-size:22px;">Video Assets (${assets.length})</h2>
          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Title</th><th>CF UID</th><th>Linked Media</th><th>Status</th><th>Views</th><th>Actions</th></tr>
              </thead>
              <tbody>
                ${
                  assets.length === 0
                    ? '<tr><td colspan="6" style="color:var(--text-secondary);">No video assets registered yet.</td></tr>'
                    : assets
                        .map(
                          (a) => `
                  <tr>
                    <td>${escapeHtml(a.title)}</td>
                    <td><code>${escapeHtml(a.cfVideoId)}</code></td>
                    <td>${escapeHtml(a.movie?.title || (a.tvShow ? `${a.tvShow.name} S${a.episode?.season?.number || '?'}E${a.episode?.number || '?'}` : 'Unlinked'))}</td>
                    <td><span class="status-pill ${a.playbackReady ? 'status-ready' : 'status-pending'}">${escapeHtml(a.status)}</span></td>
                    <td>${a.viewCount || 0}</td>
                    <td style="display:flex;gap:6px;">
                      <button type="button" class="btn btn-secondary sync-asset-btn" data-id="${escapeHtml(a.id)}" style="padding:4px 8px;font-size:12px;">Sync</button>
                      <button type="button" class="btn btn-danger del-asset-btn" data-id="${escapeHtml(a.id)}" style="padding:4px 8px;font-size:12px;">Delete</button>
                    </td>
                  </tr>`
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel-card">
          <h2 style="margin:0 0 14px;font-size:22px;">Catalog Management (Movies, Series, Seasons, Episodes)</h2>
          <div class="form-grid">
            <form id="admin-movie-form" class="panel-card" style="margin:0;">
              <h3 style="margin-top:0;">Add / Update Movie</h3>
              <div class="field-group"><label>TMDB Movie ID</label><input id="mov-tmdb" class="text-input" type="number" required></div>
              <div class="field-group" style="margin-top:8px;"><label>Title override (optional if TMDB set)</label><input id="mov-title" class="text-input" type="text"></div>
              <div class="field-group" style="margin-top:8px;"><label>Overview override</label><textarea id="mov-overview" class="textarea-input" rows="2"></textarea></div>
              <button type="submit" class="btn btn-primary" style="margin-top:12px;">Save Movie</button>
            </form>

            <form id="admin-tv-form" class="panel-card" style="margin:0;">
              <h3 style="margin-top:0;">Add / Update TV Show</h3>
              <div class="field-group"><label>TMDB Series ID</label><input id="tv-tmdb" class="text-input" type="number" required></div>
              <div class="field-group" style="margin-top:8px;"><label>Name override (optional if TMDB set)</label><input id="tv-name" class="text-input" type="text"></div>
              <div class="field-group" style="margin-top:8px;"><label>Overview override</label><textarea id="tv-overview" class="textarea-input" rows="2"></textarea></div>
              <button type="submit" class="btn btn-primary" style="margin-top:12px;">Save TV Show</button>
            </form>
          </div>

          ${
            tvShows.length > 0
              ? `
            <form id="admin-episode-form" class="form-grid" style="margin-top:16px;padding-top:16px;border-top:1px solid var(--border-color);">
              <div class="field-group">
                <label>Target TV Show</label>
                <select id="ep-show-id" class="select-input">
                  ${tvShows.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)} (TMDB ${t.tmdbId})</option>`).join('')}
                </select>
              </div>
              <div class="field-group"><label>Season #</label><input id="ep-season" class="text-input" type="number" min="0" value="1" required></div>
              <div class="field-group"><label>Episode #</label><input id="ep-number" class="text-input" type="number" min="1" value="1" required></div>
              <div class="field-group"><label>Episode Title (optional)</label><input id="ep-name" class="text-input" type="text"></div>
              <div style="grid-column:1 / -1;">
                <button type="submit" class="btn btn-secondary">Add / Sync Season &amp; Episode</button>
              </div>
            </form>`
              : ''
          }

          <div class="data-table-wrap" style="margin-top:16px;">
            <table class="data-table">
              <thead><tr><th>Type</th><th>Title</th><th>TMDB ID</th><th>Assets</th><th>Action</th></tr></thead>
              <tbody>
                ${movies
                  .map(
                    (m) => `
                  <tr>
                    <td>Movie</td>
                    <td><a href="detail.html?type=movie&id=${m.tmdbId}">${escapeHtml(m.title)}</a></td>
                    <td>${m.tmdbId}</td>
                    <td>${m.videoAssets?.length || 0}</td>
                    <td><button type="button" class="btn btn-danger del-movie-btn" data-id="${escapeHtml(m.id)}" style="padding:4px 8px;font-size:12px;">Delete</button></td>
                  </tr>`
                  )
                  .join('')}
                ${tvShows
                  .map(
                    (t) => `
                  <tr>
                    <td>TV Show</td>
                    <td><a href="detail.html?type=tv&id=${t.tmdbId}">${escapeHtml(t.name)}</a></td>
                    <td>${t.tmdbId}</td>
                    <td>${(t.seasons || []).reduce((acc, sn) => acc + (sn.episodes?.length || 0), 0)} eps</td>
                    <td><button type="button" class="btn btn-danger del-tv-btn" data-id="${escapeHtml(t.id)}" style="padding:4px 8px;font-size:12px;">Delete</button></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel-card">
          <h2 style="margin:0 0 14px;font-size:22px;">Featured Hero Spotlight</h2>
          <form id="admin-featured-form" class="form-grid" style="margin-bottom:14px;">
            <div class="field-group"><label>TMDB ID</label><input id="feat-tmdb" class="text-input" type="number" required></div>
            <div class="field-group">
              <label>Media Type</label>
              <select id="feat-type" class="select-input"><option value="movie">Movie</option><option value="tv">TV Show</option></select>
            </div>
            <div class="field-group"><label>Title (optional if TMDB set)</label><input id="feat-title" class="text-input" type="text"></div>
            <div class="field-group"><label>Badge</label><input id="feat-badge" class="text-input" type="text" value="Featured Spotlight"></div>
            <div style="grid-column:1 / -1;"><button type="submit" class="btn btn-primary">Add Featured Banner</button></div>
          </form>
          <div class="data-table-wrap">
            <table class="data-table">
              <thead><tr><th>Title</th><th>Type</th><th>TMDB ID</th><th>Badge</th><th>Action</th></tr></thead>
              <tbody>
                ${
                  featuredList.length === 0
                    ? '<tr><td colspan="5" style="color:var(--text-secondary);">No featured overrides — Home uses top Trending TMDB title.</td></tr>'
                    : featuredList
                        .map(
                          (f) => `
                  <tr>
                    <td>${escapeHtml(f.title)}</td>
                    <td>${escapeHtml(f.mediaType)}</td>
                    <td>${f.tmdbId}</td>
                    <td>${escapeHtml(f.badge || 'Featured')}</td>
                    <td><button type="button" class="btn btn-danger del-feat-btn" data-id="${escapeHtml(f.id)}" style="padding:4px 8px;font-size:12px;">Remove</button></td>
                  </tr>`
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel-card">
          <h2 style="margin:0 0 14px;font-size:22px;">User Management (${users.length})</h2>
          <div class="data-table-wrap">
            <table class="data-table">
              <thead><tr><th>Username</th><th>Email</th><th>Role</th><th>Joined</th><th>Toggle Role</th></tr></thead>
              <tbody>
                ${users
                  .map(
                    (usr) => `
                  <tr>
                    <td>${escapeHtml(usr.username)}</td>
                    <td>${escapeHtml(usr.email)}</td>
                    <td><span class="status-pill ${usr.role === 'ADMIN' ? 'status-ready' : 'status-pending'}">${escapeHtml(usr.role)}</span></td>
                    <td>${new Date(usr.createdAt).toLocaleDateString()}</td>
                    <td>
                      <button type="button" class="btn btn-secondary toggle-role-btn" data-id="${escapeHtml(usr.id)}" data-next="${usr.role === 'ADMIN' ? 'USER' : 'ADMIN'}" style="padding:4px 10px;font-size:12px;">
                        Make ${usr.role === 'ADMIN' ? 'USER' : 'ADMIN'}
                      </button>
                    </td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;

      // Wire direct Cloudflare upload
      document.getElementById('cf-upload-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const file = document.getElementById('up-file')?.files?.[0];
        if (!file) {
          toast('Choose a video file to upload', 'error');
          return;
        }
        try {
          const title = document.getElementById('up-title').value.trim() || file.name;
          const up = await admin.createUpload({ title, requireSignedUrls: true });
          const fd = new FormData();
          fd.append('file', file);
          toast('Uploading video directly to Cloudflare Stream...', 'info');
          const cfRes = await fetch(up.uploadURL, { method: 'POST', body: fd });
          if (!cfRes.ok) throw new Error(`Cloudflare upload HTTP ${cfRes.status}`);
          await admin.registerAsset({
            cfVideoId: up.uid,
            title,
            assetType: document.getElementById('up-type').value,
            tmdbId: Number(document.getElementById('up-tmdb').value),
            seasonNumber: document.getElementById('up-season').value ? Number(document.getElementById('up-season').value) : undefined,
            episodeNumber: document.getElementById('up-episode').value ? Number(document.getElementById('up-episode').value) : undefined,
          });
          toast('Video uploaded & connected!', 'success');
          renderDashboard();
        } catch (err) {
          toast(err.message, 'error');
        }
      });

      document.getElementById('cf-register-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await admin.registerAsset({
            cfVideoId: document.getElementById('reg-uid').value.trim(),
            title: document.getElementById('reg-title').value.trim() || undefined,
            assetType: document.getElementById('reg-type').value,
            tmdbId: Number(document.getElementById('reg-tmdb').value),
            seasonNumber: document.getElementById('reg-season').value ? Number(document.getElementById('reg-season').value) : undefined,
            episodeNumber: document.getElementById('reg-episode').value ? Number(document.getElementById('reg-episode').value) : undefined,
            markReady: document.getElementById('reg-ready').checked,
          });
          toast('Video asset connected', 'success');
          renderDashboard();
        } catch (err) {
          toast(err.message, 'error');
        }
      });

      root.querySelectorAll('.sync-asset-btn').forEach((b) =>
        b.addEventListener('click', async () => {
          try {
            await admin.syncAsset(b.dataset.id);
            toast('Synced asset status from Cloudflare', 'success');
            renderDashboard();
          } catch (err) {
            toast(err.message, 'error');
          }
        })
      );

      root.querySelectorAll('.del-asset-btn').forEach((b) =>
        b.addEventListener('click', async () => {
          try {
            await admin.deleteAsset(b.dataset.id);
            toast('Deleted video asset', 'success');
            renderDashboard();
          } catch (err) {
            toast(err.message, 'error');
          }
        })
      );

      document.getElementById('admin-movie-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await admin.saveMovie({
            tmdbId: Number(document.getElementById('mov-tmdb').value),
            title: document.getElementById('mov-title').value.trim() || undefined,
            overview: document.getElementById('mov-overview').value.trim() || undefined,
          });
          toast('Movie saved', 'success');
          renderDashboard();
        } catch (err) {
          toast(err.message, 'error');
        }
      });

      document.getElementById('admin-tv-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await admin.saveTvShow({
            tmdbId: Number(document.getElementById('tv-tmdb').value),
            name: document.getElementById('tv-name').value.trim() || undefined,
            overview: document.getElementById('tv-overview').value.trim() || undefined,
          });
          toast('TV Show saved', 'success');
          renderDashboard();
        } catch (err) {
          toast(err.message, 'error');
        }
      });

      document.getElementById('admin-episode-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await admin.saveEpisode(document.getElementById('ep-show-id').value, {
            seasonNumber: Number(document.getElementById('ep-season').value),
            number: Number(document.getElementById('ep-number').value),
            name: document.getElementById('ep-name').value.trim() || undefined,
          });
          toast('Season & episode saved', 'success');
          renderDashboard();
        } catch (err) {
          toast(err.message, 'error');
        }
      });

      root.querySelectorAll('.del-movie-btn').forEach((b) =>
        b.addEventListener('click', async () => {
          try {
            await admin.deleteMovie(b.dataset.id);
            toast('Movie deleted', 'success');
            renderDashboard();
          } catch (err) {
            toast(err.message, 'error');
          }
        })
      );

      root.querySelectorAll('.del-tv-btn').forEach((b) =>
        b.addEventListener('click', async () => {
          try {
            await admin.deleteTvShow(b.dataset.id);
            toast('TV Show deleted', 'success');
            renderDashboard();
          } catch (err) {
            toast(err.message, 'error');
          }
        })
      );

      document.getElementById('admin-featured-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await featured.create({
            tmdbId: Number(document.getElementById('feat-tmdb').value),
            mediaType: document.getElementById('feat-type').value,
            title: document.getElementById('feat-title').value.trim() || undefined,
            badge: document.getElementById('feat-badge').value.trim() || 'Featured',
          });
          toast('Featured spotlight added', 'success');
          renderDashboard();
        } catch (err) {
          toast(err.message, 'error');
        }
      });

      root.querySelectorAll('.del-feat-btn').forEach((b) =>
        b.addEventListener('click', async () => {
          try {
            await featured.remove(b.dataset.id);
            toast('Featured item removed', 'success');
            renderDashboard();
          } catch (err) {
            toast(err.message, 'error');
          }
        })
      );

      root.querySelectorAll('.toggle-role-btn').forEach((b) =>
        b.addEventListener('click', async () => {
          try {
            await admin.updateRole(b.dataset.id, b.dataset.next);
            toast('User role updated', 'success');
            renderDashboard();
          } catch (err) {
            toast(err.message, 'error');
          }
        })
      );
    } catch (err) {
      root.innerHTML = emptyStateHtml('Admin Dashboard Error', err.message);
    }
  }

  await renderDashboard();
})();
