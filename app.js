(() => {
  const KEY = 'nafea_webos_state_v1';
  const DEFAULT_SETTINGS = { lang: 'ar', liveFormat: 'm3u8', vodFormat: 'auto' };

  const state = {
    settings: { ...DEFAULT_SETTINGS },
    playlists: [],
    activePlaylistId: null,
    favorites: [],
    section: 'live',
    selectedCategory: 'all',
    searchQuery: '',
    data: { live: [], movies: [], series: [], categories: { live: [], movies: [], series: [] } },
    modalTab: 'xtream',
    loading: false,
    playingItem: null
  };

  const $ = (id) => document.getElementById(id);
  const t = (k) => (window.NAFEA_I18N[state.settings.lang] || window.NAFEA_I18N.ar)[k] || k;

  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function save() {
    localStorage.setItem(KEY, JSON.stringify({
      settings: state.settings,
      playlists: state.playlists,
      activePlaylistId: state.activePlaylistId,
      favorites: state.favorites
    }));
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      state.settings = { ...DEFAULT_SETTINGS, ...(d.settings || {}) };
      state.playlists = Array.isArray(d.playlists) ? d.playlists : [];
      state.activePlaylistId = d.activePlaylistId || null;
      state.favorites = Array.isArray(d.favorites) ? d.favorites : [];
    } catch (_) {}
  }

  function activePl() {
    return state.playlists.find(p => p.id === state.activePlaylistId) || null;
  }

  function applyLang() {
    const lang = state.settings.lang || 'ar';
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach(el => el.textContent = t(el.dataset.i18n));
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => el.placeholder = t(el.dataset.i18nPlaceholder));
    $('btnLang').textContent = t('langToggle');
    render();
  }

  function updateBadges() {
    $('badgeLive').textContent = state.data.live.length;
    $('badgeMovies').textContent = state.data.movies.length;
    $('badgeSeries').textContent = state.data.series.length;
    $('badgeFav').textContent = state.favorites.length;
  }

  function switchSection(sec) {
    state.section = sec;
    state.selectedCategory = 'all';
    $('seriesDetail').classList.add('hidden');
    $('mediaGrid').classList.remove('hidden');
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.section === sec));
    $('browserView').classList.toggle('hidden', sec === 'playlists' || sec === 'settings');
    $('playlistsView').classList.toggle('hidden', sec !== 'playlists');
    $('settingsView').classList.toggle('hidden', sec !== 'settings');
    if (sec === 'settings') {
      $('setLang').value = state.settings.lang;
      $('setLiveFormat').value = state.settings.liveFormat;
      $('setVodFormat').value = state.settings.vodFormat;
    }
    render();
  }

  function render() {
    updateBadges();
    if (state.section === 'playlists') return renderPlaylists();
    if (state.section === 'settings') return;

    const map = { live: t('navLive'), movies: t('navMovies'), series: t('navSeries'), favorites: t('navFavorites') };
    $('sectionTitle').textContent = map[state.section] || '';
    renderCategories();
    renderGrid();
  }

  function renderCategories() {
    const el = $('categoryList');
    el.innerHTML = '';
    if (state.section === 'favorites') {
      const b = document.createElement('button');
      b.className = 'cat-btn active focusable';
      b.innerHTML = `<span>${t('navFavorites')}</span><span class="cat-count">${state.favorites.length}</span>`;
      el.appendChild(b);
      return;
    }

    const items = state.data[state.section] || [];
    const counts = {};
    items.forEach(it => { counts[String(it.categoryId)] = (counts[String(it.categoryId)] || 0) + 1; });

    const allBtn = document.createElement('button');
    allBtn.className = `cat-btn focusable ${state.selectedCategory === 'all' ? 'active' : ''}`;
    allBtn.innerHTML = `<span>${t('allCategories')}</span><span class="cat-count">${items.length}</span>`;
    allBtn.onclick = () => { state.selectedCategory = 'all'; render(); };
    el.appendChild(allBtn);

    let cats = state.data.categories[state.section] || [];
    if (!cats.length && items.length) {
      const seen = new Set();
      cats = items.map(it => ({ category_id: String(it.categoryId), category_name: it.categoryName }))
                  .filter(c => !seen.has(c.category_id) && seen.add(c.category_id));
    }

    cats.forEach(c => {
      const id = String(c.category_id);
      const b = document.createElement('button');
      b.className = `cat-btn focusable ${state.selectedCategory === id ? 'active' : ''}`;
      b.innerHTML = `<span>${c.category_name}</span><span class="cat-count">${counts[id] || 0}</span>`;
      b.onclick = () => { state.selectedCategory = id; $('seriesDetail').classList.add('hidden'); $('mediaGrid').classList.remove('hidden'); render(); };
      el.appendChild(b);
    });
  }

  function renderGrid() {
    const grid = $('mediaGrid');
    const empty = $('emptyBox');
    grid.innerHTML = '';

    if (state.loading) {
      empty.classList.remove('hidden');
      $('emptyTitle').textContent = t('loading');
      $('emptyDesc').textContent = '';
      return;
    }

    if (!activePl() && state.section !== 'favorites') {
      empty.classList.remove('hidden');
      $('emptyTitle').textContent = t('noPlaylistLoaded');
      $('emptyDesc').textContent = t('noPlaylistHint');
      return;
    }

    let items = state.section === 'favorites' ? state.favorites : (state.data[state.section] || []);
    if (state.section !== 'favorites' && state.selectedCategory !== 'all') {
      items = items.filter(it => String(it.categoryId) === String(state.selectedCategory));
    }
    const q = state.searchQuery.trim().toLowerCase();
    if (q) items = items.filter(it => (it.name || '').toLowerCase().includes(q));

    if (!items.length) {
      empty.classList.remove('hidden');
      $('emptyTitle').textContent = t('empty');
      $('emptyDesc').textContent = '';
      return;
    }

    empty.classList.add('hidden');
    const frag = document.createDocumentFragment();
    items.slice(0, 180).forEach(item => {
      const card = document.createElement('div');
      card.className = 'media-card focusable';
      card.tabIndex = 0;
      const isPoster = item.type === 'movies' || item.type === 'series';
      card.innerHTML = `
        <div class="media-thumb ${isPoster ? 'poster' : ''}">
          ${item.logo ? `<img src="${item.logo}" loading="lazy" alt="" onerror="this.style.display='none'">` : ''}
        </div>
        <div class="media-body">
          <div class="media-title">${item.name}</div>
          <div class="media-meta">${item.categoryName || ''}</div>
        </div>
      `;
      card.onclick = () => onItemSelect(item);
      card.onkeydown = (e) => { if (e.key === 'Enter') onItemSelect(item); };
      frag.appendChild(card);
    });
    grid.appendChild(frag);
  }

  async function onItemSelect(item) {
    if (item.type === 'series' && item.sourceType === 'xtream') {
      return openSeries(item);
    }
    playItem(item);
  }

  async function openSeries(s) {
    const pl = activePl();
    if (!pl) return;
    const box = $('seriesDetail');
    $('mediaGrid').classList.add('hidden');
    box.classList.remove('hidden');
    box.innerHTML = `<p>${t('loading')}</p>`;
    try {
      const info = await window.NafeaAPI.getSeriesInfo(pl, s.seriesId);
      const epsMap = info.episodes || {};
      const seasons = Object.keys(epsMap).sort((a, b) => Number(a) - Number(b));
      let cur = seasons[0] || '';

      const draw = () => {
        const eps = epsMap[cur] || [];
        box.innerHTML = `
          <div class="card-box">
            <div><button class="btn focusable" id="btnBackSer">← ${t('backToSeries')}</button></div>
            <h2>${s.name}</h2>
            <p style="color:var(--text-secondary);font-size:0.85rem;">${s.plot || ''}</p>
            <div style="display:flex;flex-wrap:wrap;gap:10px;" id="serTabs"></div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;" id="serEps"></div>
          </div>
        `;
        box.querySelector('#btnBackSer').onclick = () => { box.classList.add('hidden'); $('mediaGrid').classList.remove('hidden'); };
        const tabs = box.querySelector('#serTabs');
        seasons.forEach(sk => {
          const b = document.createElement('button');
          b.className = `btn focusable ${sk === cur ? 'btn-primary' : ''}`;
          b.textContent = `${t('season')} ${sk}`;
          b.onclick = () => { cur = sk; draw(); };
          tabs.appendChild(b);
        });
        const epEl = box.querySelector('#serEps');
        eps.forEach(ep => {
          const b = document.createElement('button');
          b.className = 'btn focusable';
          b.style.textAlign = 'start';
          b.textContent = `${t('episode')} ${ep.episode_num}: ${ep.title || ''}`;
          b.onclick = () => playItem({
            id: `ep_${ep.id}`, streamId: ep.id, type: 'episode',
            name: `${s.name} S${cur}E${ep.episode_num}`,
            containerExt: ep.container_extension || 'mp4', sourceType: 'xtream'
          });
          epEl.appendChild(b);
        });
      };
      draw();
    } catch (err) {
      box.innerHTML = `<p style="color:var(--danger);">${err.message}</p>`;
    }
  }

  let hudTimer = null;
  function showHud() {
    $('tvHud').classList.remove('faded');
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => $('tvHud').classList.add('faded'), 4500);
  }

  function playItem(item) {
    const url = window.NafeaAPI.buildUrl(item, activePl() || {}, state.settings);
    if (!url) return;
    state.playingItem = item;
    const overlay = $('tvPlayerOverlay');
    const video = $('tvVideo');
    overlay.classList.remove('hidden');
    $('tvPlayerTitle').textContent = item.name;
    showHud();

    video.onerror = () => toast(t('playbackError'));
    video.src = url;
    video.play().catch(() => {});
  }

  function stopPlayer() {
    const video = $('tvVideo');
    video.pause();
    video.removeAttribute('src');
    video.load();
    $('tvPlayerOverlay').classList.add('hidden');
    state.playingItem = null;
  }

  function toggleFavCurrent() {
    const item = state.playingItem;
    if (!item) return;
    const exists = state.favorites.some(f => f.id === item.id);
    if (exists) state.favorites = state.favorites.filter(f => f.id !== item.id);
    else state.favorites.unshift(item);
    save();
    updateBadges();
    toast(t('favToggle'));
  }

  async function loadPlaylist(id) {
    const pl = state.playlists.find(p => p.id === id);
    if (!pl) return;
    state.activePlaylistId = pl.id;
    state.loading = true;
    render();
    try {
      state.data = pl.type === 'xtream' ? await window.NafeaAPI.loadXtream(pl) : await window.NafeaAPI.loadM3U(pl);
      state.loading = false;
      save();
      render();
    } catch (e) {
      state.loading = false;
      toast(e.message || 'Load error');
      render();
    }
  }

  function renderPlaylists() {
    const el = $('playlistList');
    el.innerHTML = '';
    if (!state.playlists.length) {
      el.innerHTML = `<div class="empty-box"><h3>${t('noPlaylistLoaded')}</h3><p>${t('noPlaylistHint')}</p></div>`;
      return;
    }
    state.playlists.forEach(pl => {
      const box = document.createElement('div');
      box.className = 'card-box';
      box.innerHTML = `
        <h3>${pl.name}</h3>
        <p style="font-size:0.8rem;color:var(--text-muted);">${pl.type === 'xtream' ? pl.host : pl.url}</p>
        <div style="display:flex;gap:10px;">
          <button class="btn btn-primary focusable" data-act="load">${t('openPlaylist')}</button>
          <button class="btn btn-danger focusable" data-act="del">${t('deletePlaylist')}</button>
        </div>
      `;
      box.querySelector('[data-act="load"]').onclick = () => { switchSection('live'); loadPlaylist(pl.id); };
      box.querySelector('[data-act="del"]').onclick = () => {
        state.playlists = state.playlists.filter(x => x.id !== pl.id);
        if (state.activePlaylistId === pl.id) {
          state.activePlaylistId = null;
          state.data = { live: [], movies: [], series: [], categories: { live: [], movies: [], series: [] } };
        }
        save();
        render();
      };
      el.appendChild(box);
    });
  }

  function bind() {
    document.querySelectorAll('.nav-item').forEach(b => b.onclick = () => switchSection(b.dataset.section));
    $('searchInput').oninput = (e) => { state.searchQuery = e.target.value; renderGrid(); };
    $('btnLang').onclick = () => { state.settings.lang = state.settings.lang === 'ar' ? 'en' : 'ar'; save(); applyLang(); };
    $('btnAddModal').onclick = () => $('addModal').classList.remove('hidden');
    $('btnEmptyAdd').onclick = () => $('addModal').classList.remove('hidden');
    $('btnCancelModal').onclick = () => $('addModal').classList.add('hidden');
    $('btnStopPlayer').onclick = stopPlayer;
    $('btnFavPlayer').onclick = toggleFavCurrent;
    $('tvPlayerOverlay').onclick = showHud;

    document.querySelectorAll('.tab-btn').forEach(b => b.onclick = () => {
      state.modalTab = b.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach(x => x.classList.toggle('btn-primary', x === b));
      $('tabXtream').classList.toggle('hidden', state.modalTab !== 'xtream');
      $('tabM3u').classList.toggle('hidden', state.modalTab !== 'm3u');
    });

    $('btnSubmitPl').onclick = () => {
      const name = $('plName').value.trim() || `Playlist ${state.playlists.length + 1}`;
      const id = 'pl_' + Date.now();
      let pl = null;
      if (state.modalTab === 'xtream') {
        const host = $('plHost').value.trim(), username = $('plUser').value.trim(), password = $('plPass').value.trim();
        if (!host || !username || !password) return toast('Fill all Xtream fields');
        pl = { id, name, type: 'xtream', host, username, password };
      } else {
        const url = $('plM3uUrl').value.trim();
        if (!url) return toast('Enter M3U URL');
        pl = { id, name, type: 'm3u', url };
      }
      state.playlists.unshift(pl);
      save();
      $('addModal').classList.add('hidden');
      switchSection('live');
      loadPlaylist(id);
    };

    $('btnSaveSettings').onclick = () => {
      state.settings.lang = $('setLang').value;
      state.settings.liveFormat = $('setLiveFormat').value;
      state.settings.vodFormat = $('setVodFormat').value;
      save();
      applyLang();
      toast(t('settingsSaved'));
    };

    // LG webOS Magic Remote Back Button (keyCode 461) & Escape
    window.addEventListener('keydown', (e) => {
      if (!$('tvPlayerOverlay').classList.contains('hidden')) {
        showHud();
        if (e.keyCode === 461 || e.key === 'Escape' || e.key === 'Backspace') {
          e.preventDefault();
          stopPlayer();
        }
        return;
      }
      if (e.keyCode === 461 || e.key === 'Escape') {
        if (!$('addModal').classList.contains('hidden')) {
          $('addModal').classList.add('hidden');
        } else if (!$('seriesDetail').classList.contains('hidden')) {
          $('seriesDetail').classList.add('hidden');
          $('mediaGrid').classList.remove('hidden');
        }
      }
    });
  }

  load();/* === LG webOS Remote D-Pad Spatial Navigation === */
