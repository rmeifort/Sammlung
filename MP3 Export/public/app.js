// MP3 Export – Single-Page-App (Hash-Routing)
const app = document.getElementById('app');
const topbar = document.getElementById('topbar');

// ---------- Hilfen ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const enc = (s) => encodeURIComponent(s);
const mediaUrl = (folder, file) => `/media/${enc(folder)}/${file.split('/').map(enc).join('/')}`;
const fmtTime = (sec) => {
  sec = Math.round(sec || 0);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};
const fmtDur = (sec) => {
  const min = Math.round((sec || 0) / 60);
  return min >= 60 ? `${Math.floor(min / 60)} Std. ${min % 60} Min.` : `${min} Min.`;
};
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const initials = (name) => (name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || res.statusText), { data });
  return data;
}

function avatar(account, small = false) {
  const fallback = `<div class="initials">${esc(initials(account?.name))}</div>`;
  return `<div class="avatar ${small ? 'small' : ''}">
    <img src="/api/avatar" alt="" onerror="this.outerHTML='${fallback.replace(/'/g, '&#39;').replace(/"/g, '&quot;')}'">
    <span class="badge"><svg class="apple" viewBox="0 0 17 20"><use href="#apple-logo"/></svg></span>
  </div>`;
}

const session = {
  get account() {
    try { return JSON.parse(localStorage.getItem('mp3export.account')); } catch { return null; }
  },
  set account(a) {
    if (a) localStorage.setItem('mp3export.account', JSON.stringify(a));
    else localStorage.removeItem('mp3export.account');
  },
};

// ---------- Router ----------
let cleanup = null;
async function route() {
  if (cleanup) { cleanup(); cleanup = null; }
  const [, page, ...rest] = location.hash.split('/');
  const param = rest.length ? decodeURIComponent(rest.join('/')) : null;
  const acc = session.account;
  if (!acc && page !== 'login') return (location.hash = '#/login');

  topbar.hidden = page === 'login' || !acc;
  const navPage = page === 'playlist' ? 'playlists' : page === 'job' ? 'jobs' : page;
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === navPage));
  if (acc) {
    document.getElementById('accountChip').innerHTML = `${avatar(acc, true)}<span>${esc(acc.name)}</span><button id="logout">Abmelden</button>`;
    document.getElementById('logout').onclick = () => { session.account = null; location.hash = '#/login'; };
  }
  window.scrollTo(0, 0);
  lyricsView.pinned = false;
  lyricsView.show(lyricsView.open); // beim Seitenwechsel ausblenden, auf der Bibliotheksseite wieder zeigen
  try {
    if (page === 'login') await viewLogin();
    else if (page === 'job' && param) await viewJob(param);
    else if (page === 'jobs') await viewJobs();
    else if (page === 'playlist' && param) await viewPlaylistTracks(param);
    else if (page === 'library' && param) await viewPlaylistDetail(param);
    else if (page === 'library') await viewLibrary();
    else if (page === 'settings') await viewSettings();
    else await viewPlaylists();
  } catch (e) {
    app.innerHTML = `<div class="notice warn">${esc(e.message)}</div>`;
  }
}
window.addEventListener('hashchange', route);

// ---------- 1) Login ----------
async function viewLogin() {
  app.innerHTML = '<div class="spinner"></div>';
  const acc = await api('/api/account');
  app.innerHTML = `
    <section class="login">
      <div class="logo"><svg viewBox="0 0 17 20"><use href="#apple-logo"/></svg></div>
      <h1>Mit Apple-Account anmelden</h1>
      <p class="muted">Apple-Music-Playlists als MP3 in OneDrive exportieren</p>
      <div class="account-list">
        <button class="account-tile" id="accountTile">
          ${avatar(acc)}
          <div class="info">
            <strong>${esc(acc.name)}</strong>
            <span>Apple Music · Musik-App auf diesem Mac</span>
            <span>${acc.authorized ? `Zuletzt angemeldet: ${esc(fmtDate(acc.lastLogin))}` : 'Noch nicht freigegeben'}</span>
          </div>
          <span class="btn">${acc.authorized ? 'Anmelden' : 'Zugriff erlauben'}</span>
        </button>
      </div>
      ${acc.authorized ? '' : `<p class="hint">Beim ersten Anmelden fragt macOS einmalig, ob diese App auf „Musik“ zugreifen darf.
        Bitte mit <b>OK</b> bestätigen. Die Playlists stammen aus der Apple-ID, mit der die Musik-App angemeldet ist.</p>`}
      <div class="error" id="loginError"></div>
    </section>`;

  const tile = document.getElementById('accountTile');
  tile.onclick = async () => {
    const err = document.getElementById('loginError');
    err.textContent = '';
    tile.disabled = true;
    tile.querySelector('.btn').textContent = 'Verbinde …';
    try {
      session.account = await api('/api/login', { method: 'POST' });
      location.hash = '#/playlists';
    } catch (e) {
      err.textContent = e.message;
      tile.disabled = false;
      tile.querySelector('.btn').textContent = 'Erneut versuchen';
    }
  };
}

