/* Harmonic Stream — Fire TV interface. Station parsing mirrors ../../renderer.js. */
(() => {
  'use strict';

  const STATES = { PA: 'Pennsylvania', NY: 'New York', NJ: 'New Jersey', DE: 'Delaware' };
  const MIRRORS = ['https://all.api.radio-browser.info', 'https://fr1.api.radio-browser.info', 'https://de1.api.radio-browser.info'];
  const PAGE = 40;
  const CONNECT_TIMEOUT_MS = 20000;
  const RETRY_DELAYS = [2000, 5000, 10000];
  const GENRES = {
    news: { label: 'News / Talk / Sports', re: /news|talk|sport|politic|espn|cbs|fox|weather|comedy/i },
    rock: { label: 'Rock / Alternative', re: /rock|alternative|\balt\b|indie|metal|punk|grunge|classic hits|oldies/i },
    pop: { label: 'Hip-Hop / R&B / Pop', re: /hip.?hop|\brap\b|r&b|rnb|soul|\bpop\b|top ?40|dance|urban|hits|latin|reggae|country/i },
    pub: { label: 'Public / Classical / Jazz', re: /npr|public|classical|jazz|college|universit|community|opera|folk|americana|eclectic|blues|variety|freeform/i }
  };
  const CALL_STOP = new Set(['WORD', 'WORK', 'WEST', 'WELL', 'WILL', 'WITH', 'WHAT', 'WHEN', 'WIDE', 'WILD', 'WIND', 'WINE', 'WEEK', 'WAY', 'WOW', 'WEB', 'KIDS', 'KING', 'KIND', 'KICK', 'WAVE', 'WARM', 'WORLD', 'KEY']);
  const FILTERS = {
    state: [['all', 'All states']].concat(Object.entries(STATES)),
    band: [['all', 'FM + AM'], ['FM', 'FM only'], ['AM', 'AM only']],
    genre: [['all', 'All genres']].concat(Object.entries(GENRES).map(([k, v]) => [k, v.label])),
    sort: [['clicks', 'Most popular'], ['az', 'A–Z'], ['bitrate', 'Best quality']]
  };
  const SLEEP = [0, 15, 30, 60, 90, 120];

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem('hs.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('hs.' + k, JSON.stringify(v)); } catch (e) { /* storage full */ } }
  };
  const native = window.Android || null;

  /* ---------------------------------------------------------------- stations */
  function parseMeta(name, tags) {
    const text = name + ' ' + tags.join(' ');
    let call = '', freq = '', band = '';
    const callMatch = name.match(/\b([WK][A-Z]{2,3})(?=$|[^A-Za-z])/);
    if (callMatch && !CALL_STOP.has(callMatch[1])) call = callMatch[1];
    const fm = text.match(/(?<![\d.])(8[7-9]|9\d|10[0-7])\.(\d)(?!\d)/);
    if (fm) {
      const value = parseFloat(fm[1] + '.' + fm[2]);
      if (value >= 87.5 && value <= 107.9) { freq = fm[1] + '.' + fm[2]; band = 'FM'; }
    }
    const hasAM = /\bAM\b/.test(text);
    if (!band) {
      const am = text.match(/(?<![\d.])(5[3-9]0|[6-9]\d0|1[0-6]\d0|1700)(?![\d.])/);
      if (am && (call || hasAM || /khz/i.test(text))) { freq = am[1]; band = 'AM'; }
    }
    if (!band && /\bFM\b/i.test(text)) band = 'FM';
    if (!band && hasAM) band = 'AM';
    return { call, freq, band };
  }

  function normalize(raw) {
    const tags = String(raw.tags || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 10);
    const name = String(raw.name || '').replace(/\s+/g, ' ').trim();
    const meta = parseMeta(name, tags);
    return {
      id: raw.id, name, call: raw.call || meta.call, freq: raw.freq || meta.freq, band: raw.band || meta.band,
      state: raw.state, city: raw.city || '', tags, codec: String(raw.codec || '').toUpperCase(),
      bitrate: parseInt(raw.bitrate, 10) || 0, url: raw.url, clicks: parseInt(raw.clicks, 10) || 0,
      hls: !!raw.hls || /\.m3u8(\?|$)/i.test(raw.url || '')
    };
  }

  const stations = new Map();
  const urls = new Set();
  function add(st) {
    if (!st.id || !st.url || !STATES[st.state]) return false;
    const key = st.url.toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
    if (stations.has(st.id) || urls.has(key)) return false;
    stations.set(st.id, st);
    urls.add(key);
    return true;
  }

  const fromApi = (r, code) => normalize({ id: r.stationuuid, name: r.name, state: code, tags: r.tags, codec: r.codec, bitrate: r.bitrate, url: r.url_resolved || r.url, clicks: r.clickcount, hls: r.hls === 1 });

  const fromIheart = (r, clicks) => normalize({ id: r.i, name: r.n, call: /^[WK][A-Z]{2,3}$/.test(r.c) ? r.c : '', freq: r.q, band: r.d === 'AM' || r.d === 'FM' ? r.d : '', state: r.s, city: r.y, tags: r.t, url: r.u, clicks });

  function seed() {
    (window.HS_CURATED || []).forEach((row, i) => {
      const [name, freq, band, state, city, tags, codec, bitrate, url] = row;
      add(normalize({ id: 'curated-' + i, name: name + ' ' + freq + ' ' + band, call: name.match(/^[WK][A-Z]{2,3}/)[0], freq, band, state, city, tags, codec, bitrate, url, clicks: 100000 - i }));
    });
    (window.HS_FOUND || []).forEach((r) => add(fromIheart(r, 100000)));
    (window.HS_IHEART || []).forEach((r) => add(fromIheart(r, 500)));
    (window.HS_SEED || []).forEach((r) => add(normalize({ id: r.i, name: r.n, state: r.s, tags: r.t, codec: r.c, bitrate: r.b, url: r.u, clicks: r.k, hls: r.l })));
    store.get('extra', []).forEach(add);
  }

  async function fetchJSON(url, ms) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms || 9000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      return res.ok ? await res.json() : null;
    } catch (e) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function refreshDirectory() {
    const extra = store.get('extra', []);
    let added = 0;
    for (const [code, name] of Object.entries(STATES)) {
      // The directory is paged: keep asking until a short page says we have the whole state.
      for (let offset = 0; offset < 5000; offset += 500) {
        const query = new URLSearchParams({ countrycode: 'US', state: name, hidebroken: 'true', order: 'clickcount', reverse: 'true', limit: '500', offset: String(offset) });
        let rows = null;
        for (const base of MIRRORS) {
          rows = await fetchJSON(base + '/json/stations/search?' + query, 15000);
          if (Array.isArray(rows)) break;
        }
        if (!Array.isArray(rows)) break;
        for (const r of rows) {
          if (code === 'DE' && /ohio|\bOH\b|maryland|\bMD\b|georgia|\bGA\b/i.test(r.state || '')) continue;
          const st = fromApi(r, code);
          if (add(st)) { extra.push(st); added += 1; }
        }
        if (rows.length < 500) break;
      }
    }
    if (added) {
      store.set('extra', extra.slice(-2500));
      say(added + ' new stations from Radio Browser');
      renderList(); // keeps the highlighted row
    }
  }

  /* ---------------------------------------------------------------- state */
  const S = {
    tab: 'all', shown: PAGE, q: '',
    filter: Object.assign({ state: 'all', band: 'all', genre: 'all', sort: 'clicks' }, store.get('tvFilter', {})),
    favs: store.get('favs', []), recent: store.get('history', []), saved: store.get('saved', {}),
    songs: store.get('songs', []), lastId: store.get('lastId', ''),
    current: null, status: 'idle', token: 0, retries: 0, queue: [],
    connectTimer: null, retryTimer: null, metaTimer: null, hls: null,
    sleepEnd: 0, sleepIdx: 0, dead: new Set()
  };
  const np = { raw: '', artist: '', title: '', art: '', lyrics: '' };
  const lookup = (id) => stations.get(id) || S.saved[id] || null;
  const isPlaying = () => ['connecting', 'buffering', 'live'].includes(S.status);
  const displayTitle = (st) => (st.call && !st.name.toUpperCase().includes(st.call) ? st.call + ' — ' + st.name : st.name);

  let msgTimer = null;
  function say(text) {
    $('msg').textContent = text;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { $('msg').textContent = ''; }, 6000);
  }

  /* ---------------------------------------------------------------- rendering */
  function visible() {
    let list;
    if (S.tab === 'favs') list = S.favs.map(lookup).filter(Boolean);
    else if (S.tab === 'recent') list = S.recent.map(lookup).filter(Boolean);
    else list = [...stations.values()];
    const words = S.q.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length) {
      list = list.filter((st) => {
        const hay = [st.name, st.call, st.freq, st.city, st.tags.join(' '), st.state, st.band].join(' ').toLowerCase();
        return words.every((w) => hay.includes(w));
      });
    }
    if (S.tab !== 'all') return list;
    const f = S.filter;
    list = list.filter((st) => (f.state === 'all' || st.state === f.state) &&
      (f.band === 'all' || st.band === f.band) &&
      (f.genre === 'all' || GENRES[f.genre].re.test(st.name + ' ' + st.tags.join(' '))));
    const label = (st) => (st.call || st.name).toLowerCase();
    if (f.sort === 'az') return list.sort((a, b) => label(a).localeCompare(label(b)));
    if (f.sort === 'bitrate') return list.sort((a, b) => b.bitrate - a.bitrate || b.clicks - a.clicks);
    return list.sort((a, b) => b.clicks - a.clicks);
  }

  function rowHtml(st) {
    const sub = [st.freq ? st.freq + ' ' + st.band : '', st.city, st.tags.slice(0, 3).join(', ')].filter(Boolean).join(' · ');
    const cls = (S.current && S.current.id === st.id ? ' playing' : '') + (S.dead.has(st.id) ? ' dead' : '');
    return '<button class="f row' + cls + '" data-id="' + esc(st.id) + '">' +
      '<span class="star">' + (S.favs.includes(st.id) ? '★' : '') + '</span>' +
      '<span class="nm"><div class="n">' + esc(displayTitle(st)) + '</div><div class="s">' + esc(sub || '—') + '</div></span>' +
      (st.band ? '<span class="badge">' + esc(st.band) + '</span>' : '') +
      '<span class="badge">' + esc(st.state) + '</span></button>';
  }

  /* Rows are built a page at a time: the stick has 1 GB of RAM and there are 850+ stations. */
  function renderList() {
    const focused = document.activeElement && document.activeElement.closest('#list .row');
    const focusedId = focused && focused.dataset.id;
    const focusedAt = focused ? [...$('list').children].indexOf(focused) : -1;
    let html, total;
    if (S.tab === 'songs') {
      total = S.songs.length;
      html = S.songs.slice(0, S.shown).map((s, i) => '<button class="f row" data-song="' + i + '"><span class="nm"><div class="n">' + esc(s.title) +
        '</div><div class="s">' + esc([s.artist, s.station, new Date(s.at).toLocaleString()].filter(Boolean).join(' · ')) + '</div></span></button>').join('');
    } else {
      const list = visible();
      total = list.length;
      S.queue = list.map((st) => st.id);
      html = list.slice(0, S.shown).map(rowHtml).join('');
    }
    const empty = { all: 'No stations match these filters.', favs: 'No favorites yet. Highlight a station and press ☰ Menu.', recent: 'Nothing played yet.', songs: 'Song titles appear here as stations broadcast them.' };
    $('list').innerHTML = html || '<div class="empty">' + empty[S.tab] + '</div>';
    $('count').textContent = total + (S.tab === 'songs' ? ' songs' : ' stations');
    if (focusedId !== undefined && focusedAt >= 0) {
      const rows = $('list').querySelectorAll('.row');
      const again = [...rows].find((r) => r.dataset.id === focusedId) || rows[Math.min(focusedAt, rows.length - 1)];
      focus(again || tabButton());
    }
  }

  function renderFilters() {
    for (const [key, options] of Object.entries(FILTERS)) {
      const el = $('f' + key[0].toUpperCase() + key.slice(1));
      el.textContent = (options.find((o) => o[0] === S.filter[key]) || options[0])[1] + ' ▾';
      el.hidden = S.tab !== 'all';
    }
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === S.tab));
  }

  function renderNow() {
    const st = S.current;
    const labels = { idle: 'STANDBY', connecting: 'CONNECTING…', buffering: 'BUFFERING…', live: '● ON AIR', paused: 'PAUSED', stopped: 'STOPPED', error: 'UNAVAILABLE' };
    $('status').textContent = labels[S.status];
    $('status').className = S.status;
    $('title').textContent = np.title || (st ? st.call || st.name : 'Pick a station');
    $('artist').textContent = np.artist;
    $('station').textContent = st ? [displayTitle(st), st.freq ? st.freq + ' ' + st.band : '', STATES[st.state]].filter(Boolean).join(' · ') : '';
    $('art').hidden = !np.art;
    if (np.art) $('art').src = np.art;
    $('bPlay').textContent = isPlaying() ? '⏸' : '▶';
    $('bFav').textContent = st && S.favs.includes(st.id) ? '★' : '☆';
  }

  function toggleFav(st) {
    if (!st) return;
    const on = !S.favs.includes(st.id);
    S.favs = on ? [st.id].concat(S.favs) : S.favs.filter((id) => id !== st.id);
    S.saved[st.id] = st;
    store.set('favs', S.favs);
    store.set('saved', S.saved);
    say((on ? 'Added to favorites: ' : 'Removed from favorites: ') + displayTitle(st));
    renderList();
    renderNow();
  }

  /* ---------------------------------------------------------------- playback */
  const audio = $('audio');

  function setStatus(status) {
    S.status = status;
    if (native) native.setPlaying(isPlaying());
    renderNow();
  }

  function teardown() {
    clearTimeout(S.connectTimer);
    clearTimeout(S.retryTimer);
    clearTimeout(S.metaTimer);
    Object.assign(np, { raw: '', artist: '', title: '', art: '', lyrics: '' });
    if (S.hls) { S.hls.destroy(); S.hls = null; }
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }

  function fail(token) {
    if (token !== S.token) return;
    teardown();
    if (S.current && S.retries < RETRY_DELAYS.length) {
      const delay = RETRY_DELAYS[S.retries++];
      setStatus('connecting');
      say('Connection lost — reconnecting (' + S.retries + '/' + RETRY_DELAYS.length + ')…');
      S.retryTimer = setTimeout(() => { if (token === S.token) tune(S.current, true); }, delay);
      return;
    }
    if (S.current) S.dead.add(S.current.id);
    setStatus('error');
    say('Stream unavailable: ' + (S.current ? displayTitle(S.current) : ''));
    renderList();
  }

  function tune(st, retry) {
    if (!st) return;
    const token = ++S.token;
    if (!retry) S.retries = 0;
    teardown();
    S.current = st;
    S.lastId = st.id;
    S.saved[st.id] = st;
    S.recent = [st.id].concat(S.recent.filter((id) => id !== st.id)).slice(0, 60);
    store.set('lastId', st.id);
    store.set('history', S.recent);
    store.set('saved', S.saved);
    setStatus('connecting');
    document.querySelectorAll('#list .row').forEach((r) => r.classList.toggle('playing', r.dataset.id === st.id));

    S.connectTimer = setTimeout(() => fail(token), CONNECT_TIMEOUT_MS);
    const start = () => audio.play().catch((e) => { if (e.name !== 'AbortError') fail(token); });
    if (st.hls && window.Hls && window.Hls.isSupported()) {
      S.hls = new window.Hls({ maxBufferLength: 20, backBufferLength: 10 });
      S.hls.on(window.Hls.Events.MANIFEST_PARSED, start);
      S.hls.on(window.Hls.Events.ERROR, (_e, data) => { if (data && data.fatal) fail(token); });
      S.hls.loadSource(st.url);
      S.hls.attachMedia(audio);
    } else {
      audio.src = st.url;
      start();
    }
  }

  audio.addEventListener('playing', () => {
    if (!S.current || !isPlaying()) return;
    clearTimeout(S.connectTimer);
    S.retries = 0;
    S.dead.delete(S.current.id);
    setStatus('live');
    pollTitle(S.token, 1500);
  });
  audio.addEventListener('waiting', () => {
    if (S.status !== 'live') return;
    const token = S.token;
    setStatus('buffering');
    clearTimeout(S.connectTimer);
    S.connectTimer = setTimeout(() => fail(token), CONNECT_TIMEOUT_MS * 1.5);
  });
  audio.addEventListener('error', () => { if (audio.getAttribute('src')) fail(S.token); });
  audio.addEventListener('ended', () => fail(S.token));

  function halt(status) {
    if (!S.current) return;
    S.token += 1;
    teardown();
    setStatus(status);
  }
  function togglePlay() {
    if (isPlaying()) halt('paused');
    else tune(S.current || lookup(S.lastId) || lookup(S.queue[0]));
  }
  function step(dir) {
    const q = S.queue.length ? S.queue : [...stations.keys()];
    const at = S.current ? q.indexOf(S.current.id) : -1;
    const next = at < 0 ? 0 : (at + dir + q.length) % q.length;
    tune(lookup(q[next]));
  }

  /* ---------------------------------------------------------------- now playing */
  let metaRequest = 0;
  function pollTitle(token, delay) {
    clearTimeout(S.metaTimer);
    if (!native || !S.current || S.current.hls) return;
    S.metaTimer = setTimeout(() => {
      if (token !== S.token) return;
      metaRequest = token;
      native.requestTitle(S.current.url, token);
    }, delay);
  }

  window.tvTitle = (id, raw) => {
    if (id !== S.token || id !== metaRequest) return;
    if (raw !== null) applyTitle(raw);
    pollTitle(id, raw === null ? 45000 : 15000);
  };

  async function applyTitle(raw) {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (text === np.raw || !text) return;
    np.raw = text;
    np.art = ''; np.lyrics = ''; np.artist = ''; np.title = '';
    const station = S.current;
    const ownName = [station.name, station.call].some((n) => n && n.toLowerCase() === text.toLowerCase());
    if (text.length < 3 || ownName || /^(commercial|advertis|ad break|spot|station id|sweeper|promo|jingle|unknown|n\/a|live)\b/i.test(text)) { renderNow(); return; }
    const at = text.indexOf(' - ');
    np.artist = at > 0 ? text.slice(0, at).trim() : '';
    np.title = at > 0 ? text.slice(at + 3).trim() : text;
    const last = S.songs[0];
    if (!last || last.artist !== np.artist || last.title !== np.title) {
      S.songs.unshift({ artist: np.artist, title: np.title, station: station.call || station.name, at: Date.now() });
      S.songs = S.songs.slice(0, 200);
      store.set('songs', S.songs);
      if (S.tab === 'songs') renderList();
    }
    renderNow();
    if (!np.artist) return;

    const clean = (s) => s.replace(/\s*[([](feat|ft|with)\.?[^)\]]*[)\]]/ig, '').replace(/\s+(feat|ft)\.?\s.+$/i, '').trim();
    const artist = clean(np.artist), title = clean(np.title);
    fetchJSON('https://itunes.apple.com/search?media=music&entity=song&limit=1&term=' + encodeURIComponent(artist + ' ' + title)).then((d) => {
      const hit = d && d.results && d.results[0];
      if (np.raw === text && hit && hit.artworkUrl100) { np.art = hit.artworkUrl100.replace('100x100bb', '300x300bb'); renderNow(); }
    });
    const d = await fetchJSON('https://lrclib.net/api/get?' + new URLSearchParams({ artist_name: artist, track_name: title }));
    if (np.raw === text && d) {
      np.lyrics = d.instrumental ? '♪ Instrumental ♪' : d.plainLyrics || String(d.syncedLyrics || '').replace(/^\[[^\]]*\]\s?/gm, '');
    }
  }

  /* ---------------------------------------------------------------- sleep timer, lyrics */
  function cycleSleep() {
    S.sleepIdx = (S.sleepIdx + 1) % SLEEP.length;
    S.sleepEnd = SLEEP[S.sleepIdx] ? Date.now() + SLEEP[S.sleepIdx] * 60000 : 0;
    sleepTick();
  }
  function sleepTick() {
    if (S.sleepEnd) {
      const left = S.sleepEnd - Date.now();
      if (left <= 0) {
        S.sleepEnd = 0; S.sleepIdx = 0;
        halt('stopped');
        audio.volume = 1;
        say('Sleep timer finished — playback stopped');
      } else {
        audio.volume = Math.min(1, left / 15000);
      }
    } else {
      audio.volume = 1;
    }
    $('bSleep').textContent = S.sleepEnd ? 'Sleep: ' + Math.ceil((S.sleepEnd - Date.now()) / 60000) + ' min' : 'Sleep: off';
  }

  function openLyrics() {
    if (!np.lyrics) { say(np.title ? 'No lyrics found for this song' : 'No song title from this station yet'); return; }
    $('lyrTitle').textContent = np.artist + ' — ' + np.title;
    $('lyrText').textContent = np.lyrics;
    $('overlay').hidden = false;
    $('lyrText').scrollTop = 0;
    document.activeElement.blur();
  }
  function closeLyrics() {
    $('overlay').hidden = true;
    focus($('bLyrics'));
  }

  /* ---------------------------------------------------------------- remote control */
  const tabButton = () => document.querySelector('.tab.on');
  function focus(el) {
    if (!el) return;
    el.focus({ preventScroll: true });
    if (el.closest('#list')) el.scrollIntoView({ block: 'nearest' });
  }

  /* Picks the closest focusable element in the pressed direction. */
  function neighbor(from, dir) {
    const a = from.getBoundingClientRect();
    const vertical = dir === 'ArrowUp' || dir === 'ArrowDown';
    const sign = dir === 'ArrowDown' || dir === 'ArrowRight' ? 1 : -1;
    let best = null, bestScore = Infinity;
    document.querySelectorAll('.f').forEach((el) => {
      if (el === from || el.hidden) return;
      const b = el.getBoundingClientRect();
      const ahead = vertical
        ? (sign > 0 ? b.top - a.bottom : a.top - b.bottom)
        : (sign > 0 ? b.left - a.right : a.left - b.right);
      if (ahead < -2) return;
      const gap = vertical
        ? Math.max(0, b.left - a.right, a.left - b.right)
        : Math.max(0, b.top - a.bottom, a.top - b.bottom);
      const drift = vertical ? Math.abs(b.left - a.left) : Math.abs(b.top - a.top);
      const score = ahead + gap * 3 + drift * 0.1;
      if (score < bestScore) { best = el; bestScore = score; }
    });
    return best;
  }

  function move(dir) {
    const from = document.activeElement;
    if (!from || !from.classList.contains('f')) { focus(tabButton()); return; }
    // Inside the list, Up/Down walk rows and load the next page near the end.
    if (from.classList.contains('row') && (dir === 'ArrowDown' || dir === 'ArrowUp')) {
      const rows = [...$('list').querySelectorAll('.row')];
      const at = rows.indexOf(from);
      if (dir === 'ArrowDown') {
        const total = S.tab === 'songs' ? S.songs.length : S.queue.length;
        if (at >= rows.length - 3 && rows.length < total) { S.shown += PAGE; renderList(); }
        focus($('list').querySelectorAll('.row')[at + 1]);
      } else {
        focus(at > 0 ? rows[at - 1] : ($('fState').hidden ? tabButton() : $('fState')));
      }
      return;
    }
    // Coming from the player panel, return to the station that was last highlighted.
    if (dir === 'ArrowLeft' && from.closest('aside') && from.getBoundingClientRect().left < 680) {
      focus(lastRow && lastRow.isConnected ? lastRow : $('list').querySelector('.row'));
      return;
    }
    focus(neighbor(from, dir));
  }

  let lastRow = null;
  document.addEventListener('focusin', (e) => { if (e.target.classList.contains('row')) lastRow = e.target; });

  window.tvBack = () => {
    if (!$('overlay').hidden) { closeLyrics(); return true; }
    const search = $('search');
    if (!search.readOnly) { search.blur(); focus(search); return true; }
    if (S.q) { S.q = ''; search.value = ''; S.shown = PAGE; renderList(); return true; }
    if (document.activeElement !== tabButton()) { focus(tabButton()); return true; }
    return false;
  };

  window.tvKey = (key) => {
    if (key === 'playpause') togglePlay();
    else if (key === 'play') { if (!isPlaying()) togglePlay(); }
    else if (key === 'pause') halt('paused');
    else if (key === 'stop') halt('stopped');
    else if (key === 'next') step(1);
    else if (key === 'prev') step(-1);
    else if (key === 'menu') {
      const el = document.activeElement;
      toggleFav(el && el.dataset.id ? lookup(el.dataset.id) : S.current);
    }
  };

  document.addEventListener('keydown', (e) => {
    if (!$('overlay').hidden) {
      if (e.key === 'ArrowDown') $('lyrText').scrollTop += 120;
      else if (e.key === 'ArrowUp') $('lyrText').scrollTop -= 120;
      else if (e.key === 'Enter' || e.key === 'Escape') closeLyrics();
      e.preventDefault();
      return;
    }
    const search = $('search');
    if (e.target === search) {
      // The keyboard opens only when Select is pressed, not when focus passes over the box.
      if (e.key === 'Enter') {
        e.preventDefault();
        if (search.readOnly) { search.readOnly = false; search.blur(); search.focus(); search.click(); }
        else { search.blur(); focus($('list').querySelector('.row') || search); }
        return;
      }
      if (!search.readOnly && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
    }
    if (e.key.startsWith('Arrow')) { e.preventDefault(); move(e.key); }
    else if (e.key === 'Escape') window.tvBack();
    // Desktop-browser stand-ins for the remote, handy when testing.
    else if (!native && e.key === 'm') window.tvKey('menu');
  });

  $('search').addEventListener('input', (e) => { S.q = e.target.value.trim(); S.shown = PAGE; renderList(); });
  $('search').addEventListener('blur', (e) => {
    // Deferred so the blur/focus pair that opens the keyboard doesn't re-lock the box.
    setTimeout(() => { if (document.activeElement !== e.target) e.target.readOnly = true; }, 0);
  });

  $('tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab) return;
    S.tab = tab.dataset.tab; S.shown = PAGE;
    renderFilters(); renderList(); focus(tab);
  });
  $('filters').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    const key = chip.id.slice(1).toLowerCase();
    const options = FILTERS[key];
    const at = options.findIndex((o) => o[0] === S.filter[key]);
    S.filter[key] = options[(at + 1) % options.length][0];
    store.set('tvFilter', S.filter);
    S.shown = PAGE;
    renderFilters(); renderList();
  });
  $('list').addEventListener('click', (e) => {
    const row = e.target.closest('.row');
    if (!row) return;
    if (row.dataset.id) tune(lookup(row.dataset.id));
  });
  $('bPlay').addEventListener('click', togglePlay);
  $('bPrev').addEventListener('click', () => step(-1));
  $('bNext').addEventListener('click', () => step(1));
  $('bFav').addEventListener('click', () => toggleFav(S.current));
  $('bLyrics').addEventListener('click', openLyrics);
  $('bSleep').addEventListener('click', cycleSleep);
  setInterval(sleepTick, 1000);

  /* ---------------------------------------------------------------- start */
  seed();
  renderFilters();
  renderList();
  renderNow();
  focus($('list').querySelector('.row') || tabButton());
  if (S.lastId && lookup(S.lastId)) tune(lookup(S.lastId));
  refreshDirectory();
})();