(() => {
  function getScope() {
    const player = document.getElementById('tvPlayerOverlay');
    if (player && !player.classList.contains('hidden')) return player;
    const modal = document.getElementById('addModal');
    if (modal && !modal.classList.contains('hidden')) return modal;
    return document;
  }

  function getFocusable() {
    return Array.from(getScope().querySelectorAll('.focusable')).filter(el => {
      if (el.disabled || el.offsetParent === null) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
  }

  function moveFocus(dir) {
    const items = getFocusable();
    if (!items.length) return;

    const current = document.activeElement;
    if (!current || !items.includes(current)) {
      items[0].focus();
      items[0].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return;
    }

    const cr = current.getBoundingClientRect();
    const cx = cr.left + cr.width / 2;
    const cy = cr.top + cr.height / 2;

    let best = null;
    let bestScore = Infinity;

    for (const el of items) {
      if (el === current) continue;
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const dx = x - cx;
      const dy = y - cy;

      if (dir === 'up' && dy >= -5) continue;
      if (dir === 'down' && dy <= 5) continue;
      if (dir === 'left' && dx >= -5) continue;
      if (dir === 'right' && dx <= 5) continue;

      const primary = (dir === 'up' || dir === 'down') ? Math.abs(dy) : Math.abs(dx);
      const secondary = (dir === 'up' || dir === 'down') ? Math.abs(dx) : Math.abs(dy);
      const score = primary + secondary * 2.5;

      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }

    if (best) {
      best.focus();
      best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  window.addEventListener('keydown', (e) => {
    const k = e.key;
    const c = e.keyCode;
    const tag = document.activeElement ? document.activeElement.tagName : '';

    // Allow cursor movement inside text inputs with Left/Right
    if (tag === 'INPUT' && (k === 'ArrowLeft' || k === 'ArrowRight' || c === 37 || c === 39)) return;

    if (k === 'ArrowUp' || c === 38) { e.preventDefault(); moveFocus('up'); }
    else if (k === 'ArrowDown' || c === 40) { e.preventDefault(); moveFocus('down'); }
    else if (k === 'ArrowLeft' || c === 37) { e.preventDefault(); moveFocus('left'); }
    else if (k === 'ArrowRight' || c === 39) { e.preventDefault(); moveFocus('right'); }
    else if ((k === 'Enter' || c === 13) && document.activeElement) {
      if (tag !== 'BUTTON' && tag !== 'INPUT' && tag !== 'SELECT') {
        e.preventDefault();
        document.activeElement.click();
      }
    }
  }, true);

  // Focus first sidebar item on startup
  window.addEventListener('load', () => {
    const first = getFocusable()[0];
    if (first) first.focus();
  });
})();
  bind();
  applyLang();
  if (state.activePlaylistId) loadPlaylist(state.activePlaylistId);
})();