// ---------- Sortierung (für Playlists und Bibliothek) ----------
const byName = (a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base', numeric: true });
// Absteigend nach Datum; Einträge ohne Datum ans Ende, bei Gleichstand alphabetisch.
const byDate = (get) => (a, b) => (get(b) || '').localeCompare(get(a) || '') || byName(a, b);

const PLAYLIST_SORTS = {
  added: { label: 'Neueste', cmp: byDate((p) => p.lastAdded), info: (p) => p.lastAdded && `Neuester Titel ${fmtDay(p.lastAdded)}` },
  played: { label: 'Zuletzt gehört', cmp: byDate((p) => p.lastPlayed), info: (p) => p.lastPlayed && `Gehört ${fmtDay(p.lastPlayed)}` },
  exported: { label: 'Zuletzt exportiert', cmp: byDate((p) => p.exported?.updatedAt), info: (p) => p.exported && `Exportiert ${fmtDay(p.exported.updatedAt)}` },
  name: { label: 'Name A–Z', cmp: byName, fixed: true },
  nameDesc: { label: 'Name Z–A', cmp: (a, b) => byName(b, a), fixed: true },
  count: { label: 'Anzahl Titel', cmp: (a, b) => b.trackCount - a.trackCount || byName(a, b) },
  music: { label: 'Wie in der Musik-App', cmp: (a, b) => a.order - b.order },
};
const LIBRARY_SORTS = {
  updated: { label: 'Zuletzt aktualisiert', cmp: byDate((p) => p.updatedAt) },
  name: { label: 'Name A–Z', cmp: byName, fixed: true },
  nameDesc: { label: 'Name Z–A', cmp: (a, b) => byName(b, a), fixed: true },
  count: { label: 'Anzahl Titel', cmp: (a, b) => b.count - a.count || byName(a, b) },
};
const fmtDay = (iso) => new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Sortier-Auswahl + Umkehr-Schalter; Einstellung wird pro Seite gemerkt. */
function sortControl(key, sorts, fallback, onChange) {
  const saved = JSON.parse(localStorage.getItem(`mp3export.sort.${key}`) || 'null') || {};
  const state = { by: sorts[saved.by] ? saved.by : fallback, reverse: !!saved.reverse };
  const html = `
    <div class="sort">
      <select id="sortBy" aria-label="Sortieren nach">
        ${Object.entries(sorts).map(([k, s]) => `<option value="${k}" ${k === state.by ? 'selected' : ''}>${s.label}</option>`).join('')}
      </select>
      <button class="icon-btn" id="sortDir"></button>
    </div>`;
  const dirLabel = () => {
    const btn = document.getElementById('sortDir');
    btn.hidden = !!sorts[state.by].fixed; // A–Z / Z–A haben ihre Richtung schon im Namen
    btn.textContent = state.reverse ? '↑' : '↓';
    btn.title = state.reverse ? 'Umgekehrte Reihenfolge (klicken zum Zurücksetzen)' : 'Reihenfolge umkehren';
    btn.classList.toggle('active', state.reverse);
  };
  const apply = (list) => {
    const out = [...list].sort(sorts[state.by].cmp);
    return state.reverse && !sorts[state.by].fixed ? out.reverse() : out;
  };
  const bind = () => {
    const save = () => localStorage.setItem(`mp3export.sort.${key}`, JSON.stringify(state));
    document.getElementById('sortBy').onchange = (e) => { state.by = e.target.value; save(); dirLabel(); onChange(); };
    document.getElementById('sortDir').onclick = () => { state.reverse = !state.reverse; save(); dirLabel(); onChange(); };
    dirLabel();
  };
  return { html, apply, bind, state };
}

// ---------- 2) Playlists ----------
async function viewPlaylists() {
  app.innerHTML = '<div class="spinner"></div><p class="empty">Playlists werden aus der Musik-App gelesen …</p>';
  const [playlists, status] = await Promise.all([api('/api/playlists'), api('/api/status')]);
  const toolsMissing = !status.tools.ytdlp || !status.tools.ffmpeg;
  const sort = sortControl('playlists', PLAYLIST_SORTS, 'played', () => render());
  app.innerHTML = `
    <div class="page-head">
      <div><h1>Deine Playlists</h1><p class="muted">${playlists.length} Playlists · Klicke eine Playlist an, um ihre Titel zu sehen, oder wähle über ◯ mehrere zum Export aus</p></div>
      <div class="toolbar">
        ${sort.html}
        <input class="search" id="search" placeholder="Playlist suchen …" type="search">
      </div>
    </div>
    ${toolsMissing ? '<div class="notice warn">yt-dlp oder ffmpeg fehlt. Bitte im Terminal ausführen: <code>brew install yt-dlp ffmpeg</code></div>' : ''}
    <div class="grid" id="grid"></div>`;
  const grid = document.getElementById('grid');
  const search = document.getElementById('search');

  // Mehrfachauswahl: Kreis oben links auf dem Cover. Sobald etwas ausgewählt ist,
  // schaltet ein Klick auf eine Kachel die Auswahl um (statt die Titel zu öffnen).
  const selected = new Set();
  const bar = document.createElement('div');
  bar.className = 'select-bar';
  bar.hidden = true;
  document.body.appendChild(bar);
  cleanup = () => bar.remove();

  const visible = () => {
    const q = search.value.toLowerCase();
    return sort.apply(playlists.filter((p) => p.name.toLowerCase().includes(q)));
  };
  const toggle = (id) => {
    const p = playlists.find((x) => x.id === id);
    if (!p?.trackCount) return;
    selected.has(id) ? selected.delete(id) : selected.add(id);
    render();
  };
  const renderBar = () => {
    bar.hidden = selected.size === 0;
    if (!selected.size) return;
    const chosen = playlists.filter((p) => selected.has(p.id));
    const titles = chosen.reduce((s, p) => s + p.trackCount, 0);
    bar.innerHTML = `
      <span><b>${selected.size}</b> ${selected.size === 1 ? 'Playlist' : 'Playlists'} ausgewählt · ${titles} Titel</span>
      <button class="btn secondary small" data-b="all">Alle sichtbaren</button>
      <button class="btn secondary small" data-b="none">Auswahl aufheben</button>
      <button class="btn" data-b="go">⤓ ${selected.size === 1 ? 'Exportieren' : `${selected.size} Playlists exportieren`}</button>`;
    bar.querySelector('[data-b=all]').onclick = () => {
      visible().forEach((p) => p.trackCount && selected.add(p.id));
      render();
    };
    bar.querySelector('[data-b=none]').onclick = () => {
      selected.clear();
      render();
    };
    bar.querySelector('[data-b=go]').onclick = async (ev) => {
      ev.target.disabled = true;
      // in der angezeigten Reihenfolge einreihen
      const order = visible().filter((p) => selected.has(p.id));
      const rest = chosen.filter((p) => !order.includes(p));
      await api('/api/jobs/batch', {
        method: 'POST',
        body: { playlists: [...order, ...rest].map((p) => ({ id: p.id, name: p.name })), account: session.account },
      });
      jobsTab.refresh();
      location.hash = '#/jobs';
    };
  };

  const render = () => {
    const info = PLAYLIST_SORTS[sort.state.by].info;
    const list = visible();
    grid.classList.toggle('selecting', selected.size > 0);
    grid.innerHTML = list.length ? list.map((p) => `
      <button class="pl-card ${selected.has(p.id) ? 'selected' : ''}" data-id="${p.id}">
        <div class="cover">♫
          <img loading="lazy" src="/api/playlists/${p.id}/cover" alt="" onerror="this.remove()">
          ${p.trackCount ? `<span class="sel" role="checkbox" aria-checked="${selected.has(p.id)}" title="Für den Export auswählen">${selected.has(p.id) ? '✓' : ''}</span>` : ''}
          ${p.exported ? `<span class="tag">✓ ${p.exported.downloaded}/${p.trackCount} exportiert</span>` : ''}
        </div>
        <strong title="${esc(p.name)}">${p.favorited ? '<span class="star" title="Favorit">★</span> ' : ''}${esc(p.name)}</strong>
        <span>${p.trackCount} Titel · ${fmtDur(p.duration)}${p.subscribed ? ' · Abonniert' : ''}${p.smart ? ' · intelligent' : ''}</span>
        ${info ? `<span>${esc(info(p) || '–')}</span>` : ''}
      </button>`).join('') : '<p class="empty">Keine Playlists gefunden.</p>';
    grid.querySelectorAll('.pl-card').forEach((card) => {
      card.onclick = (ev) => {
        if (ev.target.closest('.sel') || selected.size) return toggle(card.dataset.id);
        location.hash = `#/playlist/${card.dataset.id}`;
      };
    });
    renderBar();
  };
  search.oninput = render;
  sort.bind();
  render();
}

// ---------- 2b) Titel einer Playlist (vor dem Herunterladen) ----------
async function viewPlaylistTracks(id) {
  app.innerHTML = '<div class="spinner"></div><p class="empty">Titel werden aus der Musik-App gelesen …</p>';
  const pl = await api(`/api/playlists/${id}`);
  const newCount = pl.tracks.filter((t) => t.state === 'new').length;
  const haveCount = pl.tracks.length - newCount;

  let action;
  if (!pl.trackCount) action = '<button class="btn" disabled>Playlist ist leer</button>';
  else if (!pl.exported) action = `<button class="btn" id="dlBtn">⤓ Herunterladen (${pl.trackCount} Titel)</button>`;
  else if (newCount || pl.removed.length) {
    const parts = [newCount && `${newCount} neu`, pl.removed.length && `${pl.removed.length} entfernen`].filter(Boolean).join(', ');
    action = `<button class="btn" id="dlBtn">⟳ Abgleichen (${parts})</button>`;
  } else action = '<button class="btn secondary" id="dlBtn">✓ Aktuell – erneut abgleichen</button>';

  app.innerHTML = `
    <p><a href="#/playlists">‹ Alle Playlists</a></p>
    <div class="lib-head">
      <div class="cover">♫<img src="/api/playlists/${pl.id}/cover" alt="" onerror="this.remove()"></div>
      <div>
        <p class="muted">${pl.subscribed ? 'Abonnierte Playlist' : 'Playlist'}${pl.favorited ? ' · <span class="star">★</span> Favorit' : ''}</p>
        <h1>${esc(pl.name)}</h1>
        <p class="muted">${pl.trackCount} Titel · ${fmtDur(pl.duration)}${pl.lastPlayed ? ` · gehört ${fmtDay(pl.lastPlayed)}` : ''}</p>
        <p class="muted">${pl.exported
          ? `Exportiert am ${esc(fmtDate(pl.exported.updatedAt))}: <b>${haveCount}</b> vorhanden · <b>${newCount}</b> neu · <b>${pl.removed.length}</b> würden entfernt`
          : 'Noch nicht heruntergeladen'}</p>
        <div class="actions">
          ${action}
          ${pl.exported ? `<a class="btn secondary" href="#/library/${enc(pl.exported.folder)}">In der Bibliothek öffnen</a>` : ''}
        </div>
      </div>
    </div>
    ${pl.removed.length ? `<div class="notice warn">Nicht mehr in der Playlist – werden beim Abgleich gelöscht: ${pl.removed.map((t) => esc(`${t.artist} – ${t.title}`)).join(', ')}</div>` : ''}
    <div class="toolbar list-tools">
      <input class="search" id="trackSearch" type="search" placeholder="Titel, Interpret oder Album suchen …">
      ${pl.exported && newCount ? `<label class="check"><input type="checkbox" id="onlyNew"> Nur neue Titel (${newCount})</label>` : ''}
    </div>
    <div class="list" id="plTracks"></div>`;

  const list = document.getElementById('plTracks');
  const search = document.getElementById('trackSearch');
  const onlyNew = document.getElementById('onlyNew');
  const render = () => {
    const q = search.value.trim().toLowerCase();
    const rows = pl.tracks
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => (!onlyNew?.checked || t.state === 'new') && (!q || `${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(q)));
    list.innerHTML = rows.length ? rows.map(({ t, i }) => `
      <div class="row track preview-row">
        <span class="num">${i + 1}</span>
        <img class="thumb" loading="lazy" src="${t.coverUrl}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'thumb',textContent:'♪'}))">
        <div class="t"><strong>${t.uncertain ? '<span class="warn-badge" title="Unsicherer YouTube-Treffer">⚠️</span> ' : ''}${esc(t.title)}</strong><span>${esc(t.artist)}</span></div>
        <div class="album">${esc(t.album)}${t.year ? ` · ${t.year}` : ''}</div>
        <div class="dur">${fmtTime(t.duration)}</div>
        <div>${pl.exported ? (t.state === 'have' ? '<span class="state have">✓ vorhanden</span>' : '<span class="state new">neu</span>') : ''}</div>
      </div>`).join('') : '<p class="empty">Keine passenden Titel.</p>';
  };
  search.oninput = render;
  if (onlyNew) onlyNew.onchange = render;
  render();

  const dl = document.getElementById('dlBtn');
  if (dl) dl.onclick = () => startDownload(pl, false);
}

async function startDownload(pl, ask = true) {
  if (!pl.trackCount) return alert('Diese Playlist enthält keine Titel.');
  const text = pl.exported
    ? `„${pl.name}“ wurde bereits exportiert (${fmtDate(pl.exported.updatedAt)}).\n\nJetzt abgleichen? Entfernte Titel werden gelöscht, neue Titel heruntergeladen.`
    : `„${pl.name}“ mit ${pl.trackCount} Titeln von YouTube als MP3 herunterladen?`;
  if (ask && !confirm(text)) return;
  const job = await api('/api/jobs', { method: 'POST', body: { playlistId: pl.id, playlistName: pl.name, account: session.account } });
  location.hash = `#/job/${job.id}`;
}

// ---------- 3) Fortschritt ----------
const STATUS = {
  waiting: 'Wartet',
  search: 'Suche auf YouTube …',
  download: 'Lädt herunter',
  reuse: 'Aus anderer Playlist übernehmen',
  normalize: 'Lautstärke messen',
  encode: 'MP3 kodieren',
  done: '✓ Fertig',
  error: '✕ Fehler',
  cancelled: 'Abgebrochen',
};
const ACTIVE = ['search', 'download', 'normalize', 'encode', 'reuse'];
const PHASE = { queued: '⏳ In der Warteschlange', paused: '⏸ Angehalten', prepare: 'Vorbereitung', diff: 'Abgleich', retag: 'Tags aktualisieren', artwork: 'Cover', download: 'Download', finished: 'Fertig', cancelled: 'Abgebrochen', error: 'Fehler' };

async function viewJob(id) {
  let stopped = false;
  cleanup = () => (stopped = true);
  app.innerHTML = '<div class="spinner"></div>';
  let built = false;

  // Knöpfe je nach Zustand: Anhalten / Fortsetzen / Abbrechen / Neu starten
  let controlsKey = '';
  const control = (action) => api(`/api/jobs/${id}/${action}`, { method: 'POST' }).then(() => { controlsKey = ''; tick(); });
  const renderControls = (job) => {
    const state = job.finishedAt ? (job.phase === 'finished' ? 'done' : 'stopped') : job.phase === 'queued' ? 'queued' : job.paused ? 'paused' : 'running';
    if (state === controlsKey) return;
    controlsKey = state;
    const box = document.getElementById('jobControls');
    box.innerHTML = {
      running: '<button class="btn secondary" data-a="pause">⏸ Anhalten</button><button class="btn secondary danger-outline" data-a="cancel">Abbrechen</button>',
      paused: '<button class="btn" data-a="resume">▶ Fortsetzen</button><button class="btn secondary danger-outline" data-a="cancel">Abbrechen</button>',
      queued: '<a class="btn secondary" href="#/jobs">Warteschlange ansehen</a><button class="btn secondary danger-outline" data-a="cancel">Aus Warteschlange entfernen</button>',
      stopped: '<button class="btn" data-a="restart">↻ Neu starten</button>',
      done: '',
    }[state];
    box.querySelectorAll('[data-a]').forEach((b) => {
      b.onclick = async () => {
        const a = b.dataset.a;
        if (a === 'cancel' && state !== 'queued' && !confirm('Export abbrechen? Bereits geladene Titel bleiben erhalten.')) return;
        if (a === 'restart') {
          // Neuer Abgleich: bereits geladene Titel werden übersprungen
          const next = await api('/api/jobs', { method: 'POST', body: { playlistId: job.playlistId, playlistName: job.playlistName, account: session.account } });
          location.hash = `#/job/${next.id}`;
          return;
        }
        b.disabled = true;
        control(a);
      };
    });
  };

  const tick = async () => {
    if (stopped) return;
    let job;
    try {
      job = await api(`/api/jobs/${id}`);
    } catch (e) {
      app.innerHTML = `<div class="notice warn">${esc(e.message)} – der Server wurde evtl. neu gestartet.</div><a class="btn" href="#/playlists">Zu den Playlists</a>`;
      return;
    }
    const pct = Math.round((job.progress || 0) * 100);
    const done = job.items.filter((i) => i.status === 'done').length;
    const failed = job.items.filter((i) => i.status === 'error').length;

    if (!built) {
      built = true;
      app.innerHTML = `
        <div class="job-head">
          <div class="cover">♫<img src="/api/playlists/${job.playlistId}/cover" alt="" onerror="this.remove()"></div>
          <div style="flex:1">
            <p class="muted" id="jobPhase"></p>
            <h1 id="jobTitle"></h1>
            <p class="muted" id="jobFolder"></p>
          </div>
          <div class="job-controls" id="jobControls"></div>
        </div>
        <div class="progress-line"><span id="jobMsg"></span><strong id="jobPct"></strong></div>
        <div class="bar"><div id="jobBar" style="width:0"></div></div>
        <div class="stats" id="jobStats"></div>
        <div id="noticeBox"></div>
        <div id="removedBox"></div>
        <div class="list" id="jobItems"></div>`;
    }
    renderControls(job);
    document.getElementById('jobPhase').textContent = PHASE[job.phase] || job.phase;
    document.getElementById('jobTitle').textContent = job.playlistName || 'Playlist';
    document.getElementById('jobFolder').textContent = job.folder ? `OneDrive › Musik › MP3 Export › ${job.folder}` : '';
    document.getElementById('jobMsg').textContent = job.message;
    document.getElementById('jobPct').textContent = `${pct} %`;
    document.getElementById('jobBar').style.width = `${pct}%`;
    document.getElementById('jobStats').innerHTML = `
      <span><b>${job.total}</b> Titel in der Playlist</span>
      <span><b>${done}</b> / ${job.items.length} neu geladen</span>
      <span><b>${job.kept}</b> bereits vorhanden</span>
      <span><b>${job.removed.length}</b> entfernt</span>
      ${job.retagged ? `<span><b>${job.retagged}</b> Tags aktualisiert</span>` : ''}
      ${failed ? `<span style="color:var(--err)"><b>${failed}</b> fehlgeschlagen</span>` : ''}`;
    document.getElementById('noticeBox').innerHTML = job.notice ? `<div class="notice warn">${esc(job.notice)}</div>` : '';
    document.getElementById('removedBox').innerHTML = job.removed.length
      ? `<div class="notice">Gelöscht, weil nicht mehr in der Playlist: ${job.removed.map((r) => esc(`${r.artist} – ${r.title}`)).join(', ')}</div>` : '';
    document.getElementById('jobItems').innerHTML = job.items.length ? job.items.map((it) => `
      <div class="row">
        <div class="thumb">♪</div>
        <div class="t"><strong>${esc(it.title)}</strong><span>${esc(it.artist)}${it.reusedFrom ? ` · ♻︎ aus „${esc(it.reusedFrom)}“` : it.youtubeTitle ? ` · YouTube: ${esc(it.youtubeTitle)}` : ''}</span></div>
        <div class="status ${it.status}">
          <span title="${esc(it.error || '')}">${STATUS[it.status] || it.status}${it.status === 'download' ? ` ${Math.round((it.progress / 0.6) * 100)} %` : ''}${it.uncertain ? ' <span class="warn-badge" title="Unsicherer Treffer – bitte in der Bibliothek prüfen">⚠️</span>' : ''}</span>
          ${ACTIVE.includes(it.status) ? `<div class="bar small"><div style="width:${Math.round(it.progress * 100)}%"></div></div>` : ''}
          ${it.error ? `<span>${esc(it.error.slice(0, 80))}</span>` : ''}
        </div>
      </div>`).join('') : '';

    if (job.finishedAt) {
      if (job.phase === 'finished' && job.folder) {
        sessionStorage.setItem('mp3export.lastJob', JSON.stringify({ folder: job.folder, message: job.message, removed: job.removed, failed: job.items.filter((i) => i.status === 'error') }));
        setTimeout(() => !stopped && (location.hash = `#/library/${enc(job.folder)}`), 1500);
      } else {
        app.insertAdjacentHTML('beforeend', `<p style="margin-top:20px"><a class="btn" href="#/playlists">Zurück zu den Playlists</a> ${job.folder ? `<a class="btn secondary" href="#/library/${enc(job.folder)}">Bisher geladene Titel</a>` : ''}</p>`);
      }
      return;
    }
    setTimeout(tick, 700);
  };
  tick();
}

// ---------- 3b) Reiter "Downloads": alle Exporte seit Serverstart ----------
const jobsTab = {
  el: document.getElementById('jobsTab'),
  badge: document.getElementById('jobsBadge'),
  async refresh() {
    if (!session.account) return;
    try {
      const list = await api('/api/jobs');
      const running = list.filter((j) => !j.finishedAt && j.phase !== 'queued');
      const waiting = list.filter((j) => !j.finishedAt && j.phase === 'queued').length;
      this.el.hidden = list.length === 0;
      // Genau ein Export und keine Warteschlange -> Reiter führt direkt zu dessen Fortschrittsseite
      this.el.href = running.length === 1 && !waiting ? `#/job/${running[0].id}` : '#/jobs';
      if (running.length || waiting) {
        const pct = running.length ? Math.round((running.reduce((s, j) => s + j.progress, 0) / running.length) * 100) : 0;
        const allPaused = running.length && running.every((j) => j.paused);
        this.badge.textContent = (allPaused ? '⏸ ' : '') + `${pct} %` + (waiting ? ` · +${waiting}` : '');
        this.badge.title = waiting ? `${waiting} weitere Playlist(s) in der Warteschlange` : '';
        this.badge.className = allPaused ? 'tab-badge paused' : 'tab-badge running';
      } else {
        this.badge.textContent = list.some((j) => j.failed) ? '!' : '✓';
        this.badge.className = 'tab-badge';
      }
    } catch {
      /* Server kurz nicht erreichbar */
    }
  },
};
setInterval(() => jobsTab.refresh(), 2000);
jobsTab.refresh();

async function viewJobs() {
  let stopped = false;
  cleanup = () => (stopped = true);
  app.innerHTML = '<div class="page-head"><div><h1>Downloads</h1><p class="muted">Alle Exporte seit dem letzten Start der App</p></div></div><div id="jobList"><div class="spinner"></div></div>';
  const row = (j) => {
    const queued = !j.finishedAt && j.phase === 'queued';
    const pct = Math.round(j.progress * 100);
    let status;
    if (queued) status = `<span>⏳ ${j.queuePosition === 1 ? 'Als Nächstes' : `Position ${j.queuePosition}`}</span>`;
    else if (j.finishedAt) status = `<span>${PHASE[j.phase] || j.phase} · ${j.done}/${j.total}</span><span>${esc(fmtDate(j.finishedAt))}</span>`;
    else status = `<span>${j.paused ? '⏸ Angehalten · ' : ''}${pct} % · ${j.done}/${j.total}</span><div class="bar small"><div style="width:${pct}%"></div></div>`;
    return `
      <a class="row job-row ${queued ? 'queued' : ''}" href="#/job/${j.id}">
        <div class="thumb-wrap"><img class="thumb" src="/api/playlists/${j.playlistId}/cover" alt="" onerror="this.remove()"></div>
        <div class="t">
          <strong>${esc(j.playlistName || 'Playlist')}</strong>
          <span>${esc(queued ? 'Wartet, bis die vorherigen Exporte fertig sind' : j.message)}</span>
        </div>
        <div class="status ${j.finishedAt ? (j.failed || j.phase === 'error' ? 'error' : j.phase === 'finished' ? 'done' : '') : ''}">${status}</div>
        ${queued ? `<button class="icon-btn unqueue" data-id="${j.id}" title="Aus der Warteschlange entfernen">✕</button>` : '<span></span>'}
      </a>`;
  };
  const section = (title, items, extra = '') =>
    items.length ? `<div class="job-section"><h2>${title} <span class="muted">(${items.length})</span>${extra}</h2><div class="list">${items.map(row).join('')}</div></div>` : '';

  const tick = async () => {
    if (stopped) return;
    const list = await api('/api/jobs').catch(() => []);
    const box = document.getElementById('jobList');
    if (!box) return;
    const active = list.filter((j) => !j.finishedAt && j.phase !== 'queued');
    const queued = list.filter((j) => !j.finishedAt && j.phase === 'queued');
    const done = list.filter((j) => j.finishedAt);
    box.innerHTML = list.length
      ? section('Läuft', active) +
        section('Warteschlange', queued, queued.length > 1 ? '<button class="btn secondary small" id="clearQueue">Alle entfernen</button>' : '') +
        section('Abgeschlossen', done)
      : '<p class="empty">Noch keine Exporte gestartet. <a href="#/playlists">Playlist auswählen</a></p>';
    box.querySelectorAll('.unqueue').forEach((b) => {
      b.onclick = async (ev) => {
        ev.preventDefault();
        await api(`/api/jobs/${b.dataset.id}/cancel`, { method: 'POST' });
        tick();
      };
    });
    const clear = document.getElementById('clearQueue');
    if (clear) clear.onclick = async () => {
      if (!confirm(`${queued.length} wartende Exporte aus der Warteschlange entfernen?`)) return;
      for (const j of queued) await api(`/api/jobs/${j.id}/cancel`, { method: 'POST' });
      tick();
    };
    if (list.some((j) => !j.finishedAt)) setTimeout(tick, 1000);
  };
  tick();
}

// ---------- 4) Bibliothek ----------
async function viewLibrary() {
  app.innerHTML = '<div class="spinner"></div>';
  const [list, status] = await Promise.all([api('/api/library'), api('/api/status')]);
  const sort = sortControl('library', LIBRARY_SORTS, 'updated', () => render());
  app.innerHTML = `
    <div class="page-head">
      <div><h1>Heruntergeladene Playlists</h1><p class="muted">${esc(status.exportDir)}</p></div>
      <div class="toolbar">
        ${list.length ? sort.html : ''}
        <button class="btn secondary" id="openRoot">Ordner im Finder öffnen</button>
      </div>
    </div>
    ${list.length ? '<div class="grid" id="grid"></div>' : '<p class="empty">Noch keine Playlists heruntergeladen. <a href="#/playlists">Jetzt eine auswählen</a>.</p>'}`;
  const render = () => {
    document.getElementById('grid').innerHTML = sort.apply(list).map((p) => `
      <a class="pl-card" href="#/library/${enc(p.folder)}">
        <div class="cover">♫${p.cover ? `<img loading="lazy" src="${mediaUrl(p.folder, p.cover)}" alt="">` : ''}
          <button class="card-delete" data-folder="${esc(p.folder)}" title="Playlist löschen">🗑</button>
        </div>
        <strong>${esc(p.name)}</strong>
        <span>${p.count} Titel · ${esc(fmtDate(p.updatedAt))}${p.failed ? ` · ${p.failed} fehlgeschlagen` : ''}</span>
        ${p.uncertain ? `<span class="warn-text">⚠️ ${p.uncertain} unsichere Treffer</span>` : ''}
      </a>`).join('');
    document.querySelectorAll('.card-delete').forEach((btn) => {
      btn.onclick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const p = list.find((x) => x.folder === btn.dataset.folder);
        deletePlaylist(p.folder, p.name, p.count, () => viewLibrary());
      };
    });
  };
  if (list.length) {
    sort.bind();
    render();
  }
  document.getElementById('openRoot').onclick = () => api('/api/reveal', { method: 'POST', body: {} });
}

async function viewPlaylistDetail(folder) {
  app.innerHTML = '<div class="spinner"></div>';
  const pl = await api(`/api/library/${enc(folder)}`);
  let summary = null;
  try {
    summary = JSON.parse(sessionStorage.getItem('mp3export.lastJob'));
    if (summary?.folder !== folder) summary = null;
    else sessionStorage.removeItem('mp3export.lastJob');
  } catch {}
  const total = pl.tracks.reduce((s, t) => s + (t.duration || 0), 0);
  const isFlagged = (t) => t.uncertain && !t.verified;
  let onlyFlagged = false;
  const flagTitle = (t) =>
    t.durationDiff == null
      ? 'Länge des YouTube-Videos unbekannt'
      : `YouTube-Video ist ${Math.abs(t.durationDiff)} s ${t.durationDiff > 0 ? 'länger' : 'kürzer'} als der Apple-Music-Titel`;

  app.innerHTML = `
    ${summary ? `<div class="notice" id="jobSummary">✓ <span id="summaryMsg">${esc(summary.message)}</span>
      ${summary.removed.length ? `<br>Entfernt: ${summary.removed.map((r) => esc(`${r.artist} – ${r.title}`)).join(', ')}` : ''}
      ${summary.failed.length ? `<br>Nicht gefunden: ${summary.failed.map((r) => esc(`${r.artist} – ${r.title}`)).join(', ')}` : ''}</div>` : ''}
    <div class="lib-head">
      <div class="cover">♫${pl.cover ? `<img src="${mediaUrl(folder, pl.cover)}" alt="">` : ''}</div>
      <div>
        <p class="muted">Playlist · MP3 320 kbit/s · <span title="Playlist-Datei für Autoradio, VLC usw.">📄 ${esc(folder)}.m3u8</span></p>
        <h1>${esc(pl.name)}</h1>
        <p class="muted">${pl.tracks.length} Titel · ${fmtDur(total)} · aktualisiert ${esc(fmtDate(pl.updatedAt))}</p>
        <div class="actions">
          <button class="btn" id="playAll">▶ Abspielen</button>
          <button class="btn secondary" id="openFolder">Im Finder öffnen</button>
          <button class="btn secondary" id="resync">Mit Apple Music abgleichen</button>
          <button class="btn secondary danger-outline" id="deletePl">🗑 Löschen</button>
        </div>
      </div>
    </div>
    ${pl.failed?.length ? `<div class="notice warn">${pl.failed.length} Titel konnten nicht geladen werden und werden beim nächsten Abgleich erneut versucht: ${pl.failed.map((f) => esc(`${f.artist} – ${f.title}`)).join(', ')}</div>` : ''}
    <div id="flagBar"></div>
    <div class="list" id="trackList"></div>`;

  const tracks = pl.tracks.map((t) => ({
    ...t,
    folder,
    src: mediaUrl(folder, t.file) + `?v=${enc(t.downloadedAt || '')}`, // neue Version nach Austausch nicht aus dem Cache
    coverUrl: t.cover ? mediaUrl(folder, t.cover) : '',
  }));
  const renderTracks = () => {
    document.getElementById('trackList').innerHTML = tracks.map((t, i) => (onlyFlagged && !isFlagged(t) ? '' : `
      <div class="row track" data-i="${i}">
        <span class="num">${i + 1}</span>
        <div class="thumb-wrap">
          ${t.cover ? `<img class="thumb" loading="lazy" src="${t.coverUrl}" alt="">` : '<div class="thumb">♪</div>'}
          <button class="play" title="Abspielen">▶</button>
        </div>
        <div class="t">
          <strong>${isFlagged(t) ? `<span class="warn-badge" title="${esc(flagTitle(t))}">⚠️</span> ` : ''}${esc(t.title)}</strong>
          <span>${esc(t.artist)}${t.youtubeTitle ? ` · <span title="YouTube-Quelle">▸ ${esc(t.youtubeTitle)}</span>` : ''}</span>
        </div>
        <div class="album">${esc(t.album)}</div>
        <div class="dur">${fmtTime(t.duration)}</div>
        <div class="tools">
          ${isFlagged(t) ? `<button class="btn small confirm" title="Treffer anhören und bestätigen, dass er so bleiben soll">✓ Passt</button>
          <button class="btn secondary small match-flag" title="Andere YouTube-Treffer anzeigen und austauschen">Austauschen</button>` : ''}
          <button class="icon-btn match" title="YouTube-Treffer prüfen / austauschen">🔁</button>
          <a class="icon-btn" href="${t.src}" target="_blank" title="MP3-Datei öffnen: ${esc(t.file)}">⤓</a>
          <button class="icon-btn reveal" title="Im Finder zeigen">📁</button>
        </div>
      </div>`)).join('');
    app.querySelectorAll('.track').forEach((row) => {
      const i = Number(row.dataset.i);
      row.querySelector('.play').onclick = () => player.play(tracks, i);
      row.ondblclick = () => player.play(tracks, i);
      const openMatch = () => openMatchDialog(folder, tracks[i], () => viewPlaylistDetail(folder));
      row.querySelector('.match').onclick = openMatch;
      const swap = row.querySelector('.match-flag');
      if (swap) swap.onclick = openMatch;
      const confirmBtn = row.querySelector('.confirm');
      if (confirmBtn) confirmBtn.onclick = async () => {
        confirmBtn.disabled = true;
        try {
          await api(`/api/library/${enc(folder)}/tracks/${tracks[i].id}/verify`, { method: 'POST', body: { verified: true } });
          tracks[i].verified = true;
          renderFlagBar();
          renderTracks();
        } catch (e) {
          confirmBtn.disabled = false;
          alert(e.message);
        }
      };
      row.querySelector('.reveal').onclick = () => api('/api/reveal', { method: 'POST', body: { folder, file: tracks[i].file } }).catch((e) => alert(e.message));
    });
    player.highlight();
  };
  // Hinweis auf unsichere Treffer: verschwindet, sobald alle bestätigt oder ausgetauscht sind
  const renderFlagBar = () => {
    const flagged = tracks.filter(isFlagged).length;
    const bar = document.getElementById('flagBar');
    if (!flagged) onlyFlagged = false;
    bar.innerHTML = flagged ? `<div class="notice warn flag-bar">
        <span>⚠️ <b>${flagged}</b> unsichere${flagged === 1 ? 'r' : ''} YouTube-Treffer – Länge oder Titel weichen vom Original ab.
          Bitte anhören, dann mit <b>✓ Passt</b> bestätigen oder <b>austauschen</b>.</span>
        <button class="btn secondary" id="filterFlagged">${onlyFlagged ? 'Alle Titel zeigen' : 'Nur diese zeigen'}</button>
      </div>` : '';
    const btn = document.getElementById('filterFlagged');
    if (btn) btn.onclick = () => { onlyFlagged = !onlyFlagged; renderFlagBar(); renderTracks(); };
    const msg = document.getElementById('summaryMsg');
    if (msg) msg.textContent = msg.textContent.replace(/, \d+ unsichere Treffer zum Prüfen/, flagged ? `, ${flagged} unsichere Treffer zum Prüfen` : '');
  };
  renderFlagBar();
  renderTracks();
  document.getElementById('playAll').onclick = () => tracks.length && player.play(tracks, 0);
  document.getElementById('openFolder').onclick = () => api('/api/reveal', { method: 'POST', body: { folder } });
  document.getElementById('resync').onclick = async () => {
    const job = await api('/api/jobs', { method: 'POST', body: { playlistId: pl.playlistId, playlistName: pl.name, account: session.account } });
    location.hash = `#/job/${job.id}`;
  };
  document.getElementById('deletePl').onclick = () =>
    deletePlaylist(folder, pl.name, pl.tracks.length, () => (location.hash = '#/library'));
}

/** Exportierte Playlist löschen (Ordner wandert in den Papierkorb). */
async function deletePlaylist(folder, name, count, onDone) {
  const ok = confirm(
    `Playlist „${name}“ löschen?\n\nDer Ordner mit ${count} MP3s wird gelöscht. Wiederherstellen kannst du ihn ` +
      `über den Papierkorb (bzw. bei OneDrive 30 Tage lang über den OneDrive-Papierkorb). Die Playlist in Apple Music bleibt unverändert.`,
  );
  if (!ok) return;
  try {
    if (player.queue[player.index]?.src?.startsWith(`/media/${enc(folder)}/`)) {
      player.el.pause();
      player.el.removeAttribute('src');
      document.getElementById('player').hidden = true;
    }
    await api(`/api/library/${enc(folder)}`, { method: 'DELETE' });
    onDone();
  } catch (e) {
    alert(e.message);
  }
}

// ---------- Dialog: YouTube-Treffer prüfen / austauschen ----------
function openMatchDialog(folder, track, onChanged) {
  const base = `/api/library/${enc(folder)}/tracks/${track.id}`;
  const dlg = document.createElement('dialog');
  dlg.className = 'match-dialog';
  dlg.innerHTML = `
    <div class="dlg-head">
      <div>
        <h2>${esc(track.title)}</h2>
        <p class="muted">${esc(track.artist)} · Original ${fmtTime(track.duration)}</p>
      </div>
      <button class="icon-btn" data-close title="Schließen">✕</button>
    </div>
    <div class="preview" id="preview"><p class="muted">Wähle „Anhören“, um ein Video hier abzuspielen.</p></div>
    <div id="cands"><div class="spinner"></div><p class="empty">Suche Alternativen auf YouTube …</p></div>
    <form class="url-form" id="urlForm">
      <input name="video" placeholder="Oder eigene YouTube-Adresse einfügen …" required>
      <button class="btn secondary" type="submit">Verwenden</button>
    </form>
    <div class="dlg-foot">
      <span class="error" id="dlgError"></span>
      ${track.uncertain && !track.verified ? '<button class="btn secondary" id="verifyBtn">✓ Aktueller Treffer passt</button>' : ''}
    </div>`;
  document.body.appendChild(dlg);
  const close = () => { dlg.close(); dlg.remove(); };
  dlg.querySelector('[data-close]').onclick = close;
  dlg.addEventListener('cancel', close);
  dlg.showModal();
  player.el.pause();

  const err = dlg.querySelector('#dlgError');
  const busy = (on, text = '') => {
    dlg.querySelectorAll('button, input').forEach((b) => !b.hasAttribute('data-close') && (b.disabled = on));
    err.style.color = on ? 'var(--muted)' : '';
    err.textContent = text;
  };
  const use = async (video) => {
    busy(true, 'Lade und kodiere neues Video … (dauert etwa 10–30 s)');
    try {
      await api(`${base}/replace`, { method: 'POST', body: { video } });
      close();
      onChanged();
    } catch (e) {
      busy(false, e.message);
    }
  };

  dlg.querySelector('#urlForm').onsubmit = (ev) => {
    ev.preventDefault();
    use(new FormData(ev.target).get('video'));
  };
  const verifyBtn = dlg.querySelector('#verifyBtn');
  if (verifyBtn) verifyBtn.onclick = async () => {
    busy(true);
    try {
      await api(`${base}/verify`, { method: 'POST', body: { verified: true } });
      close();
      onChanged();
    } catch (e) {
      busy(false, e.message);
    }
  };

  api(`${base}/candidates`).then(({ candidates }) => {
    const box = dlg.querySelector('#cands');
    box.innerHTML = `<div class="cand-list">${candidates.map((c) => `
      <div class="cand ${c.current ? 'current' : ''}" data-id="${c.id}">
        <img src="https://i.ytimg.com/vi/${c.id}/mqdefault.jpg" alt="" loading="lazy">
        <div class="t">
          <strong>${esc(c.title)}</strong>
          <span>${esc(c.channel)} · ${c.duration ? fmtTime(c.duration) : '?'}
            ${c.diff == null ? '' : `<b class="${c.uncertain ? 'warn-text' : 'ok-text'}">(${c.diff > 0 ? '+' : ''}${c.diff} s)</b>`}
            ${c.flags.length ? `<b class="warn-text">${esc(c.flags.join(', '))}</b>` : ''}</span>
        </div>
        <div class="cand-actions">
          ${c.current ? '<span class="tag-current">aktuell</span>' : ''}
          <button class="btn secondary small" data-preview>▶ Anhören</button>
          ${c.current ? '' : '<button class="btn small" data-use>Verwenden</button>'}
        </div>
      </div>`).join('')}</div>`;
    box.querySelectorAll('.cand').forEach((el) => {
      el.querySelector('[data-preview]').onclick = () => {
        dlg.querySelector('#preview').innerHTML =
          `<iframe src="https://www.youtube-nocookie.com/embed/${el.dataset.id}?autoplay=1" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
      };
      el.querySelector('[data-use]')?.addEventListener('click', () => use(el.dataset.id));
    });
  }).catch((e) => {
    dlg.querySelector('#cands').innerHTML = `<p class="error">${esc(e.message)}</p>`;
  });
}

// ---------- 5) Einstellungen ----------
async function viewSettings() {
  app.innerHTML = '<div class="spinner"></div>';
  const s = await api('/api/settings');
  const status = await api('/api/status');
  const names = { chrome: 'Google Chrome', safari: 'Safari', firefox: 'Firefox', edge: 'Microsoft Edge', brave: 'Brave' };
  app.innerHTML = `
    <div class="page-head"><div><h1>Einstellungen</h1><p class="muted">Gelten für alle künftigen Downloads</p></div></div>
    <form class="settings" id="settingsForm">
      <section>
        <h2>Lautstärke</h2>
        <label class="check"><input type="checkbox" name="normalize" ${s.normalize ? 'checked' : ''}>
          Lautstärke aller Titel angleichen (EBU R128, zwei Durchgänge)</label>
        <label>Ziel-Lautheit
          <select name="loudness">
            ${[[-16, '−16 LUFS · leiser, mehr Dynamik (Apple Music)'], [-14, '−14 LUFS · Standard (Spotify, YouTube)'], [-11, '−11 LUFS · lauter (Auto, Sport)']]
              .map(([v, l]) => `<option value="${v}" ${s.loudness === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </label>
        <p class="hint">Bereits heruntergeladene Titel werden nicht verändert. Zum Angleichen einen Titel über 🔁 neu laden.</p>
      </section>
      <section>
        <h2>YouTube-Sperren</h2>
        <p class="hint">Bei vielen Downloads verlangt YouTube manchmal eine Bot-Prüfung. Die App bremst dann automatisch ab und pausiert.
          Hilft das nicht, kann sie die YouTube-Anmeldung (Cookies) aus deinem Browser verwenden. Sie liest dabei nur die Cookies dieses Browsers aus, auf deinem Mac.
          Beim ersten Mal fragt macOS evtl. nach dem Schlüsselbund-Zugriff.</p>
        <label>YouTube-Cookies aus Browser
          <select name="cookiesBrowser">
            <option value="">Aus (empfohlen, solange es ohne geht)</option>
            ${s.browsers.map((b) => `<option value="${b}" ${s.cookiesBrowser === b ? 'selected' : ''}>${names[b] || b}</option>`).join('')}
          </select>
        </label>
      </section>
      <section>
        <h2>Hintergrunddienst</h2>
        <p>${s.service.runningAsService
          ? '✓ MP3 Export läuft als Hintergrunddienst und startet automatisch beim Anmelden am Mac.'
          : s.service.installed
            ? 'Der Hintergrunddienst ist installiert, diese Instanz wurde aber manuell gestartet.'
            : 'Nicht installiert – die App läuft nur, solange sie manuell gestartet ist.'}</p>
        <p class="hint">Installieren: <code>scripts/install-service.sh</code> · Entfernen: <code>scripts/uninstall-service.sh</code></p>
        <div class="restart-row">
          <button class="btn secondary" type="button" id="restartBtn">↻ Server neu starten</button>
          <span id="restartMsg" class="muted"></span>
        </div>
      </section>
      <section>
        <h2>Speicherort</h2>
        <p><code>${esc(status.exportDir)}</code></p>
      </section>
      <div class="dlg-foot"><span id="saveMsg" class="muted"></span><button class="btn" type="submit">Speichern</button></div>
    </form>`;
  document.getElementById('settingsForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const msg = document.getElementById('saveMsg');
    try {
      await api('/api/settings', {
        method: 'POST',
        body: { normalize: f.get('normalize') === 'on', loudness: Number(f.get('loudness')), cookiesBrowser: f.get('cookiesBrowser') || null },
      });
      msg.textContent = '✓ Gespeichert';
    } catch (e) {
      msg.textContent = e.message;
    }
  };
  document.getElementById('restartBtn').onclick = restartServer;
}

async function restartServer() {
  const btn = document.getElementById('restartBtn');
  const msg = document.getElementById('restartMsg');
  const run = (force) => api('/api/restart', { method: 'POST', body: { force } });
  btn.disabled = true;
  try {
    try {
      await run(false);
    } catch (e) {
      if (!e.data?.active) throw e;
      const list = e.data.active.map((j) => `• ${j.name}${j.phase === 'queued' ? ' (wartet)' : ''}`).join('\n');
      const ok = confirm(
        `Es laufen noch Exporte:\n${list}\n\nBeim Neustart werden sie abgebrochen und die Warteschlange geleert. ` +
          'Bereits fertige Titel bleiben erhalten – ein erneuter Export macht dort weiter.\n\nTrotzdem neu starten?',
      );
      if (!ok) return;
      await run(true);
    }
    msg.textContent = 'Server startet neu …';
    const started = Date.now();
    await new Promise((r) => setTimeout(r, 1500));
    while (Date.now() - started < 60000) {
      try {
        const res = await fetch('/api/status', { cache: 'no-store' });
        if (res.ok) {
          msg.textContent = '✓ Neu gestartet';
          setTimeout(() => location.reload(), 600);
          return;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 1000));
    }
    msg.textContent = 'Server antwortet nicht – bitte start.command ausführen.';
  } catch (e) {
    msg.textContent = e.message;
  } finally {
    btn.disabled = false;
  }
}

// ---------- Player ----------
const player = {
  queue: [],
  index: -1,
  el: document.getElementById('audio'),
  play(queue, index) {
    this.queue = queue;
    this.index = index;
    const t = queue[index];
    if (!t) return;
    document.getElementById('player').hidden = false;
    document.getElementById('playerTitle').textContent = t.title;
    document.getElementById('playerArtist').textContent = t.artist;
    const img = document.getElementById('playerCover');
    img.src = t.coverUrl || '';
    img.style.visibility = t.coverUrl ? 'visible' : 'hidden';
    this.el.src = t.src;
    this.el.play();
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: t.coverUrl ? [{ src: t.coverUrl }] : [] });
    }
    this.highlight();
    lyricsView.load(t);
  },
  next() { if (this.index + 1 < this.queue.length) this.play(this.queue, this.index + 1); },
  prev() { if (this.index > 0) this.play(this.queue, this.index - 1); },
  highlight() {
    const cur = this.queue[this.index];
    document.querySelectorAll('.track').forEach((row) => {
      const btn = row.querySelector('.play');
      if (!btn) return; // z. B. Titelvorschau einer Playlist (nicht abspielbar)
      row.classList.toggle('playing', !!cur && row.querySelector('a')?.getAttribute('href') === cur.src);
      btn.textContent = row.classList.contains('playing') ? '♫' : '▶';
    });
  },
};

// ---------- Songtext (rechts, synchron zur Wiedergabe) ----------
const lyricsView = {
  panel: document.getElementById('lyricsPanel'),
  body: document.getElementById('lyrBody'),
  open: localStorage.getItem('mp3export.lyrics') !== 'off',
  track: null,
  data: null,
  lines: [], // [{ time, text }] bei synchronisierten Texten
  idx: -1,
  userScrollUntil: 0,
  pinned: false, // per 🎤 auf einer anderen Seite eingeblendet

  /** Der Songtext erscheint nur auf der Bibliotheksseite einer Playlist – oder wenn per 🎤 geholt. */
  allowedHere() {
    return this.pinned || /^#\/library\/./.test(location.hash);
  },

  show(on, { pin = false } = {}) {
    this.open = on;
    if (pin) this.pinned = on;
    localStorage.setItem('mp3export.lyrics', on ? 'on' : 'off');
    this.panel.hidden = !on || !this.track || !this.allowedHere();
    document.body.classList.toggle('lyrics-open', !this.panel.hidden);
    document.getElementById('lyrToggle').classList.toggle('active', !this.panel.hidden);
    if (on) this.scrollToCurrent(true);
  },

  async load(t) {
    this.track = t;
    this.data = null;
    this.lines = [];
    this.idx = -1;
    document.getElementById('lyrTitle').textContent = t.title;
    document.getElementById('lyrArtist').textContent = t.artist;
    this.body.innerHTML = '<div class="spinner"></div>';
    this.show(this.open);
    try {
      const d = await api(`/api/library/${enc(t.folder)}/tracks/${t.id}/lyrics`);
      if (this.track !== t) return; // inzwischen anderer Titel
      this.data = d;
      this.render();
    } catch (e) {
      if (this.track === t) this.body.innerHTML = `<p class="lyr-note">Songtext konnte nicht geladen werden: ${esc(e.message)}</p>`;
    }
  },

  parseLrc(lrc) {
    const out = [];
    for (const raw of lrc.split('\n')) {
      const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
      const text = raw.replace(/\[[^\]]*\]/g, '').trim();
      for (const s of stamps) out.push({ time: Number(s[1]) * 60 + Number(s[2]), text });
    }
    return out.sort((a, b) => a.time - b.time);
  },

  render() {
    const d = this.data;
    this.updateOffset();
    if (!d.found) {
      this.body.innerHTML = '<p class="lyr-note">Für diesen Titel wurde kein Songtext gefunden.</p>';
      return;
    }
    if (d.instrumental && !d.synced && !d.plain) {
      this.body.innerHTML = '<p class="lyr-note">♪ Instrumental ♪</p>';
      return;
    }
    if (d.synced) {
      this.lines = this.parseLrc(d.synced);
      this.body.innerHTML = this.lines
        .map((l, i) => `<p class="lyr-line ${l.text ? '' : 'gap'}" data-i="${i}" title="Hierher springen">${l.text ? esc(l.text) : '♪'}</p>`)
        .join('');
      this.body.querySelectorAll('.lyr-line').forEach((p) => {
        p.onclick = () => {
          player.el.currentTime = Math.max(0, this.lines[Number(p.dataset.i)].time + (d.offset || 0));
          player.el.play();
          this.userScrollUntil = 0;
        };
      });
    } else {
      this.body.innerHTML =
        '<p class="lyr-note">Nur unsynchronisierter Text verfügbar – ohne Zeitmarken.</p>' +
        d.plain.split('\n').map((l) => `<p class="lyr-line static">${esc(l) || '&nbsp;'}</p>`).join('');
    }
    this.idx = -1;
    this.tick(true);
  },

  updateOffset() {
    const o = this.data?.offset || 0;
    document.getElementById('lyrOffset').textContent = o ? `${o > 0 ? '+' : '−'}${Math.abs(o).toFixed(1).replace('.', ',')} s` : '±0 s';
    document.querySelector('.lyr-offset').style.visibility = this.data?.synced ? 'visible' : 'hidden';
  },

  async shiftOffset(delta) {
    if (!this.data || !this.track) return;
    const offset = Math.round(((this.data.offset || 0) + delta) * 10) / 10;
    this.data.offset = offset;
    this.updateOffset();
    this.idx = -1;
    this.tick(true);
    await api(`/api/library/${enc(this.track.folder)}/tracks/${this.track.id}/lyrics`, { method: 'POST', body: { offset } }).catch(() => {});
  },

  /** Fortschritt + aktuelle Zeile aktualisieren (läuft per requestAnimationFrame). */
  tick(force = false) {
    const a = player.el;
    const dur = a.duration || this.track?.duration || 0;
    document.getElementById('lyrTime').textContent = fmtTime(a.currentTime);
    document.getElementById('lyrTotal').textContent = fmtTime(dur);
    document.getElementById('lyrBar').style.width = dur ? `${(a.currentTime / dur) * 100}%` : '0';
    if (!this.lines.length || this.panel.hidden) return;

    const t = a.currentTime - (this.data.offset || 0);
    let i = this.idx;
    if (i < 0 || this.lines[i].time > t || (this.lines[i + 1] && this.lines[i + 1].time <= t)) {
      i = -1;
      for (let k = 0; k < this.lines.length && this.lines[k].time <= t; k++) i = k;
    }
    const rows = this.body.querySelectorAll('.lyr-line');
    if (i !== this.idx || force) {
      rows.forEach((r, k) => {
        r.classList.toggle('past', k < i);
        r.classList.toggle('current', k === i);
        if (k !== i) r.style.removeProperty('--p');
      });
      this.idx = i;
      this.scrollToCurrent(force);
    }
    // Fortschritt innerhalb der aktuellen Zeile (Farbverlauf läuft mit)
    if (i >= 0 && rows[i]) {
      const start = this.lines[i].time;
      const end = this.lines[i + 1]?.time ?? start + 5;
      rows[i].style.setProperty('--p', `${Math.min(100, Math.max(0, ((t - start) / Math.max(0.1, end - start)) * 100))}%`);
    }
  },

  scrollToCurrent(instant = false) {
    if (Date.now() < this.userScrollUntil) return;
    const row = this.body.querySelector('.lyr-line.current');
    if (!row) return;
    this.body.scrollTo({ top: row.offsetTop - this.body.clientHeight / 2 + row.clientHeight / 2, behavior: instant ? 'auto' : 'smooth' });
  },
};

(function lyricsLoop() {
  if (!player.el.paused && lyricsView.track) lyricsView.tick();
  requestAnimationFrame(lyricsLoop);
})();
player.el.addEventListener('seeked', () => { lyricsView.userScrollUntil = 0; lyricsView.tick(true); });
player.el.addEventListener('pause', () => lyricsView.tick());
// Manuelles Scrollen im Text: automatisches Mitscrollen für 4 s aussetzen
['wheel', 'touchmove'].forEach((ev) => lyricsView.body.addEventListener(ev, () => (lyricsView.userScrollUntil = Date.now() + 4000), { passive: true }));
document.getElementById('lyrClose').onclick = () => lyricsView.show(false);
document.getElementById('lyrToggle').onclick = () => {
  const on = !lyricsView.open || lyricsView.panel.hidden;
  lyricsView.show(on, { pin: on });
};
document.getElementById('lyrEarlier').onclick = () => lyricsView.shiftOffset(-0.5);
document.getElementById('lyrLater').onclick = () => lyricsView.shiftOffset(0.5);
player.el.addEventListener('ended', () => player.next());
document.getElementById('playerNext').onclick = () => player.next();
document.getElementById('playerPrev').onclick = () => player.prev();
if ('mediaSession' in navigator) {
  navigator.mediaSession.setActionHandler('nexttrack', () => player.next());
  navigator.mediaSession.setActionHandler('previoustrack', () => player.prev());
}

route();
