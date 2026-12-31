(async function () {
  const { auth, preferences, genres } = window.SamCinema;
  const { updateAuthUI, emptyStateHtml, renderAuthGate, escapeHtml, toast } = window.SamCinemaUI;

  const user = await updateAuthUI();
  const root = document.getElementById('profile-root');

  if (!user) {
    renderAuthGate(root, {
      title: 'Sign In or Join Free to Manage Your Profile',
      message: 'Update your profile, change your password, and customize genre & regional streaming preferences.',
      next: 'profile.html',
    });
    return;
  }

  let meRes;
  let movieGenres = [];
  try {
    meRes = await auth.me();
  } catch (err) {
    root.innerHTML = emptyStateHtml('Could Not Load Profile', err.message);
    return;
  }

  try {
    const g = await genres.movies();
    movieGenres = g.genres || [];
  } catch {
    movieGenres = [];
  }

  const u = meRes.user;
  const prefs = meRes.preferences || { favoriteGenres: [], language: 'en', country: 'IN', autoplayNext: true };
  const counts = meRes.counts || { watchlist: 0, favorites: 0, history: 0 };
  const providerLabel = u.authProvider === 'both' ? 'Email + Google' : u.authProvider === 'google' ? 'Google Sign-In' : 'Email / Password';

  root.innerHTML = `
    <div class="dashboard-grid">
      <div class="stat-card"><span>Role &amp; Sign-In</span><strong>${escapeHtml(u.role)}</strong><small style="color:var(--text-secondary);font-size:12px;">${escapeHtml(providerLabel)}</small></div>
      <div class="stat-card"><span>Watchlist Titles</span><strong>${counts.watchlist}</strong></div>
      <div class="stat-card"><span>Favorites</span><strong>${counts.favorites}</strong></div>
      <div class="stat-card"><span>Watch History Events</span><strong>${counts.history}</strong></div>
    </div>

    <div class="panel-card">
      <h2 style="margin:0 0 16px;font-size:22px;">Account Profile</h2>
      <form id="profile-form" class="form-grid">
        <div class="field-group">
          <label for="prof-email">Email (read-only)</label>
          <input id="prof-email" class="text-input" type="email" value="${escapeHtml(u.email)}" disabled>
        </div>
        <div class="field-group">
          <label for="prof-username">Username</label>
          <input id="prof-username" class="text-input" type="text" value="${escapeHtml(u.username)}" required>
        </div>
        <div class="field-group">
          <label for="prof-display">Display Name</label>
          <input id="prof-display" class="text-input" type="text" value="${escapeHtml(u.displayName || '')}">
        </div>
        <div class="field-group">
          <label for="prof-avatar">Avatar URL</label>
          <input id="prof-avatar" class="text-input" type="url" value="${escapeHtml(u.avatarUrl || '')}" placeholder="https://...">
        </div>
        <div class="field-group" style="grid-column:1 / -1;">
          <label for="prof-bio">Bio</label>
          <textarea id="prof-bio" class="textarea-input" rows="2">${escapeHtml(u.bio || '')}</textarea>
        </div>
        <div style="grid-column:1 / -1;">
          <button type="submit" class="btn btn-primary">Save Profile</button>
        </div>
      </form>
    </div>

    <div class="panel-card">
      <h2 style="margin:0 0 16px;font-size:22px;">Streaming Preferences</h2>
      <form id="prefs-form" class="form-grid">
        <div class="field-group">
          <label for="pref-country">Default Streaming Region</label>
          <select id="pref-country" class="select-input">
            <option value="IN">India (IN)</option>
            <option value="US">United States (US)</option>
            <option value="GB">United Kingdom (GB)</option>
            <option value="CA">Canada (CA)</option>
            <option value="AU">Australia (AU)</option>
          </select>
        </div>
        <div class="field-group">
          <label for="pref-lang">Preferred Language</label>
          <select id="pref-lang" class="select-input">
            <option value="en">English</option>
            <option value="hi">Hindi</option>
            <option value="ta">Tamil</option>
            <option value="te">Telugu</option>
            <option value="es">Spanish</option>
          </select>
        </div>
        <div class="field-group" style="justify-content:center;">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:var(--text-primary);">
            <input type="checkbox" id="pref-autoplay" ${prefs.autoplayNext !== false ? 'checked' : ''}>
            Auto-play next episode when available
          </label>
        </div>
        ${
          movieGenres.length > 0
            ? `
          <div class="field-group" style="grid-column:1 / -1;">
            <label>Favorite Genres (used for personalized recommendations)</label>
            <div style="display:flex;flex-wrap:wrap;gap:8px;" id="pref-genres-list">
              ${movieGenres
                .map((g) => {
                  const active = (prefs.favoriteGenres || []).includes(String(g.id));
                  return `<button type="button" class="chip-btn ${active ? 'active' : ''}" data-gid="${g.id}">${escapeHtml(g.name)}</button>`;
                })
                .join('')}
            </div>
          </div>`
            : ''
        }
        <div style="grid-column:1 / -1;">
          <button type="submit" class="btn btn-purple">Save Preferences</button>
        </div>
      </form>
    </div>

    <div class="panel-card">
      <h2 style="margin:0 0 16px;font-size:22px;">${u.hasPassword ? 'Change Password' : 'Set a Local Password'}</h2>
      <form id="password-form" class="form-grid">
        ${
          u.hasPassword
            ? `<div class="field-group">
          <label for="cur-pass">Current Password</label>
          <input id="cur-pass" class="text-input" type="password" required>
        </div>`
            : `<p style="grid-column:1 / -1;margin:0;color:var(--text-secondary);font-size:13px;">You signed in with Google. Set a password below if you also want to sign in using email and password.</p>`
        }
        <div class="field-group">
          <label for="new-pass">New Password (min 6 chars)</label>
          <input id="new-pass" class="text-input" type="password" minlength="6" required>
        </div>
        <div style="grid-column:1 / -1;">
          <button type="submit" class="btn btn-secondary">${u.hasPassword ? 'Update Password' : 'Set Password'}</button>
        </div>
      </form>
    </div>
  `;

  document.getElementById('pref-country').value = prefs.country || 'IN';
  document.getElementById('pref-lang').value = prefs.language || 'en';

  document.querySelectorAll('#pref-genres-list .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => btn.classList.toggle('active'));
  });

  document.getElementById('profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await auth.updateProfile({
        username: document.getElementById('prof-username').value.trim(),
        displayName: document.getElementById('prof-display').value.trim() || null,
        avatarUrl: document.getElementById('prof-avatar').value.trim() || null,
        bio: document.getElementById('prof-bio').value.trim() || null,
      });
      toast('Profile updated', 'success');
      await updateAuthUI();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  document.getElementById('prefs-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const favoriteGenres = Array.from(document.querySelectorAll('#pref-genres-list .chip-btn.active')).map(
      (b) => b.dataset.gid
    );
    try {
      await preferences.update({
        country: document.getElementById('pref-country').value,
        language: document.getElementById('pref-lang').value,
        autoplayNext: document.getElementById('pref-autoplay').checked,
        favoriteGenres,
      });
      toast('Streaming preferences saved', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  document.getElementById('password-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const curInput = document.getElementById('cur-pass');
      await auth.changePassword({
        ...(curInput ? { currentPassword: curInput.value } : {}),
        newPassword: document.getElementById('new-pass').value,
      });
      toast('Password saved successfully', 'success');
      e.target.reset();
    } catch (err) {
      toast(err.message, 'error');
    }
  });
})();
