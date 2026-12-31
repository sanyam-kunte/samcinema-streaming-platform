(async function () {
  const { playback, progress, preferences } = window.SamCinema;
  const { updateAuthUI, emptyStateHtml, renderAuthGate, escapeHtml, formatTime, toast } = window.SamCinemaUI;

  const user = await updateAuthUI();
  const root = document.getElementById('player-page-root');
  const params = new URLSearchParams(window.location.search);

  const mediaType = params.get('type') || 'movie';
  const tmdbId = params.get('id');
  const seasonNumber = params.get('season');
  const episodeNumber = params.get('episode');
  const assetId = params.get('assetId');

  if (!user) {
    renderAuthGate(root, {
      title: 'Sign In or Join Free for Authorized Playback',
      message: 'Only authenticated members can request signed playback streams for authorized video assets.',
    });
    return;
  }

  if (!assetId && !tmdbId) {
    root.innerHTML = emptyStateHtml('Missing Playback Target', 'Return to Home and select a title with an authorized stream.');
    return;
  }

  let autoplayNext = true;
  try {
    const prefRes = await preferences.get();
    if (prefRes?.preferences?.autoplayNext === false) autoplayNext = false;
  } catch {
    autoplayNext = true;
  }

  root.innerHTML = '<div class="panel-card" style="text-align:center;padding:60px 20px;">Authorizing stream &amp; loading Video.js HLS player...</div>';

  try {
    const authData = await playback.authorize({
      assetId: assetId || undefined,
      mediaType,
      tmdbId,
      seasonNumber,
      episodeNumber,
    });

    const media = authData.media || {};
    const asset = authData.asset || {};
    const resumeSec = Number(authData.resumePositionSec || 0);
    const prevEp = authData.prevEpisode;
    const nextEp = authData.nextEpisode;

    document.title = `${media.title || asset.title} — SamCinema Player`;

    const detailHref = media.tmdbId ? `detail.html?type=${media.mediaType}&id=${media.tmdbId}` : 'main.html';

    root.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
        <div>
          <a href="${detailHref}" style="color:var(--text-secondary);text-decoration:none;font-size:13px;">&larr; Back to Title Details</a>
          <h1 style="margin:4px 0 0;font-size:26px;">${escapeHtml(media.title || asset.title)}</h1>
          ${
            media.seasonNumber !== null && media.seasonNumber !== undefined
              ? `<p style="margin:4px 0 0;color:var(--text-secondary);font-size:14px;">Season ${media.seasonNumber} &bull; Episode ${media.episodeNumber}${media.episodeName ? `: ${escapeHtml(media.episodeName)}` : ''}</p>`
              : ''
          }
        </div>
        <div class="player-controls-group">
          ${
            prevEp && prevEp.authorized
              ? `<a href="player.html?type=episode&id=${encodeURIComponent(media.tmdbId)}&season=${prevEp.seasonNumber}&episode=${prevEp.episodeNumber}" class="btn btn-secondary">&larr; Prev E${prevEp.episodeNumber}</a>`
              : ''
          }
          ${
            nextEp && nextEp.authorized
              ? `<a href="player.html?type=episode&id=${encodeURIComponent(media.tmdbId)}&season=${nextEp.seasonNumber}&episode=${nextEp.episodeNumber}" class="btn btn-primary">Next E${nextEp.episodeNumber} &rarr;</a>`
              : ''
          }
        </div>
      </div>

      <div class="player-stage" id="player-stage">
        <video
          id="samcinema-video"
          class="video-js vjs-big-play-centered"
          controls
          preload="auto"
          playsinline
          crossorigin="anonymous"
          poster="${escapeHtml(media.backdropUrl || asset.thumbnailUrl || '')}">
        </video>
        <div class="player-overlay-banner" id="resume-banner" hidden>
          <div>
            <strong>Resume Watching</strong>
            <span style="display:block;font-size:13px;color:var(--text-secondary);" id="resume-banner-text"></span>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-primary" id="btn-resume-seek">Resume</button>
            <button type="button" class="btn btn-secondary" id="btn-resume-start">Start Over</button>
          </div>
        </div>
        <div class="player-overlay-banner" id="next-ep-banner" hidden>
          <div>
            <strong>Up Next</strong>
            <span style="display:block;font-size:13px;color:var(--text-secondary);" id="next-ep-text"></span>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-primary" id="btn-play-next-now">Play Now</button>
            <button type="button" class="btn btn-secondary" id="btn-cancel-next">Cancel</button>
          </div>
        </div>
      </div>

      <div class="player-toolbar">
        <div class="player-controls-group">
          <span id="player-time-readout" style="font-size:13px;color:var(--text-secondary);">0:00 / 0:00</span>
          <label for="speed-select" style="font-size:13px;color:var(--text-secondary);">Speed:</label>
          <select id="speed-select" class="select-input">
            <option value="0.5">0.5x</option>
            <option value="0.75">0.75x</option>
            <option value="1" selected>1.0x</option>
            <option value="1.25">1.25x</option>
            <option value="1.5">1.5x</option>
            <option value="2">2.0x</option>
          </select>
          <label for="subtitle-select" style="font-size:13px;color:var(--text-secondary);">Subtitles:</label>
          <select id="subtitle-select" class="select-input">
            <option value="off">Off</option>
          </select>
          <label for="audio-select" style="font-size:13px;color:var(--text-secondary);">Audio:</label>
          <select id="audio-select" class="select-input">
            <option value="default">Default</option>
          </select>
          <label for="quality-select" style="font-size:13px;color:var(--text-secondary);">Quality:</label>
          <select id="quality-select" class="select-input">
            <option value="auto">Auto (HLS)</option>
          </select>
        </div>
        <div class="player-controls-group">
          <span id="player-status-pill" class="status-pill status-ready">Authorized HLS</span>
        </div>
      </div>

      ${
        media.overview
          ? `<div class="panel-card" style="margin-top:18px;"><h3 style="margin-top:0;">Synopsis</h3><p style="margin:0;color:var(--text-secondary);">${escapeHtml(media.overview)}</p></div>`
          : ''
      }
    `;

    const videoEl = document.getElementById('samcinema-video');
    const player = window.videojs(videoEl, {
      fluid: false,
      responsive: true,
      playbackRates: [0.5, 0.75, 1, 1.25, 1.5, 2],
      html5: {
        vhs: {
          overrideNative: !window.videojs.browser.IS_SAFARI,
          enableLowInitialPlaylist: true,
        },
      },
    });

    player.src({
      src: authData.hlsUrl,
      type: 'application/x-mpegURL',
    });

    // Attach configured subtitles
    const subtitleSelect = document.getElementById('subtitle-select');
    const audioSelect = document.getElementById('audio-select');
    const qualitySelect = document.getElementById('quality-select');
    const speedSelect = document.getElementById('speed-select');
    const timeReadout = document.getElementById('player-time-readout');
    const statusPill = document.getElementById('player-status-pill');

    (asset.subtitles || []).forEach((sub) => {
      if (sub.src) {
        player.addRemoteTextTrack(
          {
            kind: 'subtitles',
            label: sub.label,
            srclang: sub.language,
            src: sub.src,
          },
          false
        );
      }
    });

    function refreshTracks() {
      const tracks = player.textTracks();
      if (subtitleSelect) {
        const opts = ['<option value="off">Off</option>'];
        for (let i = 0; i < tracks.length; i += 1) {
          const t = tracks[i];
          if (t.kind === 'subtitles' || t.kind === 'captions') {
            opts.push(`<option value="${i}">${escapeHtml(t.label || t.language || `Track ${i + 1}`)}</option>`);
          }
        }
        subtitleSelect.innerHTML = opts.join('');
      }

      const aTracks = player.audioTracks ? player.audioTracks() : null;
      if (audioSelect && aTracks && aTracks.length > 0) {
        const opts = [];
        for (let i = 0; i < aTracks.length; i += 1) {
          const a = aTracks[i];
          opts.push(`<option value="${i}" ${a.enabled ? 'selected' : ''}>${escapeHtml(a.label || a.language || `Audio ${i + 1}`)}</option>`);
        }
        audioSelect.innerHTML = opts.join('');
      }

      const qLevels = typeof player.qualityLevels === 'function' ? player.qualityLevels() : null;
      if (qualitySelect && qLevels && qLevels.length > 0) {
        const opts = ['<option value="auto">Auto (Adaptive)</option>'];
        for (let i = 0; i < qLevels.length; i += 1) {
          const q = qLevels[i];
          const label = q.height ? `${q.height}p` : `${Math.round((q.bitrate || 0) / 1000)} kbps`;
          opts.push(`<option value="${i}">${escapeHtml(label)}</option>`);
        }
        qualitySelect.innerHTML = opts.join('');
      }
    }

    subtitleSelect?.addEventListener('change', () => {
      const tracks = player.textTracks();
      const val = subtitleSelect.value;
      for (let i = 0; i < tracks.length; i += 1) {
        const t = tracks[i];
        if (t.kind === 'subtitles' || t.kind === 'captions') {
          t.mode = String(i) === val ? 'showing' : 'disabled';
        }
      }
    });

    audioSelect?.addEventListener('change', () => {
      const aTracks = player.audioTracks ? player.audioTracks() : null;
      if (!aTracks) return;
      const idx = Number(audioSelect.value);
      for (let i = 0; i < aTracks.length; i += 1) {
        aTracks[i].enabled = i === idx;
      }
    });

    qualitySelect?.addEventListener('change', () => {
      const qLevels = typeof player.qualityLevels === 'function' ? player.qualityLevels() : null;
      if (!qLevels) return;
      const val = qualitySelect.value;
      for (let i = 0; i < qLevels.length; i += 1) {
        qLevels[i].enabled = val === 'auto' || String(i) === val;
      }
    });

    speedSelect?.addEventListener('change', () => {
      player.playbackRate(Number(speedSelect.value) || 1);
    });

    player.on('loadedmetadata', refreshTracks);

    player.on('waiting', () => {
      if (statusPill) {
        statusPill.className = 'status-pill status-pending';
        statusPill.textContent = 'Buffering...';
      }
    });

    player.on('playing', () => {
      if (statusPill) {
        statusPill.className = 'status-pill status-ready';
        statusPill.textContent = 'Playing HLS';
      }
    });

    player.on('error', () => {
      const err = player.error();
      if (statusPill) {
        statusPill.className = 'status-pill';
        statusPill.style.background = '#7F1D1D';
        statusPill.textContent = 'Playback Error';
      }
      toast(err?.message || 'Unable to load HLS video stream.', 'error');
    });

    // Resume prompt
    const resumeBanner = document.getElementById('resume-banner');
    const resumeBannerText = document.getElementById('resume-banner-text');
    if (resumeSec > 10 && resumeBanner && resumeBannerText) {
      resumeBannerText.textContent = `Continue from ${formatTime(resumeSec)}?`;
      resumeBanner.hidden = false;
      document.getElementById('btn-resume-seek')?.addEventListener('click', () => {
        player.currentTime(resumeSec);
        player.play().catch(() => {});
        resumeBanner.hidden = true;
      });
      document.getElementById('btn-resume-start')?.addEventListener('click', () => {
        player.currentTime(0);
        player.play().catch(() => {});
        resumeBanner.hidden = true;
      });
    }

    // Save progress periodically
    let lastSaved = 0;
    async function persistProgress(force = false) {
      if (!media.tmdbId) return;
      const pos = Math.floor(player.currentTime() || 0);
      const dur = Math.floor(player.duration() || asset.duration || 0);
      if (!force && Math.abs(pos - lastSaved) < 8) return;
      lastSaved = pos;
      try {
        await progress.update({
          tmdbId: media.tmdbId,
          mediaType: media.mediaType,
          title: media.title,
          seasonNumber: media.seasonNumber ?? undefined,
          episodeNumber: media.episodeNumber ?? undefined,
          episodeTitle: media.episodeName ?? undefined,
          positionSec: pos,
          durationSec: dur || null,
        });
      } catch {
        // silent background save
      }
    }

    player.on('timeupdate', () => {
      if (timeReadout) {
        timeReadout.textContent = `${formatTime(player.currentTime())} / ${formatTime(player.duration() || asset.duration || 0)}`;
      }
      persistProgress(false);
    });

    player.on('pause', () => persistProgress(true));
    window.addEventListener('pagehide', () => persistProgress(true));

    // Autoplay next episode countdown
    player.on('ended', () => {
      persistProgress(true);
      if (nextEp && nextEp.authorized) {
        const banner = document.getElementById('next-ep-banner');
        const text = document.getElementById('next-ep-text');
        const nextUrl = `player.html?type=episode&id=${encodeURIComponent(media.tmdbId)}&season=${nextEp.seasonNumber}&episode=${nextEp.episodeNumber}`;
        if (!banner || !text) return;
        let secs = 8;
        banner.hidden = false;
        const updateTxt = () => {
          text.textContent = autoplayNext
            ? `S${nextEp.seasonNumber}E${nextEp.episodeNumber}: ${nextEp.name} starts in ${secs}s`
            : `Next available: S${nextEp.seasonNumber}E${nextEp.episodeNumber}: ${nextEp.name}`;
        };
        updateTxt();

        let timer = null;
        if (autoplayNext) {
          timer = setInterval(() => {
            secs -= 1;
            if (secs <= 0) {
              clearInterval(timer);
              window.location.href = nextUrl;
            } else {
              updateTxt();
            }
          }, 1000);
        }

        document.getElementById('btn-play-next-now')?.addEventListener('click', () => {
          if (timer) clearInterval(timer);
          window.location.href = nextUrl;
        });
        document.getElementById('btn-cancel-next')?.addEventListener('click', () => {
          if (timer) clearInterval(timer);
          banner.hidden = true;
        });
      }
    });
  } catch (err) {
    const detailHref = tmdbId ? `detail.html?type=${mediaType === 'episode' ? 'tv' : mediaType}&id=${tmdbId}` : 'main.html';
    root.innerHTML = emptyStateHtml(
      err.code === 'NO_AUTHORIZED_ASSET' ? 'Internal Playback Unavailable' : 'Playback Authorization Failed',
      err.message,
      `<a href="${detailHref}" class="btn btn-primary">Check Streaming Providers on Details Page</a>`
    );
  }
})();
