(() => {
  'use strict';

  /* ------------------------------------------------------------------ constants */
  const STATES = { PA: 'Pennsylvania', NY: 'New York', NJ: 'New Jersey', DE: 'Delaware' };
  const STATE_CODES = Object.keys(STATES);
  const MIRRORS = [
    'https://all.api.radio-browser.info',
    'https://fr1.api.radio-browser.info',
    'https://at1.api.radio-browser.info',
    'https://de1.api.radio-browser.info'
  ];
  const PAGE_SIZE = 500;
  const MAX_ROWS = 1500;
  const CONNECT_TIMEOUT_MS = 20000;
  const HISTORY_MAX = 60;

  const GENRES = {
    news: { label: 'News / Talk / Sports', re: /news|talk|sport|politic|espn|cbs|fox|weather|comedy/i },
    rock: { label: 'Rock / Alternative', re: /rock|alternative|\balt\b|indie|metal|punk|grunge|classic hits|oldies/i },
    pop: { label: 'Hip-Hop / R&B / Pop', re: /hip.?hop|\brap\b|r&b|rnb|soul|\bpop\b|top ?40|dance|urban|hits|latin|reggae|country/i },
    pub: { label: 'Public / NPR / Classical / Jazz', re: /npr|public|classical|jazz|college|universit|community|opera|folk|americana|eclectic|blues|variety|freeform/i }
  };

  const CALL_STOP = new Set(['WORD', 'WORK', 'WEST', 'WELL', 'WILL', 'WITH', 'WHAT', 'WHEN', 'WIDE', 'WILD', 'WIND', 'WINE', 'WEEK', 'WAY', 'WOW', 'WEB', 'KIDS', 'KING', 'KIND', 'KICK', 'WAVE', 'WARM', 'WORLD', 'KEY']);

  const FALLBACK_ART = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="#DCE8F4"/>' +
    '<g stroke="#1D4E89" stroke-width="2.4" fill="none" stroke-linecap="round"><path d="M24 17v24M24 17l-8 24M24 17l8 24M18.5 31h11M20.5 25h7"/>' +
    '<path d="M16 12a11 11 0 000 10M32 12a11 11 0 010 10M11.5 8.5a17 17 0 000 17M36.5 8.5a17 17 0 010 17" stroke="#E87A1E"/></g>' +
    '<circle cx="24" cy="15" r="2.6" fill="#E87A1E"/></svg>'
  );

  const CURATED = [
    ['WXPN', '88.5', 'FM', 'PA', 'Philadelphia', 'public,adult alternative,npr', 'MP3', 128, 'https://wxpnhi.xpn.org/xpnhi', 'https://xpn.org'],
    ['WNYC 93.9 FM', '93.9', 'FM', 'NY', 'New York', 'news,talk,npr', 'AAC+', 64, 'https://fm939.wnyc.org/wnycfm.aac', 'https://www.wnyc.org'],
    ['WBGO Jazz 88.3', '88.3', 'FM', 'NJ', 'Newark', 'jazz,public', 'MP3', 128, 'https://ais-sa8.cdnstream1.com/3629_128.mp3', 'https://www.wbgo.org'],
    ['WFMU', '91.1', 'FM', 'NJ', 'Jersey City', 'freeform,eclectic,college', 'MP3', 128, 'https://stream2.wfmu.org/freeform-128k', 'https://wfmu.org'],
    ['WDEL', '101.7', 'FM', 'DE', 'Wilmington', 'news,talk', 'MP3', 64, 'https://stream.wdel.com/wdel', 'https://www.wdel.com'],
    ['WRTI Classical', '90.1', 'FM', 'PA', 'Philadelphia', 'classical,public', 'MP3', 128, 'https://wrti-live.streamguys1.com/classical-mp3', 'https://wrti.org'],
    ['WRTI Jazz', '90.1', 'FM', 'PA', 'Philadelphia', 'jazz,public', 'MP3', 128, 'https://wrti-live.streamguys1.com/jazz-mp3', 'https://wrti.org'],
    ['WFUV', '90.7', 'FM', 'NY', 'Bronx', 'adult alternative,college,public', 'MP3', 128, 'https://onair.wfuv.org/onair-aacplus', 'https://wfuv.org'],
    ['WDVR', '89.7', 'FM', 'NJ', 'Sergeantsville', 'community,folk,eclectic', 'MP3', 192, 'https://listen.wdvrfm.org/main', 'https://wdvrfm.org'],
    ['WQXR', '105.9', 'FM', 'NY', 'New York', 'classical,public', 'MP3', 128, 'https://stream.wqxr.org/wqxr', 'https://www.wqxr.org'],
    ['WPRB', '103.3', 'FM', 'NJ', 'Princeton', 'college,eclectic,rock', 'AAC', 96, 'https://wprb.streamguys1.com/live', 'https://wprb.com'],
    ['WHYY', '90.9', 'FM', 'PA', 'Philadelphia', 'news,public,npr', 'MP3', 64, 'https://whyy.streamguys1.com/whyy-mp3', 'https://whyy.org'],
    ['WKDU', '91.7', 'FM', 'PA', 'Philadelphia', 'college,eclectic', 'MP3', 128, 'https://streams.wkdu.org/listen.mp3', 'https://wkdu.org'],
    ['WABC', '770', 'AM', 'NY', 'New York', 'news,talk,politics', 'MP3', 96, 'https://playerservices.streamtheworld.com/api/livestream-redirect/WABCAM.mp3', 'https://www.wabcradio.com'],
    ['WBAI', '99.5', 'FM', 'NY', 'New York', 'public,talk,community', 'MP3', 64, 'https://stream.wbai.org:8000/wbai_128', 'https://www.wbai.org'],
    ['WSOU', '89.5', 'FM', 'NJ', 'South Orange', 'rock,metal,college', 'HLS', 0, 'https://d3byg0ij92yqk6.cloudfront.net/streamWSOU1.m3u8', 'https://wsou.net']
  ];

  /* ------------------------------------------------------------------ helpers */
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem('hs.' + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem('hs.' + key, JSON.stringify(value)); } catch (e) { /* storage full or disabled */ }
    }
  };
  const urlKey = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');

  const ICONS = {
    play: '<path d="M8 5v14l11-7z"/>',
    pause: '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>',
    stop: '<path d="M6 6h12v12H6z"/>',
    prev: '<path d="M6 6h2v12H6zM20 6v12L9.5 12z"/>',
    next: '<path d="M16 6h2v12h-2zM4 6v12l10.5-6z"/>',
    shuffle: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3"/></g>',
    repeat: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11V9a3 3 0 013-3h12m0 0l-3-3m3 3l-3 3M20 13v2a3 3 0 01-3 3H5m0 0l3 3m-3-3l3-3"/></g>',
    vol: '<path d="M4 9v6h4l5 4V5L8 9z"/><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M16 8a5 5 0 010 8M18.5 5.5a9 9 0 010 13"/></g>',
    mute: '<path d="M4 9v6h4l5 4V5L8 9z"/><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M16 9l5 6M21 9l-5 6"/></g>',
    clock: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></g>',
    rec: '<circle cx="12" cy="12" r="6"/>',
    gear: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></g>',
    mini: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/></g><rect x="12" y="12" width="7" height="5" rx="1"/>',
    eq: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 4v16M12 4v16M18 4v16"/></g><circle cx="6" cy="14" r="2.4"/><circle cx="12" cy="8" r="2.4"/><circle cx="18" cy="15" r="2.4"/>',
    chevron: '<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></g>'
  };
  const icon = (name, size) => '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="currentColor" aria-hidden="true">' + ICONS[name] + '</svg>';

  /* ------------------------------------------------------------------ station parsing */
  function parseMeta(name, tags) {
    const text = name + ' ' + tags.join(' ');
    let call = '';
    const callMatch = name.match(/\b([WK][A-Z]{2,3})(?=$|[^A-Za-z])/);
    if (callMatch && !CALL_STOP.has(callMatch[1])) call = callMatch[1];

    let freq = '';
    let band = '';
    const fm = text.match(/(?<![\d.])(8[7-9]|9\d|10[0-7])\.(\d)(?!\d)/);
    if (fm) {
      const value = parseFloat(fm[1] + '.' + fm[2]);
      if (value >= 87.5 && value <= 107.9) { freq = fm[1] + '.' + fm[2]; band = 'FM'; }
    }
    const hasAM = /\bAM\b/.test(text);
    const hasFM = /\bFM\b/i.test(text);
    if (!band) {
      const am = text.match(/(?<![\d.])(5[3-9]0|[6-9]\d0|1[0-6]\d0|1700)(?![\d.])/);
      if (am && (call || hasAM || /khz/i.test(text))) { freq = am[1]; band = 'AM'; }
    }
    if (!band && hasFM) band = 'FM';
    if (!band && hasAM) band = 'AM';
    return { call, freq, band };
  }

  function normalize(raw) {
    const tags = String(raw.tags || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 10);
    const name = String(raw.name || '').replace(/\s+/g, ' ').trim();
    const meta = parseMeta(name, tags);
    return {
      id: raw.id,
      name,
      call: raw.call || meta.call,
      freq: raw.freq || meta.freq,
      band: raw.band || meta.band,
      state: raw.state,
      city: raw.city || '',
      tags,
      codec: String(raw.codec || '').toUpperCase().replace('AAC+', 'AAC+'),
      bitrate: parseInt(raw.bitrate, 10) || 0,
      url: raw.url,
      homepage: raw.homepage || '',
      favicon: raw.favicon || '',
      clicks: parseInt(raw.clicks, 10) || 0,
      hls: !!raw.hls || /\.m3u8(\?|$)/i.test(raw.url || ''),
      custom: !!raw.custom
    };
  }

  function fromSeed(r) {
    return normalize({ id: r.i, name: r.n, state: r.s, tags: r.t, codec: r.c, bitrate: r.b, url: r.u, homepage: r.h, favicon: r.f, clicks: r.k, hls: r.l });
  }

  function fromApi(r, code) {
    return normalize({ id: r.stationuuid, name: r.name, state: code, tags: r.tags, codec: r.codec, bitrate: r.bitrate, url: r.url_resolved || r.url, homepage: r.homepage, favicon: r.favicon, clicks: r.clickcount, hls: r.hls === 1 });
  }

  function fromIheart(r, clicks) {
    return normalize({ id: r.i, name: r.n, call: /^[WK][A-Z]{2,3}$/.test(r.c) ? r.c : '', freq: r.q, band: r.d === 'AM' || r.d === 'FM' ? r.d : '', state: r.s, city: r.y, tags: r.t, codec: '', bitrate: 0, url: r.u, homepage: r.h, favicon: r.f, clicks: clicks || 500, hls: /\.m3u8/i.test(r.u) });
  }

  function fromCurated(row, index) {
    const [name, freq, band, state, city, tags, codec, bitrate, url, homepage] = row;
    return normalize({ id: 'curated-' + index, name: name + ' ' + freq + (band === 'FM' ? ' FM' : ' AM'), call: name.match(/^[WK][A-Z]{2,3}/)[0], freq, band, state, city, tags, codec, bitrate, url, homepage, clicks: 100000 - index });
  }

  function genreOf(st) {
    const text = st.name + ' ' + st.tags.join(' ');
    return Object.keys(GENRES).filter((k) => GENRES[k].re.test(text));
  }

  /* ------------------------------------------------------------------ state */
  const defaultFolders = () => ['Morning Commute', 'Philly & NJ Rock', 'NY Talk'].map((name, i) => ({ id: 'f-default-' + i, name, ids: [] }));

  const S = {
    stations: new Map(),
    urls: new Set(),
    saved: store.get('saved', {}),
    custom: store.get('custom', []),
    favs: store.get('favs', []),
    history: store.get('history', []),
    presets: store.get('presets', new Array(12).fill(null)),
    folders: store.get('folders', null) || defaultFolders(),
    settings: Object.assign({ volume: 0.8, muted: false, shuffle: false, repeat: 'off', leftCollapsed: false, hideOffline: true, theme: 'system', resume: false, hotkeys: true, lastStationId: '', updateRepo: '', autoUpdate: true, lastUpdateCheck: 0, fx: { eq: { on: false, preset: 'flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, leveler: { on: false, level: 'medium' }, vis: 'off', disabled: false } }, store.get('settings', {})),
    offsets: { PA: 0, NY: 0, NJ: 0, DE: 0 },
    exhausted: { PA: false, NY: false, NJ: false, DE: false },
    loading: {},
    current: null,
    status: 'idle',
    queue: [],
    ui: { tab: 'tuner', folderId: null, states: new Set(), band: 'all', genre: 'all', sort: 'clicks', q: '', songsLiked: false },
    token: 0,
    hls: null,
    timer: null,
    metaTimer: null,
    metaAbort: null,
    metaToken: -1,
    retries: 0,
    retryTimer: null,
    sleepEnd: 0,
    sleepTick: null,
    health: store.get('health', {}),
    scan: { running: false, done: 0, total: 0, dead: 0, abort: false },
    songs: store.get('songs', []),
    extra: store.get('extra', []),
    version: '',
    updating: false,
    lastLoadFailed: false
  };
  if (S.presets.length !== 12) S.presets = new Array(12).fill(null);
  if (!store.get('folders', null)) store.set('folders', S.folders);

  const audio = $('audio');
  const fx = { ctx: null, src: null, pre: null, filters: [], comp: null, makeup: null, analyser: null, master: null, td: null, fd: null, silent: 0, verified: false, dog: null };
  const lookup = (id) => S.stations.get(id) || S.saved[id] || null;

  function persistSaved(st) {
    S.saved[st.id] = st;
    store.set('saved', S.saved);
  }

  function addStation(st) {
    if (!st || !st.id || !st.url || !STATES[st.state]) return false;
    const key = urlKey(st.url);
    if (S.stations.has(st.id) || S.urls.has(key)) return false;
    S.stations.set(st.id, st);
    S.urls.add(key);
    return true;
  }

  /* ------------------------------------------------------------------ directory */
  async function getJSON(path) {
    let lastError = null;
    for (const base of MIRRORS) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      try {
        const res = await fetch(base + path, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return await res.json();
      } catch (err) {
        lastError = err;
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastError || new Error('No mirror reachable');
  }

  async function loadState(code) {
    if (S.loading[code] || S.exhausted[code]) return 0;
    S.loading[code] = true;
    setStatus('Loading ' + STATES[code] + ' stations from Radio Browser…');
    renderControlsAndList();
    let added = 0;
    try {
      const params = new URLSearchParams({
        countrycode: 'US', state: STATES[code], hidebroken: 'true', order: 'clickcount', reverse: 'true',
        limit: String(PAGE_SIZE), offset: String(S.offsets[code])
      });
      S.lastLoadFailed = false;
      const rows = await getJSON('/json/stations/search?' + params.toString());
      S.offsets[code] += rows.length;
      if (rows.length < PAGE_SIZE) S.exhausted[code] = true;
      for (const r of rows) {
        if (code === 'DE' && /ohio|\bOH\b|maryland|\bMD\b|georgia|\bGA\b/i.test(r.state || '')) continue;
        const station = fromApi(r, code);
        if (addStation(station)) { added++; S.extra.push(station); }
      }
      if (added) store.set('extra', S.extra.slice(-2500));
      setStatus(STATES[code] + ': ' + added + ' new stations added' + (S.exhausted[code] ? ' (end of directory)' : ''));
    } catch (err) {
      S.lastLoadFailed = true;
      setStatus('Directory unreachable for ' + STATES[code] + ' — using bundled stations');
    } finally {
      S.loading[code] = false;
    }
    renderAll();
    return added;
  }

  function seedLocal() {
    CURATED.forEach((row, i) => addStation(fromCurated(row, i)));
    (window.HS_FOUND || []).forEach((r) => addStation(fromIheart(r, 100000)));
    (window.HS_IHEART || []).forEach((r) => addStation(fromIheart(r)));
    (window.HS_SEED || []).forEach((r) => addStation(fromSeed(r)));
    S.extra.forEach((st) => { if (st && st.id && st.url && STATES[st.state]) addStation(st); });
    S.custom.forEach((c) => { addStation(normalize(c)); });
    for (const code of STATE_CODES) {
      S.offsets[code] = 0;
    }
  }

  /* ------------------------------------------------------------------ filtering */
  function matchesQuery(st, q) {
    if (!q) return true;
    const hay = (st.name + ' ' + st.call + ' ' + st.freq + ' ' + st.city + ' ' + st.tags.join(' ') + ' ' + st.state + ' ' + st.band).toLowerCase();
    return q.split(/\s+/).every((part) => hay.includes(part));
  }

  function applyFilters(list, sortable, hideDead) {
    const u = S.ui;
    const skipDead = hideDead && S.settings.hideOffline !== false;
    let out = list.filter((st) => {
      if (skipDead && isDead(st) && !isCurrent(st)) return false;
      if (u.states.size && !u.states.has(st.state)) return false;
      if (u.band !== 'all' && st.band !== u.band) return false;
      if (u.genre !== 'all' && !genreOf(st).includes(u.genre)) return false;
      return matchesQuery(st, u.q);
    });
    if (sortable) {
      const label = (st) => (st.call || st.name).toLowerCase();
      if (u.sort === 'az') out = out.sort((a, b) => label(a).localeCompare(label(b)));
      else if (u.sort === 'bitrate') out = out.sort((a, b) => b.bitrate - a.bitrate || b.clicks - a.clicks);
      else out = out.sort((a, b) => b.clicks - a.clicks);
    }
    return out;
  }

  const idsToStations = (ids) => ids.map(lookup).filter(Boolean);

  /* ------------------------------------------------------------------ rendering: tables */
  const bandBadge = (st) => '<span class="badge b-' + (st.band || 'WEB') + '">' + (st.band || 'WEB') + '</span>';
  const stateBadge = (st) => '<span class="badge st st-' + esc(st.state) + '">' + esc(st.state) + '</span>';
  const qualityText = (st) => (st.codec || 'Stream') + (st.bitrate ? ' • ' + st.bitrate + 'k' : st.hls ? ' • HLS' : '');
  const displayTitle = (st) => (st.call && !st.name.toUpperCase().includes(st.call) ? st.call + ' — ' + st.name : st.name);

  function isCurrent(st) { return S.current && S.current.id === st.id; }
  function isActivePlay(st) { return isCurrent(st) && (S.status === 'live' || S.status === 'connecting' || S.status === 'buffering'); }

  function rowHtml(st, opts) {
    const fav = S.favs.includes(st.id);
    const freqText = st.freq ? st.freq + (st.band ? ' ' + st.band : '') : '';
    const sub = [freqText, st.city].filter(Boolean).join(' · ');
    const tags = st.tags.slice(0, 3).join(', ');
    const last = opts && opts.removeFrom
      ? '<button class="act" data-act="remove" title="Remove from this preset folder">✕ Remove</button>'
      : '<button class="act" data-act="addpreset" title="Add to a preset">+ Preset</button>';
    const site = st.homepage ? '<button class="act" data-act="site" title="Open station website">↗</button>' : '';
    const del = st.custom ? '<button class="act" data-act="del" title="Delete custom station">🗑</button>' : '';
    return '<tr data-id="' + esc(st.id) + '" class="' + (isCurrent(st) ? 'playing' : '') + (isDead(st) ? ' offline' : '') + '">' +
      '<td class="c-play"><button class="rowplay" data-act="play" title="Play">' + icon(isActivePlay(st) ? 'pause' : 'play', 12) + '</button></td>' +
      '<td><div class="nm" title="' + esc(st.name) + '">' + esc(displayTitle(st)) + '</div>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') + '</td>' +
      '<td class="c-band">' + bandBadge(st) + '</td>' +
      '<td class="c-state">' + stateBadge(st) + '</td>' +
      '<td class="c-tags" title="' + esc(st.tags.join(', ')) + '">' + esc(tags || '—') + '</td>' +
      '<td class="c-q">' + esc(qualityText(st)) + (isDead(st) ? '<span class="badge off" title="Last stream check failed">offline</span>' : '') + '</td>' +
      '<td class="c-act"><button class="act fav ' + (fav ? 'on' : '') + '" data-act="fav" title="' + (fav ? 'Remove favorite' : 'Add to favorites') + '">' + (fav ? '★' : '☆') + '</button>' + last + site + del + '</td></tr>';
  }

  const THEAD = '<thead><tr><th></th><th>Call Sign / Station Name</th><th>Band</th><th>State</th><th>Genre / Tags</th><th>Quality</th><th>Actions</th></tr></thead>';

  function tableHtml(list, opts) {
    if (!list.length) return '<div class="empty">No stations match the current filters.</div>';
    const shown = list.slice(0, MAX_ROWS);
    const more = list.length > shown.length ? '<div class="empty">Showing the first ' + MAX_ROWS + ' of ' + list.length + ' — refine your search to narrow down.</div>' : '';
    return '<table>' + THEAD + '<tbody>' + shown.map((st) => rowHtml(st, opts)).join('') + '</tbody></table>' + more;
  }

  function loadMoreHtml(codes) {
    const buttons = codes.map((code) => {
      const label = S.loading[code] ? 'Loading…' : S.exhausted[code] ? STATES[code] + ' — all loaded' : 'Load More ' + code + ' Stations';
      return '<button class="btn" data-more="' + code + '"' + (S.loading[code] || S.exhausted[code] ? ' disabled' : '') + '>' + label + '</button>';
    });
    return '<div class="more"><span class="sub">Live directory:</span>' + buttons.join('') + '</div>';
  }

  function renderList() {
    const el = $('content');
    const keepScroll = el.scrollTop;
    const u = S.ui;
    $('controls').style.display = u.tab === 'songs' ? 'none' : '';
    const visibleCodes = u.states.size ? STATE_CODES.filter((c) => u.states.has(c)) : STATE_CODES;
    let html = '';
    let queue = [];

    if (u.tab === 'tuner') {
      const list = applyFilters([...S.stations.values()], true, true);
      queue = list.map((s) => s.id);
      html = tableHtml(list) + loadMoreHtml(visibleCodes);
    } else if (u.tab === 'states') {
      const parts = [];
      for (const code of visibleCodes) {
        const list = applyFilters([...S.stations.values()].filter((s) => s.state === code), true, true);
        queue = queue.concat(list.map((s) => s.id));
        parts.push('<div class="sec-h">' + esc(STATES[code]) + ' (' + code + ') <span class="sub" style="color:#DCE8F6">' + list.length + ' stations</span>' +
          '<button class="btn" data-more="' + code + '"' + (S.loading[code] || S.exhausted[code] ? ' disabled' : '') + '>' +
          (S.loading[code] ? 'Loading…' : S.exhausted[code] ? 'All loaded' : 'Load More') + '</button></div>' + tableHtml(list));
      }
      html = parts.join('');
    } else if (u.tab === 'favs') {
      const list = applyFilters(idsToStations(S.favs), true);
      queue = list.map((s) => s.id);
      html = S.favs.length ? tableHtml(list) : '<div class="empty">No favorite stations yet — click the ☆ next to any station to save it here.</div>';
    } else if (u.tab === 'recent') {
      const list = applyFilters(idsToStations(S.history), false);
      queue = list.map((s) => s.id);
      html = S.history.length ? tableHtml(list) : '<div class="empty">Nothing played yet. Tune in to a station and it will show up here.</div>';
    } else if (u.tab === 'songs') {
      html = songsHtml();
    } else if (u.tab === 'presets') {
      const folder = S.folders.find((f) => f.id === u.folderId) || S.folders[0] || null;
      if (folder) u.folderId = folder.id;
      const chips = S.folders.map((f) =>
        '<span class="chip ' + (folder && f.id === folder.id ? 'on' : '') + '" data-folder="' + esc(f.id) + '">' + esc(f.name) + ' (' + f.ids.length + ') <span class="x" data-delfolder="' + esc(f.id) + '" title="Delete folder">✕</span></span>'
      ).join('') + '<button class="btn primary" data-newfolder="1">+ New Preset</button>';
      let body = '<div class="empty">Create a preset folder to organise your stations.</div>';
      if (folder) {
        const list = applyFilters(idsToStations(folder.ids), false);
        queue = list.map((s) => s.id);
        body = folder.ids.length ? tableHtml(list, { removeFrom: folder.id }) : '<div class="empty">“' + esc(folder.name) + '” is empty. Use “+ Preset” on any station to add it here.</div>';
      }
      html = '<div class="folders">' + chips + '</div>' + body;
    }

    S.queue = queue;
    el.innerHTML = html;
    el.scrollTop = keepScroll;
    $('statusCount').textContent = S.stations.size + ' stations loaded • ' + S.favs.length + ' favorites';
  }

  function markRows() {
    document.querySelectorAll('#content tr[data-id]').forEach((tr) => {
      const st = lookup(tr.dataset.id);
      if (!st) return;
      tr.classList.toggle('playing', isCurrent(st));
      const btn = tr.querySelector('.rowplay');
      if (btn) btn.innerHTML = icon(isActivePlay(st) ? 'pause' : 'play', 12);
    });
  }

  /* ------------------------------------------------------------------ rendering: chrome */
  function renderTabs() {
    document.querySelectorAll('#tabs .tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === S.ui.tab));
  }

  function renderControls() {
    const u = S.ui;
    $('statePills').innerHTML = '<button data-pill="all" class="' + (u.states.size === 0 ? 'on' : '') + '">All</button>' +
      STATE_CODES.map((c) => '<button data-pill="' + c + '" class="' + (u.states.has(c) ? 'on' : '') + '">' + c + '</button>').join('');
    document.querySelectorAll('#bandSeg button').forEach((b) => b.classList.toggle('on', b.dataset.band === u.band));
    const sel = $('genreSel');
    if (!sel.options.length) {
      sel.innerHTML = '<option value="all">All Genres</option>' + Object.keys(GENRES).map((k) => '<option value="' + k + '">' + GENRES[k].label + '</option>').join('');
    }
    sel.value = u.genre;
    $('sortSel').value = u.sort;
    $('hideOffline').checked = S.settings.hideOffline !== false;
    renderScan();
  }

  function renderNav() {
    const u = S.ui;
    const all = [...S.stations.values()];
    const count = (fn) => all.filter(fn).length;
    const item = (kind, value, label, cnt, active) =>
      '<button class="nav-i ' + (active ? 'active' : '') + '" data-nav="' + kind + '" data-v="' + esc(value) + '"><span>' + esc(label) + '</span>' +
      (cnt != null ? '<span class="cnt">' + cnt + '</span>' : '') + '</button>';
    const tuner = u.tab === 'tuner' || u.tab === 'states';
    const regionActive = (code) => tuner && (code === 'all' ? u.states.size === 0 : u.states.size === 1 && u.states.has(code));

    let html = '<div class="nav-h">Regional Tuner</div>';
    html += item('region', 'all', 'All Tri-State & PA Stations', all.length, regionActive('all'));
    html += item('region', 'PA', 'Pennsylvania (PA)', count((s) => s.state === 'PA'), regionActive('PA'));
    html += item('region', 'NY', 'New York (NY)', count((s) => s.state === 'NY'), regionActive('NY'));
    html += item('region', 'NJ', 'New Jersey (NJ)', count((s) => s.state === 'NJ'), regionActive('NJ'));
    html += item('region', 'DE', 'Delaware (DE)', count((s) => s.state === 'DE'), regionActive('DE'));
    html += '<div class="nav-h">Band & Format Filters</div>';
    html += item('band', 'FM', 'FM Stations', count((s) => s.band === 'FM'), tuner && u.band === 'FM');
    html += item('band', 'AM', 'AM Stations', count((s) => s.band === 'AM'), tuner && u.band === 'AM');
    Object.keys(GENRES).forEach((k) => {
      html += item('genre', k, GENRES[k].label, count((s) => genreOf(s).includes(k)), tuner && u.genre === k);
    });
    html += '<div class="nav-h">My Collection</div>';
    html += item('favs', 'favs', 'Favorite Stations', S.favs.length, u.tab === 'favs');
    html += item('recent', 'recent', 'Recently Played', S.history.length, u.tab === 'recent');
    html += item('songs', 'songs', 'Song Log', S.songs.length, u.tab === 'songs' && !u.songsLiked);
    html += item('liked', 'liked', 'Liked Songs', S.songs.filter((s) => s.liked).length, u.tab === 'songs' && u.songsLiked);
    html += '<div class="nav-h">My Station Presets</div>';
    S.folders.forEach((f) => { html += item('folder', f.id, f.name, f.ids.length, u.tab === 'presets' && u.folderId === f.id); });
    html += '<button class="nav-i new" data-nav="newfolder">+ New Preset</button>';
    $('nav').innerHTML = html;
  }

  function renderControlsAndList() {
    renderTabs();
    renderControls();
    renderList();
  }

  function renderDeck() {
    const st = S.current;
    const art = $('lcdArt');
    const statusMap = {
      idle: ['STANDBY', ''],
      connecting: ['CONNECTING', 'busy'],
      buffering: ['BUFFERING', 'busy'],
      live: ['ON AIR', 'live'],
      paused: ['PAUSED', ''],
      stopped: ['STOPPED', ''],
      error: ['OFFLINE', 'bad']
    };
    const [label, cls] = statusMap[S.status];
    const onair = $('onair');
    onair.className = 'onair ' + cls;
    $('onairText').textContent = label;
    $('eq').classList.toggle('on', S.status === 'live');

    const playing = S.status === 'live' || S.status === 'connecting' || S.status === 'buffering';
    $('btnPlay').innerHTML = icon(playing ? 'pause' : 'play', 20);
    $('btnPlay').title = playing ? 'Pause' : 'Play';

    if (!st) {
      art.src = FALLBACK_ART;
      $('lcdTitle').textContent = 'Harmonic Stream';
      $('lcdSub').textContent = 'Select a station to start listening';
      $('lcdBadges').innerHTML = '';
      document.title = 'Harmonic Stream';
      return;
    }
    const wantedArt = st.favicon || FALLBACK_ART;
    if (art.dataset.src !== wantedArt) {
      art.dataset.src = wantedArt;
      art.src = wantedArt;
    }
    $('lcdTitle').textContent = displayTitle(st);
    const subMap = {
      connecting: S.retries ? 'Reconnecting… (attempt ' + S.retries + '/' + RETRY_DELAYS.length + ')' : 'Connecting to stream...',
      buffering: 'Buffering...',
      live: np.title ? '♪ ' + (np.artist ? np.artist + ' — ' : '') + np.title : [st.freq ? st.freq + ' ' + st.band : '', st.city, STATES[st.state]].filter(Boolean).join(' • '),
      paused: 'Paused — press play to re-tune',
      stopped: 'Stopped',
      error: null,
      idle: ''
    };
    if (S.status === 'error') $('lcdSub').innerHTML = 'Stream unavailable — <a id="tryNext">Try Next</a>';
    else $('lcdSub').textContent = subMap[S.status] || '';
    const bits = [stateBadgeLcd(st.state), '<span class="badge lcdb">' + esc(S.status === 'live' ? 'LIVE' : 'STREAM') + ' • ' + esc((st.bitrate ? st.bitrate + 'kbps ' : '') + (st.codec || (st.hls ? 'HLS' : 'AUDIO'))) + '</span>'];
    if (st.band) bits.unshift('<span class="badge lcdb">' + esc(st.freq ? st.freq + ' ' : '') + st.band + '</span>');
    $('lcdBadges').innerHTML = bits.join('');
    document.title = (S.status === 'live' ? '▶ ' : '') + displayTitle(st) + ' — Harmonic Stream';
  }

  const stateBadgeLcd = (code) => '<span class="badge st st-' + esc(code) + '">' + esc(code) + '</span>';

  function renderInfo() {
    const st = S.current;
    const box = $('info');
    if (!st) {
      box.innerHTML = '<div class="sub">No station tuned. Pick one from the list to see its details here.</div>';
      return;
    }
    const statusText = { idle: '—', connecting: 'Connecting…', buffering: 'Buffering…', live: 'Online — streaming', paused: 'Paused', stopped: 'Stopped', error: 'Unreachable' }[S.status];
    const folderOpts = S.folders.map((f) => '<option value="f:' + esc(f.id) + '">' + esc(f.name) + '</option>').join('');
    const slotOpts = S.presets.map((id, i) => '<option value="q:' + i + '">Slot ' + (i + 1) + (id && lookup(id) ? ' — ' + esc(lookup(id).call || lookup(id).name.slice(0, 14)) : '') + '</option>').join('');
    box.innerHTML = '<div class="big">' + esc(displayTitle(st)) + '</div>' +
      '<div>' + bandBadge(st) + ' ' + stateBadge(st) + '</div>' +
      '<dl><dt>Frequency</dt><dd>' + esc(st.freq ? st.freq + ' ' + st.band : '—') + '</dd>' +
      '<dt>City</dt><dd>' + esc(st.city || '—') + '</dd>' +
      '<dt>State</dt><dd>' + esc(STATES[st.state]) + '</dd>' +
      '<dt>Quality</dt><dd>' + esc(qualityText(st)) + '</dd>' +
      '<dt>Stream</dt><dd>' + esc(statusText) + '</dd>' +
      '<dt>Website</dt><dd>' + (st.homepage ? '<a data-site="1">' + esc(st.homepage.replace(/^https?:\/\/(www\.)?/, '').slice(0, 30)) + '</a>' : '—') + '</dd></dl>' +
      '<div class="tagrow">' + st.tags.slice(0, 8).map((t) => '<span class="tag">' + esc(t) + '</span>').join('') + '</div>' +
      '<div class="sub" title="' + esc(st.url) + '" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(st.url) + '</div>' +
      '<div class="savebar"><select id="saveSel"><optgroup label="Folders">' + folderOpts + '</optgroup><optgroup label="Quick-Tune">' + slotOpts + '</optgroup></select>' +
      '<button class="btn primary" id="saveBtn">Save to Presets</button></div>';
  }

  function renderQuick() {
    $('quick').innerHTML = S.presets.map((id, i) => {
      const st = id ? lookup(id) : null;
      const active = st && S.current && S.current.id === st.id;
      return '<button class="qbtn ' + (st ? '' : 'empty') + ' ' + (active ? 'active' : '') + '" data-slot="' + i + '" title="' + esc(st ? displayTitle(st) : 'Empty slot ' + (i + 1)) + '"><b>' + (i + 1) + '</b><span>' + esc(st ? (st.call || st.name) : '—') + '</span></button>';
    }).join('');
  }

  function renderTransport() {
    $('btnShuffle').classList.toggle('on', S.settings.shuffle);
    const rep = $('btnRepeat');
    rep.classList.toggle('on', S.settings.repeat !== 'off');
    rep.title = 'Repeat: ' + S.settings.repeat;
    rep.innerHTML = icon('repeat', 14) + (S.settings.repeat === 'one' ? '<span style="position:absolute;font:700 8px sans-serif;margin-top:1px">1</span>' : '');
    $('btnMute').innerHTML = icon(S.settings.muted || S.settings.volume === 0 ? 'mute' : 'vol', 14);
    $('volume').value = Math.round(S.settings.volume * 100);
    applyVolume();
    $('body').classList.toggle('left-collapsed', !!S.settings.leftCollapsed);
  }

  function renderAll() {
    renderNav();
    renderControlsAndList();
    renderDeck();
    renderInfo();
    renderQuick();
    renderNowPlaying();
    renderTransport();
  }

  function renderPlaybackChange() {
    renderDeck();
    renderInfo();
    renderQuick();
    renderNowPlaying();
    markRows();
  }

  let toastTimer = null;
  function setStatus(msg) {
    $('statusMsg').textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('statusMsg').textContent = 'Ready'; }, 6000);
  }

  /* ------------------------------------------------------------------ audio engine */
  function destroyEngine() {
    clearTimeout(S.timer);
    stopMeta();
    resetNowPlaying();
    if (S.hls) { try { S.hls.destroy(); } catch (e) { /* already gone */ } S.hls = null; }
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }

  function setPlayback(status) {
    S.status = status;
    const playing = status === 'live' || status === 'connecting' || status === 'buffering';
    window.hs.playerState({ playing, title: S.current ? displayTitle(S.current) : '' });
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = status === 'live' ? 'playing' : (status === 'idle' ? 'none' : 'paused');
    renderPlaybackChange();
  }

  const RETRY_DELAYS = [2000, 5000, 10000];

  function failStream(token) {
    if (token !== S.token) return;
    destroyEngine();
    if (S.current && S.retries < RETRY_DELAYS.length) {
      const delay = RETRY_DELAYS[S.retries];
      S.retries += 1;
      setPlayback('connecting');
      setStatus('Connection lost — reconnecting (' + S.retries + '/' + RETRY_DELAYS.length + ')…');
      S.retryTimer = setTimeout(() => {
        if (token === S.token && S.current) tune(S.current, { silent: true, retry: true });
      }, delay);
      return;
    }
    if (S.current) markHealth(S.current, false);
    setPlayback('error');
    setStatus('Stream unavailable: ' + (S.current ? displayTitle(S.current) : ''));
  }

  function pushHistory(st) {
    persistSaved(st);
    S.history = [st.id].concat(S.history.filter((id) => id !== st.id)).slice(0, HISTORY_MAX);
    store.set('history', S.history);
  }

  function tune(st, opts) {
    if (!st) return;
    const token = ++S.token;
    clearTimeout(S.retryTimer);
    if (fx.ctx && fx.ctx.state === 'suspended') fx.ctx.resume();
    if (!(opts && opts.retry)) S.retries = 0;
    destroyEngine();
    S.current = st;
    if (S.settings.lastStationId !== st.id) { S.settings.lastStationId = st.id; persistSaved(st); store.set('settings', S.settings); }
    setPlayback('connecting');
    if (!(opts && opts.silent)) {
      pushHistory(st);
      window.hs.stationTuned({ title: 'Tuned in: ' + (st.call || st.name), body: [displayTitle(st), st.freq ? st.freq + ' ' + st.band : '', STATES[st.state]].filter(Boolean).join(' • ') });
      renderNav();
    }
    if ('mediaSession' in navigator && window.MediaMetadata) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: displayTitle(st), artist: 'Harmonic Stream', album: STATES[st.state] });
    }

    S.timer = setTimeout(() => failStream(token), CONNECT_TIMEOUT_MS);
    const startPlayback = () => {
      const p = audio.play();
      if (p && p.catch) p.catch((err) => { if (err && err.name !== 'AbortError') failStream(token); });
    };

    if (st.hls && window.Hls && window.Hls.isSupported()) {
      const hls = new window.Hls({ enableWorker: true, lowLatencyMode: false, manifestLoadingMaxRetry: 2, levelLoadingMaxRetry: 2 });
      S.hls = hls;
      hls.on(window.Hls.Events.MANIFEST_PARSED, startPlayback);
      hls.on(window.Hls.Events.ERROR, (_e, data) => { if (data && data.fatal) failStream(token); });
      hls.loadSource(st.url);
      hls.attachMedia(audio);
    } else {
      audio.src = st.url;
      startPlayback();
    }
  }

  audio.addEventListener('playing', () => {
    if (S.current && S.status !== 'paused' && S.status !== 'stopped') {
      clearTimeout(S.timer);
      S.retries = 0;
      fx.verified = false;
      fx.silent = 0;
      markHealth(S.current, true);
      setPlayback('live');
      if (S.metaToken !== S.token) { S.metaToken = S.token; startMeta(S.current, S.token); }
    }
  });
  audio.addEventListener('waiting', () => { if (S.status === 'live') { setPlayback('buffering'); S.timer = setTimeout(() => failStream(S.token), CONNECT_TIMEOUT_MS * 1.5); } });
  audio.addEventListener('error', () => { if (audio.getAttribute('src')) failStream(S.token); });
  audio.addEventListener('ended', () => {
    if (S.settings.repeat === 'one' && S.current) tune(S.current, { silent: true });
    else step(1);
  });

  function pause() {
    if (!S.current) return;
    ++S.token;
    destroyEngine();
    setPlayback('paused');
  }

  function stop() {
    ++S.token;
    destroyEngine();
    setPlayback(S.current ? 'stopped' : 'idle');
  }

  function togglePlay() {
    const playing = S.status === 'live' || S.status === 'connecting' || S.status === 'buffering';
    if (playing) pause();
    else if (S.current) tune(S.current, { silent: S.status === 'paused' });
    else if (S.queue.length) tune(lookup(S.queue[0]));
  }

  function step(dir) {
    const q = S.queue.length ? S.queue : [...S.stations.keys()];
    if (!q.length) return;
    let idx = S.current ? q.indexOf(S.current.id) : -1;
    if (S.settings.shuffle && q.length > 1) {
      let n;
      do { n = Math.floor(Math.random() * q.length); } while (n === idx);
      idx = n;
    } else {
      idx += dir;
      if (idx >= q.length || idx < 0) {
        if (S.settings.repeat === 'off' && S.current && q.indexOf(S.current.id) !== -1) {
          setStatus(dir > 0 ? 'End of list' : 'Start of list');
          return;
        }
        idx = (idx + q.length) % q.length;
      }
    }
    tune(lookup(q[idx]));
  }

  function setVolume(v) {
    S.settings.volume = Math.min(1, Math.max(0, v));
    if (S.settings.volume > 0) S.settings.muted = false;
    store.set('settings', S.settings);
    renderTransport();
  }

  /* ------------------------------------------------------------------ sleep timer, alarm, recording */
  const REC_MAX_BYTES = 500 * 1024 * 1024;
  const rec = { active: false, ctrl: null, chunks: [], bytes: 0, start: 0, ext: 'mp3', type: 'audio/mpeg', station: null };

  const pad2 = (n) => String(n).padStart(2, '0');
  const clock = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60); };

  function renderTimers() {
    const parts = [];
    if (S.sleepEnd) parts.push('😴 Sleep in ' + clock(S.sleepEnd - Date.now()));
    const alarm = S.settings.alarm;
    if (alarm && alarm.on) parts.push('⏰ Alarm ' + alarm.time);
    if (rec.active) parts.push('● REC ' + clock(Date.now() - rec.start) + ' (' + (rec.bytes / 1048576).toFixed(1) + ' MB)');
    $('statusTimers').textContent = parts.join('   •   ');
    $('btnTimer').classList.toggle('on', !!S.sleepEnd || !!(alarm && alarm.on));
    $('btnRec').classList.toggle('recording', rec.active);
    $('btnRec').title = rec.active ? 'Stop recording and save' : 'Record this station';
  }

  function cancelSleep() {
    clearInterval(S.sleepTick);
    S.sleepTick = null;
    S.sleepEnd = 0;
    applyVolume();
    renderTimers();
  }

  function sleepTick() {
    const left = S.sleepEnd - Date.now();
    if (left <= 0) {
      stop();
      cancelSleep();
      setStatus('Sleep timer finished — playback stopped');
      return;
    }
    if (left <= 15000) setLevel(Math.max(0, S.settings.volume * (left / 15000)));
    renderTimers();
  }

  function startSleep(minutes) {
    cancelSleep();
    if (!minutes) return;
    S.sleepEnd = Date.now() + minutes * 60000;
    S.sleepTick = setInterval(sleepTick, 1000);
    setStatus('Sleep timer set for ' + minutes + ' minutes');
    renderTimers();
  }

  function checkAlarm() {
    const alarm = S.settings.alarm;
    if (!alarm || !alarm.on) return;
    const now = new Date();
    const hhmm = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
    const day = now.toDateString();
    if (alarm.time !== hhmm || alarm.last === day) return;
    alarm.last = day;
    store.set('settings', S.settings);
    const st = lookup(alarm.stationId);
    if (!st) { setStatus('Alarm time reached, but its station is no longer available'); return; }
    S.settings.muted = false;
    if (S.settings.volume < 0.3) S.settings.volume = 0.5;
    renderTransport();
    tune(st);
    setStatus('⏰ Alarm: tuning in to ' + displayTitle(st));
  }

  function openTimerDialog() {
    const alarm = S.settings.alarm || { on: false, time: '07:00', stationId: '' };
    const seen = new Set();
    const opts = [];
    const add = (st, prefix) => { if (st && !seen.has(st.id)) { seen.add(st.id); opts.push('<option value="' + esc(st.id) + '">' + esc((prefix || '') + displayTitle(st)) + '</option>'); } };
    add(S.current, 'Now tuned: ');
    S.presets.forEach((id, i) => add(id && lookup(id), 'Slot ' + (i + 1) + ': '));
    S.favs.slice(0, 40).forEach((id) => add(lookup(id), '★ '));
    $('alarmStation').innerHTML = opts.length ? opts.join('') : '<option value="">Tune or favorite a station first</option>';
    if (alarm.stationId && seen.has(alarm.stationId)) $('alarmStation').value = alarm.stationId;
    $('alarmOn').checked = !!alarm.on;
    $('alarmTime').value = alarm.time || '07:00';
    $('sleepSel').value = '0';
    $('timerDlg').showModal();
  }

  function saveTimerDialog() {
    const minutes = parseInt($('sleepSel').value, 10) || 0;
    if (minutes) startSleep(minutes);
    const on = $('alarmOn').checked && !!$('alarmStation').value;
    S.settings.alarm = { on, time: $('alarmTime').value || '07:00', stationId: $('alarmStation').value, last: '' };
    store.set('settings', S.settings);
    $('timerDlg').close();
    renderTimers();
    if ($('alarmOn').checked && !on) setStatus('Alarm not enabled — choose a station first');
  }

  async function startRecording() {
    const st = S.current;
    if (!st) { setStatus('Tune in to a station first, then press Record.'); return; }
    if (st.hls) { setStatus('Recording isn’t available for HLS (.m3u8) stations.'); return; }
    rec.ctrl = new AbortController();
    rec.chunks = []; rec.bytes = 0; rec.start = Date.now(); rec.station = st; rec.active = true;
    renderTimers();
    setStatus('Recording ' + (st.call || st.name) + '…');
    try {
      const res = await fetch(st.url, { signal: rec.ctrl.signal });
      if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      rec.type = ct.split(';')[0] || 'audio/mpeg';
      rec.ext = /aac/.test(ct) || /\.aac/i.test(st.url) ? 'aac' : /ogg|opus/.test(ct) ? 'ogg' : 'mp3';
      const reader = res.body.getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        rec.chunks.push(value);
        rec.bytes += value.length;
        if (rec.bytes > REC_MAX_BYTES) { rec.ctrl.abort(); setStatus('Recording reached the 500 MB limit — saving'); break; }
      }
    } catch (err) {
      if (err && err.name !== 'AbortError') setStatus('Recording interrupted: ' + err.message);
    }
    finishRecording();
  }

  function finishRecording() {
    rec.active = false;
    const st = rec.station;
    if (!rec.bytes) { setStatus('Recording failed — no audio was received'); renderTimers(); return; }
    const now = new Date();
    const stamp = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate()) + '_' + pad2(now.getHours()) + '-' + pad2(now.getMinutes());
    const name = String(st.call || st.name).replace(/[^\w.-]+/g, '_') + '_' + stamp + '.' + rec.ext;
    const url = URL.createObjectURL(new Blob(rec.chunks, { type: rec.type }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setStatus('Recording saved to Music/Harmonic Stream/' + name);
    rec.chunks = [];
    renderTimers();
  }

  function initTools() {
    $('btnTimer').addEventListener('click', openTimerDialog);
    $('timerClose').addEventListener('click', () => $('timerDlg').close());
    $('timerForm').addEventListener('submit', (e) => { e.preventDefault(); saveTimerDialog(); });
    $('hideOffline').addEventListener('change', (e) => { S.settings.hideOffline = e.target.checked; store.set('settings', S.settings); renderControlsAndList(); });
    $('btnScan').addEventListener('click', () => scanStations('toggle'));
    $('np').addEventListener('click', (e) => {
      const b = e.target.closest('[data-npact]');
      if (b) songAction(S.songs.find((s) => s.id === np.songId), b.dataset.npact);
    });
    setTimeout(() => scanStations(false), 12000);
    $('btnRec').addEventListener('click', () => { if (rec.active) rec.ctrl.abort(); else startRecording(); });
    setInterval(() => { checkAlarm(); if (rec.active) renderTimers(); }, 1000);
    renderTimers();
  }

  /* ------------------------------------------------------------------ now playing & lyrics */
  const NP_POLL_MS = 15000;
  const np = { raw: '', artist: '', title: '', art: '', lyrics: '', lyricsState: 'idle', history: [], noMeta: false };
  const npCache = {};

  function resetNowPlaying() {
    np.raw = ''; np.artist = ''; np.title = ''; np.art = ''; np.lyrics = ''; np.lyricsState = 'idle'; np.noMeta = false; np.songId = '';
  }

  function stopMeta() {
    clearTimeout(S.metaTimer);
    S.metaTimer = null;
    S.metaToken = -1;
    if (S.metaAbort) { try { S.metaAbort.abort(); } catch (e) { /* already aborted */ } S.metaAbort = null; }
  }

  async function fetchJSON(url, ms) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms || 9000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function readIcyTitle(url, signal) {
    const res = await fetch(url, { signal, headers: { 'Icy-MetaData': '1' } });
    const metaint = parseInt(res.headers.get('icy-metaint'), 10);
    if (!res.ok || !metaint || !res.body) {
      try { if (res.body) await res.body.cancel(); } catch (e) { /* ignore */ }
      return { unsupported: true };
    }
    const reader = res.body.getReader();
    let buf = new Uint8Array(0);
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const merged = new Uint8Array(buf.length + value.length);
        merged.set(buf);
        merged.set(value, buf.length);
        buf = merged;
        if (buf.length > metaint) {
          const len = buf[metaint] * 16;
          if (len === 0) return { title: '' };
          if (buf.length >= metaint + 1 + len) {
            const text = new TextDecoder('utf-8').decode(buf.subarray(metaint + 1, metaint + 1 + len));
            const m = text.match(/StreamTitle='([\s\S]*?)';/);
            return { title: m ? m[1] : '' };
          }
        }
        if (buf.length > metaint + 5000) break;
      }
    } finally {
      try { await reader.cancel(); } catch (e) { /* ignore */ }
    }
    return { title: '' };
  }

  function startMeta(station, token) {
    if (!station || station.hls) { np.noMeta = true; renderNowPlaying(); return; }
    let fails = 0;
    const run = async () => {
      if (token !== S.token) return;
      const ctrl = new AbortController();
      S.metaAbort = ctrl;
      const timer = setTimeout(() => ctrl.abort(), 9000);
      let delay = NP_POLL_MS;
      try {
        const result = await readIcyTitle(station.url, ctrl.signal);
        if (token !== S.token) return;
        if (result.unsupported) {
          fails += 1;
          delay = 45000;
          if (fails >= 2) { np.noMeta = true; renderNowPlaying(); return; }
        } else if (result.title) {
          applyNowPlaying(result.title, station, token);
        }
      } catch (err) {
        if (token !== S.token) return;
        fails += 1;
        delay = 30000;
        if (fails >= 4) { np.noMeta = true; renderNowPlaying(); return; }
      } finally {
        clearTimeout(timer);
      }
      S.metaTimer = setTimeout(run, delay);
    };
    S.metaTimer = setTimeout(run, 1500);
  }

  function parseStreamTitle(raw, station) {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (text.length < 3) return null;
    const names = [station.name, station.call].filter(Boolean).map((x) => x.toLowerCase());
    if (names.includes(text.toLowerCase())) return null;
    if (/^(commercial|advertis|ad break|spot|station id|sweeper|promo|jingle|unknown|n\/a|live)\b/i.test(text)) return null;
    const idx = text.indexOf(' - ');
    return idx > 0 ? { artist: text.slice(0, idx).trim(), title: text.slice(idx + 3).trim() } : { artist: '', title: text };
  }

  const cleanTrack = (s) => String(s).replace(/\s*[([](feat|ft|with)\.?[^)\]]*[)\]]/ig, '').replace(/\s+(feat|ft)\.?\s.+$/i, '').trim();

  function applyNowPlaying(raw, station, token) {
    if (token !== S.token || raw === np.raw) return;
    np.raw = raw;
    const parsed = parseStreamTitle(raw, station);
    np.art = ''; np.lyrics = '';
    if (!parsed) {
      np.artist = ''; np.title = ''; np.lyricsState = 'idle';
      renderNowPlaying(); renderDeck();
      return;
    }
    np.artist = parsed.artist; np.title = parsed.title;
    np.lyricsState = parsed.artist ? 'loading' : 'none';
    const last = np.history[0];
    if (!last || last.artist !== np.artist || last.title !== np.title) {
      np.history.unshift({ artist: np.artist, title: np.title, station: station.call || station.name });
      np.history = np.history.slice(0, 12);
    }
    logSong(station);
    window.hs.playerState({ playing: true, title: (np.artist ? np.artist + ' – ' : '') + np.title });
    if ('mediaSession' in navigator && window.MediaMetadata) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: np.title, artist: np.artist || displayTitle(station), album: displayTitle(station) });
    }
    renderNowPlaying();
    renderDeck();
    if (parsed.artist) loadTrackExtras(raw, parsed.artist, parsed.title);
  }

  async function loadTrackExtras(key, artist, title) {
    if (npCache[key]) {
      Object.assign(np, npCache[key]);
      renderNowPlaying();
      return;
    }
    const a = cleanTrack(artist);
    const t = cleanTrack(title);
    const [art, lyr] = await Promise.all([lookupArt(a, t), lookupLyrics(a, t)]);
    const extras = { art: art || '', lyrics: lyr || '', lyricsState: lyr ? 'ok' : 'none' };
    npCache[key] = extras;
    if (np.raw === key) { Object.assign(np, extras); renderNowPlaying(); }
  }

  async function lookupArt(artist, title) {
    const data = await fetchJSON('https://itunes.apple.com/search?media=music&entity=song&limit=1&term=' + encodeURIComponent(artist + ' ' + title));
    const hit = data && data.results && data.results[0];
    return hit && hit.artworkUrl100 ? hit.artworkUrl100.replace('100x100bb', '200x200bb') : '';
  }

  async function lookupLyrics(artist, title) {
    const pick = (d) => {
      if (!d) return '';
      if (d.instrumental) return '♪ Instrumental ♪';
      if (d.plainLyrics) return d.plainLyrics;
      return d.syncedLyrics ? d.syncedLyrics.replace(/^\[[^\]]*\]\s?/gm, '') : '';
    };
    let text = pick(await fetchJSON('https://lrclib.net/api/get?' + new URLSearchParams({ artist_name: artist, track_name: title }).toString()));
    if (!text) {
      const list = await fetchJSON('https://lrclib.net/api/search?q=' + encodeURIComponent(artist + ' ' + title));
      if (Array.isArray(list)) {
        const best = list.find((x) => x.plainLyrics || x.syncedLyrics || x.instrumental);
        text = pick(best);
      }
    }
    return text.trim();
  }

  function renderNowPlaying() {
    const box = $('np');
    const lyr = $('lyrics');
    if (!box || !lyr) return;
    const live = S.status === 'live' || S.status === 'buffering';
    let top;
    if (np.title) {
      top = '<div class="np-top"><img class="np-art" alt="" src="' + esc(np.art || FALLBACK_ART) + '" data-fallback="1">' +
        '<div><div class="np-t">' + esc(np.title) + '</div>' + (np.artist ? '<div class="np-a">' + esc(np.artist) + '</div>' : '') +
        (S.current ? '<div class="sub">on ' + esc(S.current.call || S.current.name) + '</div>' : '') + '</div></div>';
    } else if (np.noMeta && S.current) {
      top = '<div class="sub">This station doesn’t broadcast song titles.</div>';
    } else if (live) {
      top = '<div class="sub">Listening for song info…</div>';
    } else {
      top = '<div class="sub">Tune in to a station to see what’s playing.</div>';
    }
    const hist = np.history.length
      ? '<div class="np-hist-h">Recently on air</div><ol class="np-hist">' + np.history.map((h) => '<li>' + esc((h.artist ? h.artist + ' — ' : '') + h.title) + '</li>').join('') + '</ol>'
      : '';
    let actions = '';
    if (np.title) {
      const liked = (S.songs.find((s) => s.id === np.songId) || {}).liked;
      actions = '<div class="np-actions"><button class="act" data-npact="like">' + (liked ? '♥ Liked' : '♡ Like') + '</button><button class="act" data-npact="copy">Copy</button><button class="act" data-npact="yt">YouTube Music</button><button class="act" data-npact="spotify">Spotify</button></div>';
    }
    box.innerHTML = top + actions + hist;

    if (np.lyricsState === 'ok') lyr.innerHTML = '<pre class="lyr">' + esc(np.lyrics) + '</pre>';
    else if (np.lyricsState === 'loading') lyr.innerHTML = '<div class="lyr-note">Searching for lyrics…</div>';
    else if (np.lyricsState === 'none' && np.title) lyr.innerHTML = '<div class="lyr-note">No lyrics found for this track.</div>';
    else lyr.innerHTML = '<div class="lyr-note">Lyrics appear here when a song is identified.</div>';
  }

  /* ------------------------------------------------------------------ stream health checker */
  const HEALTH_TTL_OK = 3 * 86400000;
  const HEALTH_TTL_DEAD = 86400000;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function isDead(st) {
    const h = S.health[st.id];
    return !!h && h[0] === 0;
  }

  function markHealth(st, ok) {
    if (!st) return;
    const h = S.health[st.id];
    if (h && h[0] === (ok ? 1 : 0) && Date.now() - h[1] < 60000) return;
    S.health[st.id] = [ok ? 1 : 0, Date.now()];
    store.set('health', S.health);
  }

  async function probe(st) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(st.url, { signal: ctrl.signal });
      if (!res.ok) return false;
      const type = (res.headers.get('content-type') || '').toLowerCase();
      if (/text\/html|application\/json/.test(type)) return false;
      if (/mpegurl/.test(type) || /\.m3u8(\?|$)/i.test(st.url)) {
        const text = await res.text();
        return /^\s*#EXTM3U/.test(text);
      }
      return true;
    } catch (err) {
      return false;
    } finally {
      clearTimeout(timer);
      ctrl.abort();
    }
  }

  async function checkOne(st) {
    if (await probe(st)) return true;
    await wait(1500);
    return probe(st);
  }

  function renderScan() {
    const btn = $('btnScan');
    if (!btn) return;
    btn.textContent = S.scan.running ? 'Stop check (' + S.scan.done + '/' + S.scan.total + ')' : 'Check Streams';
  }

  async function scanStations(force) {
    if (S.scan.running) { if (force === 'toggle') S.scan.abort = true; return; }
    const now = Date.now();
    const todo = [...S.stations.values()].filter((st) => {
      const h = S.health[st.id];
      return force || !h || now - h[1] > (h[0] ? HEALTH_TTL_OK : HEALTH_TTL_DEAD);
    });
    if (!todo.length) { setStatus('All stream checks are up to date'); return; }
    S.scan = { running: true, done: 0, total: todo.length, dead: 0, abort: false };
    renderScan();
    setStatus('Checking ' + todo.length + ' streams in the background…');
    let next = 0;
    const worker = async () => {
      while (next < todo.length && !S.scan.abort) {
        const st = todo[next++];
        const ok = await checkOne(st);
        S.health[st.id] = [ok ? 1 : 0, Date.now()];
        S.scan.done += 1;
        if (!ok) S.scan.dead += 1;
        if (S.scan.done % 20 === 0) { store.set('health', S.health); renderScan(); $('statusMsg').textContent = 'Checking streams… ' + S.scan.done + '/' + S.scan.total + ' • ' + S.scan.dead + ' offline'; }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker(), worker()]);
    store.set('health', S.health);
    const summary = S.scan;
    S.scan = { running: false, done: summary.done, total: summary.total, dead: summary.dead, abort: false };
    setStatus((summary.abort ? 'Stream check stopped: ' : 'Stream check finished: ') + summary.dead + ' offline out of ' + summary.done + ' checked');
    renderNav();
    renderControlsAndList();
  }

  /* ------------------------------------------------------------------ song log, likes, share */
  const songQuery = (s) => s.artist ? s.artist + ' ' + s.title : s.title;
  const songLabel = (s) => (s.artist ? s.artist + ' – ' : '') + s.title;

  function logSong(station) {
    const last = S.songs[0];
    if (last && last.artist === np.artist && last.title === np.title && last.stationId === station.id) { np.songId = last.id; return; }
    const entry = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), artist: np.artist, title: np.title, station: station.call || station.name, stationId: station.id, t: Date.now(), liked: false };
    S.songs.unshift(entry);
    S.songs = S.songs.slice(0, 1500);
    np.songId = entry.id;
    persistSaved(station);
    store.set('songs', S.songs);
    renderNav();
    if (S.ui.tab === 'songs') renderList();
  }

  function songsHtml() {
    const u = S.ui;
    const likedCount = S.songs.filter((s) => s.liked).length;
    let list = S.songs.filter((s) => !u.songsLiked || s.liked);
    if (u.q) list = list.filter((s) => u.q.split(/\s+/).every((p) => (s.artist + ' ' + s.title + ' ' + s.station).toLowerCase().includes(p)));
    const bar = '<div class="folders"><span class="chip ' + (!u.songsLiked ? 'on' : '') + '" data-songfilter="all">All songs (' + S.songs.length + ')</span>' +
      '<span class="chip ' + (u.songsLiked ? 'on' : '') + '" data-songfilter="liked">♥ Liked (' + likedCount + ')</span>' +
      '<button class="btn" data-songcmd="csv">Export CSV</button><button class="btn" data-songcmd="clear">Clear history</button></div>';
    if (!list.length) return bar + '<div class="empty">' + (S.songs.length ? 'No songs match.' : 'Songs you hear are logged here automatically. Tune in to a station that shows song titles.') + '</div>';
    const rows = list.slice(0, 600).map((s) =>
      '<tr data-song="' + esc(s.id) + '"><td class="c-play"><button class="rowplay" data-sact="play" title="Tune to this station">' + icon('play', 12) + '</button></td>' +
      '<td class="c-time">' + esc(new Date(s.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '</td>' +
      '<td><div class="nm">' + esc(s.title) + '</div></td><td>' + esc(s.artist || '—') + '</td><td>' + esc(s.station) + '</td>' +
      '<td class="c-act" style="width:190px"><button class="act fav ' + (s.liked ? 'on' : '') + '" data-sact="like" title="Like">' + (s.liked ? '♥' : '♡') + '</button>' +
      '<button class="act" data-sact="copy">Copy</button><button class="act" data-sact="yt" title="Search on YouTube Music">YT</button><button class="act" data-sact="spotify">Spotify</button></td></tr>'
    ).join('');
    return bar + '<table><thead><tr><th></th><th>Heard</th><th>Song</th><th>Artist</th><th>Station</th><th>Actions</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }

  function copyText(text) {
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (err) { /* clipboard unavailable */ }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(fallback);
    else fallback();
    setStatus('Copied: ' + text);
  }

  function songAction(song, action) {
    if (!song) return;
    const q = encodeURIComponent(songQuery(song));
    if (action === 'like') {
      song.liked = !song.liked;
      store.set('songs', S.songs);
      renderNav();
      if (S.ui.tab === 'songs') renderList();
      renderNowPlaying();
      setStatus(song.liked ? 'Liked: ' + songLabel(song) : 'Removed like');
    } else if (action === 'copy') copyText(songLabel(song) + ' — heard on ' + song.station);
    else if (action === 'yt') window.hs.openExternal('https://music.youtube.com/search?q=' + q);
    else if (action === 'spotify') window.hs.openExternal('https://open.spotify.com/search/' + q);
    else if (action === 'play') {
      const st = lookup(song.stationId);
      if (st) tune(st); else setStatus('That station is no longer in your directory');
    }
  }

  function exportSongsCsv() {
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = ['Heard,Artist,Title,Station,Liked'].concat(S.songs.map((s) => [new Date(s.t).toISOString(), s.artist, s.title, s.station, s.liked ? 'yes' : ''].map(q).join(',')));
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'Harmonic-Stream-song-log.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setStatus('Song log exported to Music/Harmonic Stream/Harmonic-Stream-song-log.csv');
  }

  function handleSongsClick(e) {
    const filter = e.target.closest('[data-songfilter]');
    if (filter) { S.ui.songsLiked = filter.dataset.songfilter === 'liked'; renderNav(); renderList(); return true; }
    const cmd = e.target.closest('[data-songcmd]');
    if (cmd) {
      if (cmd.dataset.songcmd === 'csv') exportSongsCsv();
      else if (cmd.dataset.songcmd === 'clear' && confirm('Clear the whole song log, including liked songs? This cannot be undone.')) {
        S.songs = []; np.songId = '';
        store.set('songs', S.songs);
        renderNav(); renderList(); renderNowPlaying();
      }
      return true;
    }
    const act = e.target.closest('[data-sact]');
    const row = e.target.closest('tr[data-song]');
    if (act && row) { songAction(S.songs.find((s) => s.id === row.dataset.song), act.dataset.sact); return true; }
    return false;
  }

  /* ------------------------------------------------------------------ theme, mini player, settings, backup */
  function applyTheme() {
    const pref = S.settings.theme || 'system';
    const dark = pref === 'dark' || (pref === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }

  function setMini(on) {
    S.mini = !!on;
    document.body.classList.toggle('mini', S.mini);
    $('btnMini').classList.toggle('on', S.mini);
    $('btnMini').title = S.mini ? 'Back to full window' : 'Mini player';
    window.hs.setMini(S.mini);
  }

  async function openSettings() {
    $('setTheme').value = S.settings.theme || 'system';
    $('setResume').checked = !!S.settings.resume;
    $('setHotkeys').checked = S.settings.hotkeys !== false;
    $('setNote').hidden = true;
    const prefs = await window.hs.getPrefs();
    $('setTray').checked = !!prefs.closeToTray;
    $('setAutostart').checked = !!prefs.autostart;
    S.version = prefs.version || S.version;
    $('setRepo').value = S.settings.updateRepo || '';
    $('setAutoUpdate').checked = S.settings.autoUpdate !== false;
    $('setVersion').textContent = 'Installed version: ' + (S.version || 'unknown');
    $('setDlg').showModal();
  }

  function settingsNote(msg) {
    $('setNote').textContent = msg;
    $('setNote').hidden = !msg;
  }

  function exportBackup() {
    const doc = {
      app: 'harmonic-stream', version: 1, exported: new Date().toISOString(),
      data: { favs: S.favs, presets: S.presets, folders: S.folders, custom: S.custom, songs: S.songs, history: S.history, saved: S.saved, settings: S.settings }
    };
    const now = new Date();
    const name = 'Harmonic-Stream-backup-' + now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate()) + '.json';
    const url = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 1)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    settingsNote('');
    setStatus('Backup saved to Music/Harmonic Stream/' + name);
  }

  async function importBackup(file) {
    let doc;
    try { doc = JSON.parse(await file.text()); } catch (err) { settingsNote('That file is not a valid backup (not JSON).'); return; }
    if (!doc || doc.app !== 'harmonic-stream' || !doc.data || typeof doc.data !== 'object') { settingsNote('That file is not a Harmonic Stream backup.'); return; }
    if (!confirm('Merge this backup into your current favorites, presets, folders, custom streams and song log?')) return;
    const d = doc.data;
    const isId = (v) => typeof v === 'string' && v.length > 0 && v.length < 100;
    const validStation = (x) => x && typeof x === 'object' && isId(x.id) && typeof x.url === 'string' && /^https?:\/\//i.test(x.url) && STATES[x.state] && typeof x.name === 'string';
    let added = 0;

    if (d.saved && typeof d.saved === 'object') {
      Object.keys(d.saved).forEach((id) => { const x = d.saved[id]; if (validStation(x)) S.saved[x.id] = normalize(Object.assign({}, x)); });
    }
    (Array.isArray(d.custom) ? d.custom : []).forEach((c) => {
      if (!validStation(c)) return;
      const st = normalize(Object.assign({}, c, { custom: true }));
      if (S.custom.some((x) => x.id === st.id || urlKey(x.url) === urlKey(st.url))) return;
      S.custom.push(st);
      addStation(st);
      added += 1;
    });
    (Array.isArray(d.favs) ? d.favs : []).forEach((id) => { if (isId(id) && lookup(id) && !S.favs.includes(id)) S.favs.push(id); });
    (Array.isArray(d.folders) ? d.folders : []).forEach((f) => {
      if (!f || typeof f.name !== 'string' || !Array.isArray(f.ids)) return;
      let target = S.folders.find((x) => x.name.toLowerCase() === f.name.toLowerCase());
      if (!target) { target = { id: 'f-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: f.name.slice(0, 40), ids: [] }; S.folders.push(target); }
      f.ids.forEach((id) => { if (isId(id) && lookup(id) && !target.ids.includes(id)) target.ids.push(id); });
    });
    if (Array.isArray(d.presets)) {
      for (let i = 0; i < 12; i += 1) if (!S.presets[i] && isId(d.presets[i]) && lookup(d.presets[i])) S.presets[i] = d.presets[i];
    }
    if (Array.isArray(d.songs)) {
      const have = new Set(S.songs.map((s) => s.id));
      d.songs.forEach((s) => { if (s && isId(s.id) && typeof s.title === 'string' && typeof s.t === 'number' && !have.has(s.id)) S.songs.push({ id: s.id, artist: String(s.artist || ''), title: s.title, station: String(s.station || ''), stationId: String(s.stationId || ''), t: s.t, liked: !!s.liked }); });
      S.songs.sort((a, b) => b.t - a.t);
      S.songs = S.songs.slice(0, 1500);
    }
    if (Array.isArray(d.history)) S.history = S.history.concat(d.history.filter((id) => isId(id) && lookup(id) && !S.history.includes(id))).slice(0, HISTORY_MAX);
    const incoming = d.settings && typeof d.settings === 'object' ? d.settings : {};
    ['theme', 'resume', 'hotkeys', 'hideOffline', 'shuffle'].forEach((k) => { if (k in incoming && typeof incoming[k] === typeof S.settings[k]) S.settings[k] = incoming[k]; });
    if (['off', 'all', 'one'].includes(incoming.repeat)) S.settings.repeat = incoming.repeat;
    if (typeof incoming.volume === 'number') S.settings.volume = Math.min(1, Math.max(0, incoming.volume));
    if (incoming.alarm && typeof incoming.alarm.time === 'string' && /^\d{2}:\d{2}$/.test(incoming.alarm.time) && isId(incoming.alarm.stationId)) S.settings.alarm = { on: !!incoming.alarm.on, time: incoming.alarm.time, stationId: incoming.alarm.stationId, last: '' };

    store.set('saved', S.saved); store.set('custom', S.custom); store.set('favs', S.favs); store.set('folders', S.folders);
    store.set('presets', S.presets); store.set('songs', S.songs); store.set('history', S.history); store.set('settings', S.settings);
    applyTheme();
    renderAll();
    renderTimers();
    settingsNote('');
    setStatus('Backup imported: ' + S.favs.length + ' favorites, ' + S.folders.length + ' folders, ' + added + ' new custom streams');
  }

  function initSettings() {
    applyTheme();
    if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
    $('btnSettings').addEventListener('click', openSettings);
    $('btnMini').addEventListener('click', () => setMini(!S.mini));
    $('setClose').addEventListener('click', () => $('setDlg').close());
    $('setForm').addEventListener('submit', (e) => e.preventDefault());
    $('setTheme').addEventListener('change', (e) => { S.settings.theme = e.target.value; store.set('settings', S.settings); applyTheme(); });
    $('setResume').addEventListener('change', (e) => { S.settings.resume = e.target.checked; store.set('settings', S.settings); });
    $('setTray').addEventListener('change', (e) => { window.hs.setPref('closeToTray', e.target.checked); });
    $('setAutostart').addEventListener('change', async (e) => {
      const res = await window.hs.setPref('autostart', e.target.checked);
      if (!res || !res.ok) { e.target.checked = !e.target.checked; settingsNote((res && res.reason) || 'Could not change start-on-login.'); } else settingsNote('');
    });
    $('setHotkeys').addEventListener('change', async (e) => {
      S.settings.hotkeys = e.target.checked;
      store.set('settings', S.settings);
      const res = await window.hs.setPref('hotkeys', e.target.checked);
      settingsNote(e.target.checked && res && !res.ok ? 'Some hotkeys could not be registered — another app (or Wayland) may be using them.' : '');
    });
    $('btnExport').addEventListener('click', exportBackup);
    $('btnImport').addEventListener('click', () => $('importFile').click());
    $('importFile').addEventListener('change', async (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) await importBackup(f); });
    window.hs.setPref('hotkeys', S.settings.hotkeys !== false);
    initFx();
    initUpdates();
  }

  /* ------------------------------------------------------------------ audio effects */
  const EQ_BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const EQ_LABELS = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];
  const EQ_PRESETS = {
    flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    rock: [5, 4, 3, 1, -1, -1, 1, 3, 4, 5],
    pop: [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2],
    jazz: [3, 2, 1, 2, -2, -2, 0, 1, 2, 3],
    classical: [4, 3, 2, 2, -1, -1, 0, 2, 3, 4],
    vocal: [-2, -3, -3, 1, 4, 4, 3, 1, 0, -1],
    bass: [7, 6, 5, 3, 1, 0, 0, 0, 0, 0],
    treble: [0, 0, 0, 0, 0, 1, 3, 5, 6, 7],
    night: [-2, -1, 0, 1, 2, 2, 1, 0, -1, -2]
  };
  const EQ_PRESET_NAMES = { flat: 'Flat', rock: 'Rock', pop: 'Pop', jazz: 'Jazz', classical: 'Classical', vocal: 'Vocal / Talk', bass: 'Bass Boost', treble: 'Treble Boost', night: 'Late Night', custom: 'Custom' };
  const LEVELER = { light: { t: -24, r: 3, k: 20, g: 1.3 }, medium: { t: -30, r: 5, k: 15, g: 1.8 }, strong: { t: -36, r: 8, k: 10, g: 2.4 } };

  function setLevel(v) {
    if (fx.master) fx.master.gain.value = v;
    else audio.volume = v;
  }

  function applyVolume() {
    const muted = S.settings.muted || S.settings.volume === 0;
    if (fx.master) {
      audio.volume = 1;
      audio.muted = false;
      fx.master.gain.value = muted ? 0 : S.settings.volume;
    } else {
      audio.volume = S.settings.volume;
      audio.muted = S.settings.muted;
    }
  }

  function fxNeeded() {
    const c = S.settings.fx;
    return c.eq.on || c.leveler.on || c.vis === 'bars';
  }

  function ensureGraph() {
    if (fx.ctx) return true;
    if (S.settings.fx.disabled) return false;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const src = ctx.createMediaElementSource(audio);
      fx.ctx = ctx;
      fx.src = src;
      fx.pre = ctx.createGain();
      fx.filters = EQ_BANDS.map((freq, i) => {
        const f = ctx.createBiquadFilter();
        f.type = i === 0 ? 'lowshelf' : i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.Q.value = 1.1;
        f.gain.value = 0;
        return f;
      });
      fx.comp = ctx.createDynamicsCompressor();
      fx.makeup = ctx.createGain();
      fx.analyser = ctx.createAnalyser();
      fx.analyser.fftSize = 256;
      fx.analyser.smoothingTimeConstant = 0.8;
      fx.td = new Uint8Array(fx.analyser.fftSize);
      fx.fd = new Uint8Array(fx.analyser.frequencyBinCount);
      fx.master = ctx.createGain();
      let node = src;
      [fx.pre].concat(fx.filters, [fx.comp, fx.makeup, fx.analyser, fx.master]).forEach((next) => { node.connect(next); node = next; });
      node.connect(ctx.destination);
      applyVolume();
      fx.silent = 0;
      fx.verified = false;
      fx.dog = setInterval(watchdogTick, 1000);
      return true;
    } catch (err) {
      return false;
    }
  }

  function watchdogTick() {
    if (!fx.ctx || fx.verified) return;
    if (S.status !== 'live' || audio.paused) { fx.silent = 0; return; }
    if (fx.ctx.state === 'suspended') { fx.ctx.resume(); return; }
    fx.analyser.getByteTimeDomainData(fx.td);
    let dev = 0;
    for (let i = 0; i < fx.td.length; i += 1) dev = Math.max(dev, Math.abs(fx.td[i] - 128));
    if (dev > 1) { fx.verified = true; return; }
    fx.silent += 1;
    if (fx.silent >= 8) {
      clearInterval(fx.dog);
      S.settings.fx.disabled = true;
      store.set('settings', S.settings);
      setStatus('Audio effects can’t read this stream on your system — turning them off and restarting audio…');
      setTimeout(() => window.location.reload(), 900);
    }
  }

  function applyFx() {
    if (!fx.ctx) return;
    const cfg = S.settings.fx;
    const now = fx.ctx.currentTime;
    const gains = cfg.eq.on ? cfg.eq.gains : EQ_PRESETS.flat;
    fx.filters.forEach((f, i) => f.gain.setTargetAtTime(gains[i] || 0, now, 0.02));
    fx.pre.gain.setTargetAtTime(Math.pow(10, -(Math.max(0, ...gains) * 0.6) / 20), now, 0.02);
    if (cfg.leveler.on) {
      const lv = LEVELER[cfg.leveler.level] || LEVELER.medium;
      fx.comp.threshold.value = lv.t; fx.comp.ratio.value = lv.r; fx.comp.knee.value = lv.k;
      fx.comp.attack.value = 0.01; fx.comp.release.value = 0.25; fx.makeup.gain.value = lv.g;
    } else {
      fx.comp.threshold.value = 0; fx.comp.ratio.value = 1; fx.comp.knee.value = 0; fx.makeup.gain.value = 1;
    }
  }

  function fxNote(msg) {
    $('fxNote').textContent = msg;
    $('fxNote').hidden = !msg;
  }

  function refreshFxUi() {
    const cfg = S.settings.fx;
    $('eqOn').checked = cfg.eq.on;
    $('eqPreset').value = cfg.eq.preset;
    document.querySelectorAll('#eqBands input').forEach((el, i) => {
      el.value = cfg.eq.gains[i];
      $('eqv' + i).textContent = (cfg.eq.gains[i] > 0 ? '+' : '') + cfg.eq.gains[i];
    });
    $('levOn').checked = cfg.leveler.on;
    $('levLevel').value = cfg.leveler.level;
    $('visSel').value = cfg.vis;
    $('fxRetry').hidden = !cfg.disabled;
    fxNote(cfg.disabled ? 'Audio effects are turned off because this system can’t process these streams. Press “Retry effects” to test again.' : '');
    $('btnFx').classList.toggle('on', cfg.eq.on || cfg.leveler.on || cfg.vis === 'bars');
  }

  function onFxChange() {
    store.set('settings', S.settings);
    if (fxNeeded() && !ensureGraph() && !S.settings.fx.disabled) fxNote('Audio effects aren’t supported on this system.');
    applyFx();
    refreshFxUi();
  }

  let visLast = 0;
  function drawVis(ts) {
    requestAnimationFrame(drawVis);
    const cv = $('vis');
    const active = S.settings.fx.vis === 'bars' && !!fx.analyser && S.status === 'live';
    if (cv.hidden === active) { cv.hidden = !active; $('eq').style.display = active ? 'none' : ''; }
    if (!active || ts - visLast < 33) return;
    visLast = ts;
    fx.analyser.getByteFrequencyData(fx.fd);
    const g = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    g.clearRect(0, 0, w, h);
    const bins = [1, 2, 3, 4, 5, 7, 9, 12, 16, 21, 28, 38, 52, 75];
    const bw = w / bins.length;
    bins.forEach((b, i) => {
      const bh = Math.max(2, (fx.fd[b] / 255) * h);
      const grad = g.createLinearGradient(0, h, 0, h - bh);
      grad.addColorStop(0, '#1D4E89');
      grad.addColorStop(1, '#E87A1E');
      g.fillStyle = grad;
      g.fillRect(i * bw + 1, h - bh, bw - 2, bh);
    });
  }

  function initFx() {
    const cfg = S.settings.fx;
    if (!cfg.eq || !Array.isArray(cfg.eq.gains) || cfg.eq.gains.length !== 10) cfg.eq = { on: false, preset: 'flat', gains: EQ_PRESETS.flat.slice() };
    $('eqPreset').innerHTML = Object.keys(EQ_PRESET_NAMES).map((k) => '<option value="' + k + '">' + EQ_PRESET_NAMES[k] + '</option>').join('');
    $('eqBands').innerHTML = EQ_LABELS.map((label, i) => '<div class="eqband"><span class="eqv" id="eqv' + i + '">0</span><input type="range" min="-12" max="12" step="1" value="0" data-band="' + i + '" aria-label="' + label + ' Hz"><span>' + label + '</span></div>').join('');
    $('btnFx').addEventListener('click', () => { refreshFxUi(); $('fxDlg').showModal(); });
    $('fxClose').addEventListener('click', () => $('fxDlg').close());
    $('fxForm').addEventListener('submit', (e) => e.preventDefault());
    $('eqOn').addEventListener('change', (e) => { S.settings.fx.eq.on = e.target.checked; onFxChange(); });
    $('eqPreset').addEventListener('change', (e) => {
      const p = e.target.value;
      S.settings.fx.eq.preset = p;
      if (EQ_PRESETS[p]) { S.settings.fx.eq.gains = EQ_PRESETS[p].slice(); S.settings.fx.eq.on = true; }
      onFxChange();
    });
    $('eqReset').addEventListener('click', () => { S.settings.fx.eq = { on: S.settings.fx.eq.on, preset: 'flat', gains: EQ_PRESETS.flat.slice() }; onFxChange(); });
    $('eqBands').addEventListener('input', (e) => {
      const i = parseInt(e.target.dataset.band, 10);
      if (Number.isNaN(i)) return;
      S.settings.fx.eq.gains[i] = parseInt(e.target.value, 10);
      S.settings.fx.eq.preset = 'custom';
      S.settings.fx.eq.on = true;
      onFxChange();
    });
    $('levOn').addEventListener('change', (e) => { S.settings.fx.leveler.on = e.target.checked; onFxChange(); });
    $('levLevel').addEventListener('change', (e) => { S.settings.fx.leveler.level = e.target.value; onFxChange(); });
    $('visSel').addEventListener('change', (e) => { S.settings.fx.vis = e.target.value; onFxChange(); });
    $('fxRetry').addEventListener('click', () => { S.settings.fx.disabled = false; store.set('settings', S.settings); onFxChange(); });
    if (fxNeeded()) { ensureGraph(); applyFx(); }
    refreshFxUi();
    requestAnimationFrame(drawVis);
  }

  /* ------------------------------------------------------------------ station list updater & update checks */
  async function updateStationList() {
    if (S.updating) return;
    S.updating = true;
    const btn = $('btnUpdateList');
    btn.disabled = true;
    let added = 0;
    try {
      for (const code of STATE_CODES) {
        S.exhausted[code] = false;
        S.offsets[code] = 0;
        let guard = 0;
        while (!S.exhausted[code] && guard < 10) {
          btn.textContent = 'Updating… ' + code + ' (Radio Browser)';
          added += await loadState(code);
          guard += 1;
          if (S.lastLoadFailed) break;
        }
      }
      let offset = 0;
      let total = Infinity;
      let pages = 0;
      let ihAdded = 0;
      while (offset < total && pages < 150) {
        btn.textContent = 'Updating… iHeart ' + Math.min(100, Math.round((offset / (total === Infinity ? 10500 : total)) * 100)) + '%';
        const data = await fetchJSON('https://api.iheart.com/api/v2/content/liveStations?countryCode=US&limit=100&offset=' + offset, 30000);
        if (!data || !Array.isArray(data.hits)) break;
        total = data.total || 0;
        data.hits.forEach((hit) => {
          if (hit.isActive === false) return;
          const market = (hit.markets || []).find((mk) => STATES[mk.stateAbbreviation]);
          const streams = hit.streams || {};
          const url = streams.secure_shoutcast_stream || streams.secure_hls_stream;
          if (!market || !url) return;
          const call = String(hit.callLetters || '').split('-')[0];
          const genres = (hit.genres || []).map((gen) => gen.name).concat(hit.format ? [hit.format] : []);
          const st = normalize({
            id: 'ih-' + hit.id, name: hit.name || call, call: /^[WK][A-Z]{2,3}$/.test(call) ? call : '', freq: hit.freq, band: hit.band === 'AM' || hit.band === 'FM' ? hit.band : '',
            state: market.stateAbbreviation, city: market.city, tags: genres.join(', '), url, homepage: hit.website ? 'https://' + hit.website : '', favicon: hit.logo, clicks: 500, hls: /\.m3u8/i.test(url)
          });
          if (addStation(st)) { S.extra.push(st); ihAdded += 1; }
        });
        offset += 100;
        pages += 1;
        await wait(200);
      }
      added += ihAdded;
      store.set('extra', S.extra.slice(-2500));
      settingsNote('');
      setStatus('Station list updated: ' + added + ' new stations (' + S.stations.size + ' total)');
      renderAll();
      if (added) setTimeout(() => scanStations(false), 1500);
    } finally {
      S.updating = false;
      btn.disabled = false;
      btn.textContent = 'Update station list';
    }
  }

  const semverGt = (a, b) => {
    const pa = String(a).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i += 1) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
    return false;
  };

  async function checkUpdates(manual) {
    const repo = String(S.settings.updateRepo || '').trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { if (manual) settingsNote('Enter your GitHub repository as owner/name first.'); return; }
    S.settings.lastUpdateCheck = Date.now();
    store.set('settings', S.settings);
    const rel = await fetchJSON('https://api.github.com/repos/' + repo + '/releases/latest', 12000);
    if (!rel || !rel.tag_name) { if (manual) settingsNote('Couldn’t read releases for ' + repo + ' (no releases yet, or the repository is private).'); return; }
    const current = S.version || '0.0.0';
    if (semverGt(rel.tag_name, current)) {
      const page = typeof rel.html_url === 'string' && rel.html_url.indexOf('https://github.com/') === 0 ? rel.html_url : '';
      setStatus('Update available: ' + rel.tag_name + ' — Settings → Check for updates');
      if (manual && page && confirm('Version ' + rel.tag_name + ' is available (you have ' + current + '). Open the download page?')) window.hs.openExternal(page);
      else if (manual) settingsNote('Version ' + rel.tag_name + ' is available.');
    } else if (manual) {
      settingsNote('You’re up to date (version ' + current + ').');
    }
  }

  function initUpdates() {
    $('btnUpdateList').addEventListener('click', updateStationList);
    $('btnCheckUpdate').addEventListener('click', () => { S.settings.updateRepo = $('setRepo').value.trim(); store.set('settings', S.settings); checkUpdates(true); });
    $('setRepo').addEventListener('change', (e) => { S.settings.updateRepo = e.target.value.trim(); store.set('settings', S.settings); });
    $('setAutoUpdate').addEventListener('change', (e) => { S.settings.autoUpdate = e.target.checked; store.set('settings', S.settings); });
    window.hs.getPrefs().then((prefs) => {
      S.version = prefs.version || '';
      if (S.settings.autoUpdate !== false && S.settings.updateRepo && Date.now() - (S.settings.lastUpdateCheck || 0) > 86400000) checkUpdates(false);
    });
  }

  /* ------------------------------------------------------------------ collection actions */
  function toggleFav(id) {
    const st = lookup(id);
    if (!st) return;
    if (S.favs.includes(id)) S.favs = S.favs.filter((x) => x !== id);
    else { S.favs.unshift(id); persistSaved(st); }
    store.set('favs', S.favs);
    renderNav();
    renderList();
    renderInfo();
  }

  function addToFolder(folderId, id) {
    const folder = S.folders.find((f) => f.id === folderId);
    const st = lookup(id);
    if (!folder || !st) return;
    if (!folder.ids.includes(id)) folder.ids.push(id);
    persistSaved(st);
    store.set('folders', S.folders);
    setStatus('Added ' + (st.call || st.name) + ' to “' + folder.name + '”');
    renderNav();
    if (S.ui.tab === 'presets') renderList();
  }

  function setSlot(slot, id) {
    const st = lookup(id);
    if (!st || slot < 0 || slot > 11) return;
    S.presets[slot] = id;
    persistSaved(st);
    store.set('presets', S.presets);
    setStatus('Saved ' + (st.call || st.name) + ' to Quick-Tune ' + (slot + 1));
    renderQuick();
    renderInfo();
  }

  function createFolder(name) {
    const folder = { id: 'f-' + Date.now().toString(36), name: name.trim().slice(0, 40), ids: [] };
    S.folders.push(folder);
    store.set('folders', S.folders);
    S.ui.tab = 'presets';
    S.ui.folderId = folder.id;
    renderAll();
    return folder;
  }

  function deleteCustom(id) {
    const st = lookup(id);
    if (!st || !st.custom || !confirm('Delete custom station “' + st.name + '”?')) return;
    S.custom = S.custom.filter((c) => c.id !== id);
    store.set('custom', S.custom);
    S.stations.delete(id);
    S.urls.delete(urlKey(st.url));
    S.favs = S.favs.filter((x) => x !== id);
    store.set('favs', S.favs);
    S.folders.forEach((f) => { f.ids = f.ids.filter((x) => x !== id); });
    store.set('folders', S.folders);
    S.presets = S.presets.map((x) => (x === id ? null : x));
    store.set('presets', S.presets);
    renderAll();
  }

  /* ------------------------------------------------------------------ popup menu */
  const popup = $('popup');
  function openPopup(anchor, id) {
    const folders = S.folders.map((f) => '<button class="item" data-pf="' + esc(f.id) + '">' + esc(f.name) + ' (' + f.ids.length + ')</button>').join('');
    let slots = '';
    for (let i = 0; i < 12; i++) slots += '<button data-ps="' + i + '" title="' + (S.presets[i] && lookup(S.presets[i]) ? esc(displayTitle(lookup(S.presets[i]))) : 'Empty') + '">' + (i + 1) + '</button>';
    popup.dataset.id = id;
    popup.innerHTML = '<h4>Add to preset folder</h4>' + (folders || '<div class="sub" style="padding:2px 10px">No folders yet</div>') +
      '<button class="item" data-pnew="1">+ New preset folder…</button><h4>Quick-Tune slot</h4><div class="slots">' + slots + '</div>';
    popup.hidden = false;
    const r = anchor.getBoundingClientRect();
    const w = popup.offsetWidth, h = popup.offsetHeight;
    popup.style.left = Math.max(4, Math.min(window.innerWidth - w - 4, r.right - w)) + 'px';
    popup.style.top = Math.max(4, Math.min(window.innerHeight - h - 4, r.bottom + 2)) + 'px';
  }
  const closePopup = () => { popup.hidden = true; };

  /* ------------------------------------------------------------------ dialogs */
  function openAddDialog() {
    $('addForm').reset();
    $('addErr').hidden = true;
    if (S.ui.states.size === 1) $('addState').value = [...S.ui.states][0];
    $('addDlg').showModal();
    $('addUrl').focus();
  }

  function submitAdd() {
    const url = $('addUrl').value.trim();
    const name = $('addName').value.trim();
    const fail = (msg) => { $('addErr').textContent = msg; $('addErr').hidden = false; };
    if (!/^https?:\/\/[^\s]+$/i.test(url)) return fail('Enter a valid http:// or https:// stream URL.');
    if (!name) return fail('Enter a call sign or station name.');
    if (S.urls.has(urlKey(url))) return fail('That stream is already in your directory.');
    const freq = $('addFreq').value.trim();
    const band = $('addBand').value;
    if (freq && !/^\d{2,4}(\.\d)?$/.test(freq)) return fail('Frequency should look like 93.3 or 1010.');
    const genre = $('addGenre').value.trim();
    const raw = {
      id: 'custom-' + Date.now().toString(36), name: name + (freq ? ' ' + freq + ' ' + band : ''), call: /^[WK][A-Z]{2,3}$/i.test(name) ? name.toUpperCase() : '',
      freq, band, state: $('addState').value, tags: genre, url, hls: /\.m3u8(\?|$)/i.test(url), clicks: 1e9, custom: true,
      codec: /\.m3u8/i.test(url) ? 'HLS' : /\.aac/i.test(url) ? 'AAC' : /\.ogg/i.test(url) ? 'OGG' : 'MP3'
    };
    const st = normalize(raw);
    st.clicks = 1e9;
    S.custom.push(st);
    store.set('custom', S.custom);
    addStation(st);
    $('addDlg').close();
    S.ui.tab = 'tuner';
    renderAll();
    setStatus('Saved custom stream ' + (st.call || st.name));
    if ($('addPlay').checked) tune(st);
  }

  /* ------------------------------------------------------------------ events */
  function wire() {
    document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon, el.classList.contains('big') ? 20 : el.classList.contains('small') ? 14 : 16); });

    $('btnPlay').addEventListener('click', togglePlay);
    $('btnStop').addEventListener('click', stop);
    $('btnPrev').addEventListener('click', () => step(-1));
    $('btnNext').addEventListener('click', () => step(1));
    $('btnShuffle').addEventListener('click', () => { S.settings.shuffle = !S.settings.shuffle; store.set('settings', S.settings); renderTransport(); });
    $('btnRepeat').addEventListener('click', () => {
      const order = ['off', 'all', 'one'];
      S.settings.repeat = order[(order.indexOf(S.settings.repeat) + 1) % 3];
      store.set('settings', S.settings);
      renderTransport();
    });
    $('btnMute').addEventListener('click', () => { S.settings.muted = !S.settings.muted; store.set('settings', S.settings); renderTransport(); });
    $('volume').addEventListener('input', (e) => setVolume(e.target.value / 100));

    $('lcdSub').addEventListener('click', (e) => { if (e.target.id === 'tryNext') step(1); });
    $('np').addEventListener('error', (e) => { if (e.target.dataset && e.target.dataset.fallback && e.target.src !== FALLBACK_ART) e.target.src = FALLBACK_ART; }, true);
    $('lcdArt').addEventListener('error', (e) => { if (e.target.src !== FALLBACK_ART) { e.target.dataset.src = FALLBACK_ART; e.target.src = FALLBACK_ART; } });

    let searchTimer = null;
    $('search').addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        S.ui.q = e.target.value.trim().toLowerCase();
        if (S.ui.q && S.ui.tab === 'presets') S.ui.tab = 'tuner';
        renderTabs();
        renderList();
      }, 120);
    });

    $('tabs').addEventListener('click', (e) => {
      const b = e.target.closest('.tab');
      if (!b) return;
      S.ui.tab = b.dataset.tab;
      renderNav();
      renderControlsAndList();
    });

    $('statePills').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const v = b.dataset.pill;
      if (v === 'all') S.ui.states.clear();
      else if (S.ui.states.has(v)) S.ui.states.delete(v);
      else S.ui.states.add(v);
      if (S.ui.states.size === STATE_CODES.length) S.ui.states.clear();
      renderNav();
      renderControlsAndList();
    });
    $('bandSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      S.ui.band = b.dataset.band;
      renderNav();
      renderControlsAndList();
    });
    $('genreSel').addEventListener('change', (e) => { S.ui.genre = e.target.value; renderNav(); renderList(); });
    $('sortSel').addEventListener('change', (e) => { S.ui.sort = e.target.value; renderList(); });
    $('btnAdd').addEventListener('click', openAddDialog);

    $('nav').addEventListener('click', (e) => {
      const b = e.target.closest('.nav-i');
      if (!b) return;
      const kind = b.dataset.nav, v = b.dataset.v;
      if (kind === 'region') { S.ui.states.clear(); if (v !== 'all') S.ui.states.add(v); if (S.ui.tab !== 'states') S.ui.tab = 'tuner'; }
      else if (kind === 'band') { S.ui.band = S.ui.band === v ? 'all' : v; S.ui.tab = 'tuner'; }
      else if (kind === 'genre') { S.ui.genre = S.ui.genre === v ? 'all' : v; S.ui.tab = 'tuner'; }
      else if (kind === 'favs') S.ui.tab = 'favs';
      else if (kind === 'recent') S.ui.tab = 'recent';
      else if (kind === 'songs') { S.ui.tab = 'songs'; S.ui.songsLiked = false; }
      else if (kind === 'liked') { S.ui.tab = 'songs'; S.ui.songsLiked = true; }
      else if (kind === 'folder') { S.ui.tab = 'presets'; S.ui.folderId = v; }
      else if (kind === 'newfolder') { openFolderDialog(); return; }
      renderNav();
      renderControlsAndList();
    });

    $('btnCollapse').addEventListener('click', toggleSidebar);

    $('content').addEventListener('click', (e) => {
      if (handleSongsClick(e)) return;
      const more = e.target.closest('[data-more]');
      if (more) { loadState(more.dataset.more); return; }
      if (e.target.closest('[data-newfolder]')) { openFolderDialog(); return; }
      const del = e.target.closest('[data-delfolder]');
      if (del) {
        const f = S.folders.find((x) => x.id === del.dataset.delfolder);
        if (f && confirm('Delete preset folder “' + f.name + '”? Stations themselves are kept.')) {
          S.folders = S.folders.filter((x) => x.id !== f.id);
          store.set('folders', S.folders);
          renderAll();
        }
        e.stopPropagation();
        return;
      }
      const chip = e.target.closest('[data-folder]');
      if (chip) { S.ui.folderId = chip.dataset.folder; renderNav(); renderList(); return; }
      const act = e.target.closest('[data-act]');
      const tr = e.target.closest('tr[data-id]');
      if (!act || !tr) return;
      const st = lookup(tr.dataset.id);
      if (!st) return;
      switch (act.dataset.act) {
        case 'play':
          if (isCurrent(st) && isActivePlay(st)) pause(); else tune(st);
          break;
        case 'fav': toggleFav(st.id); break;
        case 'addpreset': e.stopPropagation(); openPopup(act, st.id); break;
        case 'site': window.hs.openExternal(st.homepage); break;
        case 'del': deleteCustom(st.id); break;
        case 'remove': {
          const folder = S.folders.find((f) => f.id === S.ui.folderId);
          if (folder) { folder.ids = folder.ids.filter((x) => x !== st.id); store.set('folders', S.folders); renderNav(); renderList(); }
          break;
        }
        default: break;
      }
    });
    $('content').addEventListener('dblclick', (e) => {
      const tr = e.target.closest('tr[data-id]');
      if (tr && !e.target.closest('button')) tune(lookup(tr.dataset.id));
    });

    $('quick').addEventListener('click', (e) => {
      const b = e.target.closest('[data-slot]');
      if (!b) return;
      const slot = parseInt(b.dataset.slot, 10);
      const st = S.presets[slot] ? lookup(S.presets[slot]) : null;
      if (st) tune(st);
      else if (S.current) { setSlot(slot, S.current.id); }
      else setStatus('Slot ' + (slot + 1) + ' is empty — tune a station, then click the slot to save it here.');
    });
    $('quick').addEventListener('contextmenu', (e) => {
      const b = e.target.closest('[data-slot]');
      if (!b) return;
      e.preventDefault();
      const slot = parseInt(b.dataset.slot, 10);
      if (S.presets[slot]) { S.presets[slot] = null; store.set('presets', S.presets); setStatus('Cleared Quick-Tune ' + (slot + 1)); renderQuick(); renderInfo(); }
    });

    $('info').addEventListener('click', (e) => {
      if (e.target.closest('[data-site]') && S.current) window.hs.openExternal(S.current.homepage);
      if (e.target.id === 'saveBtn' && S.current) {
        const v = $('saveSel').value;
        if (v.startsWith('f:')) addToFolder(v.slice(2), S.current.id);
        else if (v.startsWith('q:')) setSlot(parseInt(v.slice(2), 10), S.current.id);
      }
    });

    popup.addEventListener('click', (e) => {
      const id = popup.dataset.id;
      const pf = e.target.closest('[data-pf]');
      const ps = e.target.closest('[data-ps]');
      if (pf) addToFolder(pf.dataset.pf, id);
      else if (ps) setSlot(parseInt(ps.dataset.ps, 10), id);
      else if (e.target.closest('[data-pnew]')) { closePopup(); openFolderDialog(id); return; }
      closePopup();
    });
    document.addEventListener('click', (e) => { if (!popup.hidden && !popup.contains(e.target)) closePopup(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closePopup();
      const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement && document.activeElement.tagName);
      if (e.key === ' ' && !typing && !document.querySelector('dialog[open]')) { e.preventDefault(); togglePlay(); }
      if (e.key === '/' && !typing) { e.preventDefault(); $('search').focus(); }
    });

    $('addForm').addEventListener('submit', (e) => { e.preventDefault(); submitAdd(); });
    $('addCancel').addEventListener('click', () => $('addDlg').close());
    $('folderForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('folderName').value.trim();
      if (!name) return;
      const folder = createFolder(name);
      if (pendingFolderStation) addToFolder(folder.id, pendingFolderStation);
      pendingFolderStation = null;
      $('folderDlg').close();
    });
    $('folderCancel').addEventListener('click', () => { pendingFolderStation = null; $('folderDlg').close(); });

    window.hs.onTransport((cmd) => {
      if (cmd === 'toggle') togglePlay();
      else if (cmd === 'next') step(1);
      else if (cmd === 'prev') step(-1);
      else if (cmd === 'stop') stop();
      else if (cmd === 'shuffle') $('btnShuffle').click();
      else if (cmd === 'repeat') $('btnRepeat').click();
      else if (cmd === 'mute') $('btnMute').click();
      else if (cmd === 'volup') setVolume(S.settings.volume + 0.1);
      else if (cmd === 'voldown') setVolume(S.settings.volume - 0.1);
    });
    window.hs.onUI((cmd) => {
      if (cmd === 'add-stream') openAddDialog();
      else if (cmd === 'new-preset') openFolderDialog();
      else if (cmd === 'focus-search') { $('search').focus(); $('search').select(); }
      else if (cmd === 'toggle-sidebar') toggleSidebar();
      else if (cmd === 'settings') openSettings();
      else if (cmd === 'mini') setMini(!S.mini);
    });

    if ('mediaSession' in navigator) {
      const handlers = { play: togglePlay, pause: togglePlay, stop, nexttrack: () => step(1), previoustrack: () => step(-1) };
      Object.keys(handlers).forEach((k) => { try { navigator.mediaSession.setActionHandler(k, handlers[k]); } catch (err) { /* unsupported action */ } });
    }
  }

  let pendingFolderStation = null;
  function openFolderDialog(stationId) {
    pendingFolderStation = stationId || null;
    $('folderForm').reset();
    $('folderDlg').showModal();
    $('folderName').focus();
  }

  function toggleSidebar() {
    S.settings.leftCollapsed = !S.settings.leftCollapsed;
    store.set('settings', S.settings);
    renderTransport();
  }

  /* ------------------------------------------------------------------ boot */
  async function boot() {
    wire();
    initTools();
    initSettings();
    seedLocal();
    renderAll();
    if (S.settings.resume && S.settings.lastStationId) {
      const last = lookup(S.settings.lastStationId);
      if (last) tune(last, { silent: true });
    }
    setStatus('Loaded ' + S.stations.size + ' bundled stations — refreshing from the live directory…');
    const results = await Promise.all(STATE_CODES.map((code) => loadState(code)));
    const total = results.reduce((a, b) => a + b, 0);
    setStatus(total ? 'Live directory: ' + total + ' additional stations discovered' : 'Live directory unavailable or already up to date — ' + S.stations.size + ' stations ready');
  }

  boot();
})();
