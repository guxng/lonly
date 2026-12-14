/* =========================================================
   同频 TONGPIN — 前端（对接 Node API）
   主页 / 论坛 / 我的 · 真实账号 · 个性化 · 消息
   ========================================================= */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => n >= 10000 ? (n / 10000).toFixed(1).replace('.0', '') + 'w'
    : n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(Math.round(n || 0));

  const GRADS = [
    ['#B45309', '#F0A15A'], ['#2F4858', '#5B8C9E'], ['#7C2D12', '#C2410C'],
    ['#14532D', '#4D7C0F'], ['#4C1D95', '#7C3AED'], ['#831843', '#BE185D']
  ];
  const ACCENTS = [
    { name: '柿橙', value: '#D2542B' },
    { name: '靛青', value: '#2F5D8C' },
    { name: '苔绿', value: '#2E6B55' },
    { name: '玫红', value: '#B03A5B' },
    { name: '赭石', value: '#8A5A2B' },
    { name: '墨黑', value: '#2E2A25' }
  ];
  const CITY_OPTIONS = [
    '北京', '上海', '广州', '深圳', '杭州', '成都', '重庆', '武汉', '西安', '南京',
    '苏州', '天津', '长沙', '青岛', '厦门', '昆明', '大理', '丽江', '拉萨', '敦煌',
    '哈尔滨', '沈阳', '郑州', '合肥', '福州', '南宁', '海口', '贵阳', '南昌', '太原',
    '石家庄', '济南', '长春', '兰州', '银川', '西宁', '乌鲁木齐', '呼和浩特', '香港', '台北'
  ];

  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem('tf:' + key); return v ? JSON.parse(v) : fallback; }
      catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem('tf:' + key, JSON.stringify(value)); } catch { /* ignore */ }
    }
  };

  const state = {
    me: null,
    posts: [],
    messages: [],
    stats: { posts: 0, likes: 0, views: 0, comments: 0, saved: 0, unread: 0 },
    site: { posts: 0, people: 0, cities: 0, today: 0, users: 0 },
    view: 'home',
    type: 'all',
    city: 'all',
    q: '',
    sort: 'new',
    tab: 'msg',
    msgFilter: 'all',
    authTab: 'login',
    upload: { type: 'photo', items: [] },
    online: true,
    busy: false
  };

  const prefs = Object.assign({ theme: 'light', accent: '#D2542B' }, store.get('prefs', {}));

  /* ---------------------------------------------------- 请求 */
  async function api(path, opts = {}) {
    const init = { method: opts.method || 'GET', credentials: 'same-origin', headers: {} };
    if (opts.body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    let res;
    try {
      res = await fetch(path, init);
    } catch {
      state.online = false;
      throw Object.assign(new Error('未连接到服务'), { offline: true });
    }
    state.online = true;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || '请求失败'), { status: res.status });
    return data;
  }

  /* ---------------------------------------------------- 主题 */
  function accentInk(hex) {
    const c = String(hex).replace('#', '');
    if (c.length !== 6) return '#fff';
    const r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 142 ? '#1A0F09' : '#FFFFFF';
  }

  function applyTheme(theme, persist = true) {
    prefs.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = prefs.theme;
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', prefs.theme === 'dark' ? '#100F0D' : '#F4F1EA');
    const label = $('#themeLabel');
    if (label) label.textContent = prefs.theme === 'dark' ? '浅色模式' : '深色模式';
    savePrefs();
    if (persist && state.me) patchMe({ theme: prefs.theme }, true);
    if (state.view === 'me') syncSettingsState();
  }

  function applyAccent(hex, persist = true) {
    prefs.accent = hex;
    document.documentElement.style.setProperty('--accent', hex);
    document.documentElement.style.setProperty('--accent-ink', accentInk(hex));
    savePrefs();
    if (persist && state.me) patchMe({ accent: hex }, true);
    if (state.view === 'me') syncSettingsState();
  }

  function savePrefs() { store.set('prefs', prefs); }

  /** 设置页里不整页重绘，只同步选中态 */
  function syncSettingsState() {
    $$('.swatch').forEach(b => b.classList.toggle('is-active',
      b.dataset.accent.toLowerCase() === prefs.accent.toLowerCase()));
    $$('[data-theme-set]').forEach(b => b.classList.toggle('is-active', b.dataset.themeSet === prefs.theme));
    const custom = $('#customColor');
    if (custom) custom.value = prefs.accent;
  }

  /* ---------------------------------------------------- 小工具 */
  function gradFor(id = '') {
    let h = 7;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973;
    return GRADS[h % GRADS.length];
  }

  function avatarHTML(author, extra = '') {
    if (!author) {
      return `<span class="avatar ${extra}" style="background:var(--surface-2);color:var(--muted)" aria-hidden="true">
        <svg class="icon" style="width:14px;height:14px"><use href="#i-user"/></svg></span>`;
    }
    if (author.avatar) {
      return `<span class="avatar ${extra}" style="background-image:url('${author.avatar}')" aria-hidden="true"></span>`;
    }
    const g = Array.isArray(author.grad) && author.grad.length === 2 ? author.grad : gradFor(author.id);
    const [a, b] = g;
    const ch = (author.nickname || '同').slice(0, 1);
    return `<span class="avatar ${extra}" style="background:linear-gradient(140deg,${a},${b})" aria-hidden="true">${esc(ch)}</span>`;
  }

  function ago(ts) {
    const min = Math.max(0, (Date.now() - Number(ts || Date.now())) / 60000);
    if (min < 1) return '刚刚';
    if (min < 60) return `${Math.round(min)} 分钟前`;
    if (min < 1440) return `${Math.round(min / 60)} 小时前`;
    return `${Math.round(min / 1440)} 天前`;
  }

  const typeLabel = { photo: '照片', video: '视频', text: '文字' };

  function firstSentence(text = '') {
    const s = String(text).split(/[。！？!?\n]/)[0].trim();
    if (!s) return '分享了一个瞬间';
    return s.length > 28 ? s.slice(0, 28) + '…' : s;
  }

  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => el.classList.remove('is-on'), 2300);
  }

  function requireLogin() {
    if (state.me) return true;
    openModal('#loginPromptModal');
    return false;
  }

  async function copyLink() {
    const url = location.origin + location.pathname;
    try {
      if (!navigator.clipboard || !window.isSecureContext) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(url);
      toast('链接已复制，分享给朋友吧');
    } catch {
      window.prompt('复制下面的链接', url);
    }
  }

  /* ---------------------------------------------------- 路由 */
  function parseRoute() {
    const parts = (location.hash || '').replace(/^#\/?/, '').split('?')[0].split('/');
    const view = ['home', 'forum', 'me'].includes(parts[0]) ? parts[0] : 'home';
    const tab = ['msg', 'works', 'settings'].includes(parts[1]) ? parts[1] : null;
    return { view, tab };
  }

  function currentRoute() { return parseRoute().view; }

  function go(view, tab) {
    if (tab) state.tab = tab;
    const target = '#/' + view + (view === 'me' && state.tab ? '/' + state.tab : '');
    if (location.hash === target) { showView(view); return; }
    location.hash = target;
  }

  function showView(view) {
    const route = parseRoute();
    if (view === 'me' && route.tab) state.tab = route.tab;
    state.view = view;
    $$('.view').forEach(v => { v.hidden = v.id !== 'view-' + view; });
    $$('.side-link').forEach(a => a.classList.toggle('is-active', a.dataset.route === view));
    $$('.mnav').forEach(a => a.classList.toggle('is-active', a.dataset.route === view));
    document.title = view === 'forum' ? '论坛 · 同频 TONGPIN'
      : view === 'me' ? '我的 · 同频 TONGPIN' : '同频 TONGPIN · 多城实时分享';
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (view === 'home') renderHome();
    if (view === 'forum') renderForum();
    if (view === 'me') { renderMe(); loadMessages(); }
    updateSearchClear();
  }

  /* ---------------------------------------------------- 侧边栏 */
  function renderSidebar() {
    const el = $('#sideUser');
    if (!el) return;
    if (state.me) {
      el.innerHTML = `${avatarHTML(state.me)}
        <div class="side-user-txt"><b>${esc(state.me.nickname)}</b><span>${esc(state.me.city)} · 已登录</span></div>
        <svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg>`;
    } else {
      el.innerHTML = `<span class="avatar" style="background:var(--surface-2);color:var(--muted)" aria-hidden="true">
          <svg class="icon" style="width:15px;height:15px"><use href="#i-user"/></svg></span>
        <div class="side-user-txt"><b>未登录</b><span>登录 / 注册</span></div>
        <svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg>`;
    }
    const showDot = state.me && state.stats.unread > 0;
    ['#msgDot', '#msgDotMobile'].forEach(sel => { const d = $(sel); if (d) d.hidden = !showDot; });
  }

  /* ---------------------------------------------------- 主页 */
  function postCities() {
    const set = new Set();
    state.posts.forEach(p => { if (p.city) set.add(p.city); });
    return [...set];
  }

  function citySelectOptions() {
    const set = new Set(CITY_OPTIONS);
    if (state.me?.city) set.add(state.me.city);
    return [...set];
  }

  function renderCities() {
    const wrap = $('#cityPills');
    if (!wrap) return;
    const cities = postCities();
    if (state.city !== 'all' && !cities.includes(state.city)) state.city = 'all';
    wrap.hidden = cities.length === 0;
    wrap.innerHTML = `<button class="city-pill ${state.city === 'all' ? 'is-active' : ''}" data-city="all">全部城市</button>` +
      cities.map(c => `<button class="city-pill ${state.city === c ? 'is-active' : ''}" data-city="${esc(c)}">${esc(c)}</button>`).join('');
  }

  function renderPeople() {
    const el = $('#peopleList');
    if (!el) return;
    const seen = new Set();
    const list = [];
    for (const p of state.posts) {
      if (!p.author || seen.has(p.author.id)) continue;
      seen.add(p.author.id);
      list.push({ author: p.author, city: p.city });
      if (list.length >= 6) break;
    }
    el.innerHTML = list.length
      ? list.map(x => `<li>${avatarHTML(x.author)}<div><b>${esc(x.author.nickname)}</b><span>${esc(x.city)}</span></div><i></i></li>`).join('')
      : '<li class="people-empty">还没有分享者，等你来。</li>';
  }

  function topTags() {
    const map = new Map();
    state.posts.forEach(p => (p.tags || []).forEach(t => map.set(t, (map.get(t) || 0) + 1)));
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }

  function renderRank() {
    const el = $('#rankList');
    if (!el) return;
    const tags = topTags();
    el.innerHTML = tags.length
      ? tags.map(([name, count], i) => `
        <li data-tag="${esc(name)}"><i>${String(i + 1).padStart(2, '0')}</i>
        <span class="rank-title">#${esc(name)}</span><em>${count}</em></li>`).join('')
      : '<li class="rank-empty">还没有话题，发布时带上 #话题 试试。</li>';
  }

  function visiblePosts() {
    const q = state.q.trim().toLowerCase();
    return state.posts.filter(p => {
      if (state.type !== 'all' && p.type !== state.type) return false;
      if (state.city !== 'all' && p.city !== state.city) return false;
      if (q) {
        const hay = [p.text, p.city, p.author?.nickname, ...(p.tags || [])].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => state.sort === 'hot' ? b.likes - a.likes : b.createdAt - a.createdAt);
  }

  function actionHTML(p) {
    return `
      <button class="act ${p.liked ? 'is-liked' : ''}" data-act="like" aria-pressed="${p.liked}" aria-label="喜欢">
        <svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg><span data-like-count>${fmt(p.likes)}</span>
      </button>
      <button class="act" data-act="comment" aria-label="评论">
        <svg class="icon" aria-hidden="true"><use href="#i-comment"/></svg><span>${fmt(p.comments)}</span>
      </button>
      <button class="act" data-act="share" aria-label="分享">
        <svg class="icon" aria-hidden="true"><use href="#i-share"/></svg>
      </button>
      <button class="act act-bookmark ${p.saved ? 'is-saved' : ''}" data-act="save" aria-pressed="${p.saved}" aria-label="收藏">
        <svg class="icon" aria-hidden="true"><use href="#i-bookmark"/></svg>
      </button>`;
  }

  function cardHTML(p, i) {
    const ind = `style="--i:${Math.min(i, 8)}"`;
    const author = p.author;
    const fresh = p.mine && Date.now() - p.createdAt < 5 * 60000;

    if (p.type === 'text') {
      return `
      <article class="card card-text" data-id="${p.id}" ${ind} tabindex="0" role="button" aria-label="查看详情">
        <span class="quote-mark" aria-hidden="true">“</span>
        <blockquote class="quote">${esc(p.text)}</blockquote>
        ${p.tags.length ? `<div class="card-tags">${p.tags.map(t => `<span>#${esc(t)}</span>`).join('')}</div>` : ''}
        <div class="author">
          ${avatarHTML(author)}
          <div class="author-txt">
            <div class="author-name">${esc(author?.nickname || '同频用户')}</div>
            <div class="author-meta"><svg class="icon" aria-hidden="true"><use href="#i-pin"/></svg>${esc(p.city)} · ${ago(p.createdAt)}</div>
          </div>
        </div>
        <div class="actions">${actionHTML(p)}</div>
      </article>`;
    }

    const isVideoFile = p.media && /\.(mp4|webm|mov)$/i.test(p.media.src);
    const media = isVideoFile
      ? `<video src="${p.media.src}" muted loop autoplay playsinline></video>`
      : `<img src="${p.media.src}" alt="${esc(p.text || (p.type === 'video' ? '视频' : '分享图片'))}" loading="lazy">`;

    return `
    <article class="card" data-id="${p.id}" ${ind} tabindex="0" role="button" aria-label="查看详情">
      <div class="card-media" style="aspect-ratio:${p.media ? p.media.w + ' / ' + p.media.h : '4 / 5'}">
        ${media}
        <span class="badge-city"><svg class="icon" aria-hidden="true"><use href="#i-pin"/></svg>${esc(p.city)}</span>
        ${p.type === 'video' ? `
          <div class="play-btn"><span><svg class="icon" aria-hidden="true"><use href="#i-play"/></svg></span></div>
          <span class="badge-time">${p.duration || '00:10'}</span>` : ''}
        ${fresh ? '<span class="badge-city" style="left:auto;right:9px;top:9px">刚刚发布</span>' : ''}
      </div>
      <div class="card-body">
        <div class="author">
          ${avatarHTML(author)}
          <div class="author-txt">
            <div class="author-name">${esc(author?.nickname || '同频用户')}</div>
            <div class="author-meta"><svg class="icon" aria-hidden="true"><use href="#i-clock"/></svg>${ago(p.createdAt)}</div>
          </div>
        </div>
        ${p.text ? `<p class="caption">${esc(p.text)}</p>` : ''}
        ${p.tags.length ? `<div class="card-tags">${p.tags.map(t => `<span>#${esc(t)}</span>`).join('')}</div>` : ''}
        <div class="actions">${actionHTML(p)}</div>
      </div>
    </article>`;
  }

  function feedCols() {
    const w = $('#feedGrid')?.clientWidth || 800;
    if (w < 520) return 1;
    if (w < 780) return 2;
    return 3;
  }

  function renderSiteStats() {
    const s = state.site || {};
    const set = (sel, v) => { const el = $(sel); if (el) el.textContent = v; };
    set('#statToday', fmt(s.today || 0));
    set('#statPeople', fmt(s.people || 0));
    set('#statCities', fmt(s.cities || 0));
    const eyebrow = $('#eyebrowText');
    if (eyebrow) {
      eyebrow.innerHTML = s.cities
        ? `实时共享 · <em>${s.cities}</em> 座城市同频`
        : '实时共享 · 从第一条分享开始';
    }
    const bar = $('#barStats');
    if (bar) {
      bar.innerHTML = s.posts
        ? `<i aria-hidden="true"></i>${fmt(s.posts)} 条分享 · ${s.cities} 座城市`
        : '<i aria-hidden="true"></i>还没有人分享';
    }
    const pc = $('#peopleCount');
    if (pc) pc.textContent = `${s.people || 0} 位`;
  }

  function renderLatest() {
    const list = $('#latestList');
    const foot = $('#latestFoot');
    if (!list) return;
    const items = state.posts.slice(0, 4);
    if (!items.length) {
      list.innerHTML = `
        <li class="live-empty">
          <span class="live-thumb-text" aria-hidden="true">+</span>
          <div><b>还没有内容</b><span>发布第一条分享，这里会实时出现</span></div>
        </li>`;
      if (foot) foot.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-users"/></svg>${state.site.users || 0} 位注册用户 · 等待第一条分享`;
      return;
    }
    list.innerHTML = items.map(p => `
      <li>
        ${p.media
          ? `<img src="${p.media.src}" alt="" loading="lazy">`
          : `<span class="live-thumb-text" aria-hidden="true">文</span>`}
        <div><b>${esc(p.author?.nickname || '同频用户')}</b>
        <span>${esc(p.city)} · ${typeLabel[p.type]}</span></div>
        <time>${ago(p.createdAt)}</time>
      </li>`).join('');
    if (foot) foot.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-users"/></svg>${state.site.people || 0} 位分享者 · ${state.site.cities || 0} 座城市`;
  }

  function renderHome() {
    renderCities();
    renderPeople();
    renderRank();
    renderSiteStats();
    renderLatest();

    const grid = $('#feedGrid');
    if (!grid) return;
    const list = visiblePosts();
    const n = feedCols();
    grid.innerHTML = '';
    const cols = [];
    for (let i = 0; i < n; i++) {
      const col = document.createElement('div');
      col.className = 'feed-col-inner';
      grid.appendChild(col);
      cols.push({ el: col, h: 0 });
    }
    list.forEach((p, i) => {
      const tpl = document.createElement('template');
      tpl.innerHTML = cardHTML(p, i).trim();
      const card = tpl.content.firstElementChild;
      let target = cols[0];
      for (const c of cols) if (c.h < target.h) target = c;
      target.el.appendChild(card);
      target.h += card.offsetHeight + 18;
    });

    const emptyEl = $('#empty');
    if (emptyEl) {
      emptyEl.hidden = list.length > 0;
      const span = emptyEl.querySelector('span');
      if (span) {
        span.textContent = !state.online
          ? '未连接到服务，请运行 npm start 后刷新页面。'
          : state.posts.length === 0
            ? '还没有人分享，成为第一个记录此刻的人。'
            : '换一个城市或关键词试试。';
      }
    }
    const endEl = $('#feedEnd');
    if (endEl) endEl.style.display = list.length ? '' : 'none';

    const parts = [state.city === 'all' ? '全部城市' : state.city];
    if (state.q.trim()) parts.push(`搜索「${state.q.trim()}」`);
    if (state.type !== 'all') parts.push(typeLabel[state.type]);
    parts.push(`${list.length} 条`);
    $('#feedTitle').textContent = state.city === 'all' ? '广场' : state.city;
    $('#feedSub').textContent = parts.join(' · ');

    const note = $('#cityNote');
    const noteCity = state.city === 'all' ? (state.me?.city || '') : state.city;
    if (note) {
      if (!noteCity) {
        note.innerHTML = '还没有设置城市，登录后可以在「我的 · 设置」里选择。';
      } else {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const count = state.posts.filter(p => p.city === noteCity && p.createdAt >= start.getTime()).length;
        note.innerHTML = `你在 <b>${esc(noteCity)}</b>，今天同城有 <b>${count}</b> 条新分享。`;
      }
    }
  }

  /* ---------------------------------------------------- 论坛 */
  function threadHTML(p) {
    const thumb = p.media
      ? `<img class="thread-thumb" src="${p.media.src}" alt="" loading="lazy">`
      : `<div class="thread-thumb is-text" aria-hidden="true">文</div>`;
    const rest = String(p.text || '').replace(firstSentence(p.text), '').replace(/^[。！？!?\s]+/, '');
    const excerpt = rest || `来自${p.city}的${typeLabel[p.type]}${p.tags.length ? ' · #' + p.tags.join(' #') : ''}`;
    return `
      <article class="thread" data-id="${p.id}" tabindex="0" role="button" aria-label="打开讨论">
        ${thumb}
        <div class="thread-body">
          <h3 class="thread-title">${esc(firstSentence(p.text))}</h3>
          <p class="thread-excerpt">${esc(excerpt)}</p>
          <div class="thread-meta">
            ${avatarHTML(p.author)}
            <span>${esc(p.author?.nickname || '同频用户')}</span><span class="dot">·</span><span>${esc(p.city)}</span>
            <span class="dot">·</span><span>${ago(p.createdAt)}</span>
          </div>
        </div>
        <div class="thread-stats">
          <span><svg class="icon" aria-hidden="true"><use href="#i-eye"/></svg>${fmt(p.views)}</span>
          <span><svg class="icon" aria-hidden="true"><use href="#i-comment"/></svg>${fmt(p.comments)}</span>
          <span><svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg>${fmt(p.likes)}</span>
        </div>
      </article>`;
  }

  function renderForum() {
    const listEl = $('#forumList');
    if (!listEl) return;
    const q = state.q.trim().toLowerCase();
    const list = state.posts.filter(p => {
      if (!q) return true;
      return [p.text, p.city, p.author?.nickname, ...(p.tags || [])].join(' ').toLowerCase().includes(q);
    }).sort((a, b) => b.createdAt - a.createdAt);

    listEl.innerHTML = list.map(threadHTML).join('');
    $('#forumEmpty').hidden = list.length > 0;
    const fp = $('#forumEmpty p');
    if (fp) fp.textContent = state.posts.length ? '没有找到相关内容' : '论坛还没有内容';
    $('#forumCount').textContent = q
      ? `搜索「${state.q.trim()}」 · ${list.length} 条`
      : `全部讨论 · ${list.length} 条`;
    updateSearchClear();
  }

  /* ---------------------------------------------------- 我的 */
  function renderMe() {
    const root = $('#meRoot');
    if (!root) return;
    const st = $('#meStatus');
    if (st) st.textContent = state.me ? `已登录 · ${state.me.nickname}` : '未登录';

    if (!state.me) {
      root.innerHTML = loginHTML();
      return;
    }

    const stats = state.stats;
    const unread = stats.unread || 0;
    root.innerHTML = `
      <div class="profile-card">
        <div class="profile-top">
          <button class="profile-avatar" data-change-avatar aria-label="更换头像">
            ${avatarHTML(state.me)}
            <span class="avatar-edit"><svg class="icon" aria-hidden="true"><use href="#i-camera"/></svg></span>
          </button>
          <div class="profile-txt">
            <div class="profile-name">${esc(state.me.nickname)}</div>
            <div class="profile-sub">
              <svg class="icon" aria-hidden="true"><use href="#i-pin"/></svg>${esc(state.me.city)}
              <span class="dot" style="opacity:.4">·</span>加入于 ${new Date(state.me.createdAt).toLocaleDateString('zh-CN')}
              <span class="profile-badge">@${esc(state.me.account)}</span>
            </div>
          </div>
          <dl class="profile-stats">
            <div><dt>作品</dt><dd>${stats.posts}</dd></div>
            <div><dt>获赞</dt><dd>${fmt(stats.likes)}</dd></div>
            <div><dt>浏览</dt><dd>${fmt(stats.views)}</dd></div>
            <div><dt>收藏</dt><dd>${stats.saved}</dd></div>
          </dl>
        </div>
      </div>

      <div class="me-tabs" role="tablist">
        <button class="me-tab ${state.tab === 'msg' ? 'is-active' : ''}" data-me-tab="msg" role="tab">
          <svg class="icon" style="width:14px;height:14px" aria-hidden="true"><use href="#i-bell"/></svg>消息
          ${unread ? `<span class="count">${unread}</span>` : ''}
        </button>
        <button class="me-tab ${state.tab === 'works' ? 'is-active' : ''}" data-me-tab="works" role="tab">作品</button>
        <button class="me-tab ${state.tab === 'settings' ? 'is-active' : ''}" data-me-tab="settings" role="tab">设置</button>
      </div>
      <div class="me-panel">${mePanelHTML()}</div>`;
    syncSettingsState();
  }

  function loginHTML() {
    const tab = state.authTab;
    return `
      <div class="login-card">
        <div class="login-mark" aria-hidden="true">
          <svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="9.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="14" cy="14" r="3.1" fill="currentColor"/><circle cx="14" cy="4.8" r="1.7" fill="currentColor"/></svg>
        </div>
        <h2>${tab === 'login' ? '登录同频' : '注册同频'}</h2>
        <p class="sub">${tab === 'login'
          ? '登录后可以保存分享记录、查看浏览与互动消息，并自定义页面色调。'
          : '创建账号后，你的分享、点赞与消息会保存在服务器上。'}</p>

        <div class="auth-tabs" role="tablist">
          <button class="auth-tab ${tab === 'login' ? 'is-active' : ''}" data-auth-tab="login">登录</button>
          <button class="auth-tab ${tab === 'register' ? 'is-active' : ''}" data-auth-tab="register">注册</button>
        </div>

        <form class="login-form" id="authForm" novalidate>
          ${tab === 'register' ? '<input id="authNick" maxlength="20" placeholder="昵称（会展示在分享上）" aria-label="昵称">' : ''}
          <input id="authAccount" maxlength="32" placeholder="账号（字母 / 数字 / _ . @ -）" autocomplete="username" aria-label="账号">
          <input id="authPassword" type="password" maxlength="72" placeholder="密码（至少 6 位）" autocomplete="${tab === 'login' ? 'current-password' : 'new-password'}" aria-label="密码">
          ${tab === 'register' ? `<select id="authCity" class="login-select" aria-label="所在城市">
            ${CITY_OPTIONS.map(c => `<option>${c}</option>`).join('')}
          </select>` : ''}
          <p class="auth-error" id="authError" hidden></p>
          <button class="btn btn-primary btn-block" type="submit" id="authSubmit">${tab === 'login' ? '登录' : '创建账号'}</button>
        </form>

        <p class="login-note">${tab === 'login'
          ? '还没有账号？点上方「注册」，几秒就能创建。'
          : '账号用于登录，昵称会展示在分享上；密码加盐哈希后保存。'}</p>
        <div class="login-tips"><span>保存记录</span><span>消息通知</span><span>个性色调</span></div>
      </div>`;
  }

  function mePanelHTML() {
    if (state.tab === 'works') return worksHTML();
    if (state.tab === 'settings') return settingsHTML();
    return messagesHTML();
  }

  const msgMeta = {
    view: { icon: 'i-eye', label: '浏览' },
    like: { icon: 'i-heart', label: '点赞' },
    comment: { icon: 'i-comment', label: '评论' },
    push: { icon: 'i-bell', label: '推送' }
  };

  function messagesHTML() {
    const s = state.stats;
    const list = state.messages.filter(m => state.msgFilter === 'all' || m.kind === state.msgFilter);
    const pushes = state.messages.filter(m => m.kind === 'push').length;

    return `
      <div class="msg-summary">
        <div class="msg-stat"><header><svg class="icon" aria-hidden="true"><use href="#i-eye"/></svg>浏览</header>
          <b>${fmt(s.views)}<em>累计</em></b></div>
        <div class="msg-stat"><header><svg class="icon" aria-hidden="true"><use href="#i-comment"/></svg>评论</header>
          <b>${fmt(s.comments)}<em>累计</em></b></div>
        <div class="msg-stat"><header><svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg>点赞</header>
          <b>${fmt(s.likes)}<em>累计</em></b></div>
        <div class="msg-stat"><header><svg class="icon" aria-hidden="true"><use href="#i-bell"/></svg>推送</header>
          <b>${pushes}<em>条</em></b></div>
      </div>

      <div class="msg-toolbar">
        ${['all', 'view', 'comment', 'like', 'push'].map(k => `
          <button class="msg-chip ${state.msgFilter === k ? 'is-active' : ''}" data-msg-filter="${k}">
            ${k === 'all' ? '全部' : msgMeta[k].label}
          </button>`).join('')}
        <button class="msg-mark" data-mark-read>全部标为已读</button>
      </div>

      <div class="msg-list">
        ${list.length ? list.map(m => {
          const meta = msgMeta[m.kind] || msgMeta.push;
          const who = m.actor ? `<span class="msg-who">${esc(m.actor.nickname)}</span> ` : '';
          return `
            <div class="msg-item ${m.read ? '' : 'is-unread'}" data-kind="${m.kind}">
              <span class="msg-ico"><svg class="icon" aria-hidden="true"><use href="#${meta.icon}"/></svg></span>
              <div class="msg-text">${who}${m.text}</div>
              <time class="msg-time">${ago(m.createdAt)}</time>
            </div>`;
        }).join('') : '<div class="me-empty"><p>还没有消息</p><span>发布内容后，浏览、评论与点赞会出现在这里。</span></div>'}
      </div>`;
  }

  function worksHTML() {
    const mine = state.posts.filter(p => p.mine).sort((a, b) => b.createdAt - a.createdAt);
    if (!mine.length) {
      return `<div class="me-empty">
        <p>还没有发布过内容</p>
        <span>点「发布」，作品会出现在这里，并统计浏览与互动。</span>
        <div style="margin-top:16px"><button class="btn btn-primary" data-upload>去发布</button></div>
      </div>`;
    }
    return `<div class="work-list">
      ${mine.map(p => `
        <div class="work-row" data-id="${p.id}" tabindex="0" role="button">
          ${p.media
            ? `<img class="work-thumb" src="${p.media.src}" alt="" loading="lazy">`
            : '<div class="work-thumb is-text" aria-hidden="true">文</div>'}
          <div>
            <div class="work-title">${esc(firstSentence(p.text))}</div>
            <div class="work-sub">${esc(p.city)} · ${typeLabel[p.type]} · ${ago(p.createdAt)}</div>
          </div>
          <div class="work-stats">
            <span><svg class="icon" aria-hidden="true"><use href="#i-eye"/></svg>${fmt(p.views)}</span>
            <span><svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg>${fmt(p.likes)}</span>
            <span><svg class="icon" aria-hidden="true"><use href="#i-comment"/></svg>${fmt(p.comments)}</span>
          </div>
        </div>`).join('')}
    </div>`;
  }

  function settingsHTML() {
    return `
      <div class="settings">
        <div class="setting-row">
          <div class="setting-label"><b>头像</b><span>用于你的分享与评论</span></div>
          <div class="setting-ctl">
            ${avatarHTML(state.me)}
            <button class="btn btn-ghost" data-change-avatar>更换头像</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-label"><b>昵称</b><span>最多 20 个字</span></div>
          <div class="setting-ctl">
            <input class="text-input" id="nameInput" maxlength="20" value="${esc(state.me.nickname)}" aria-label="昵称">
            <button class="btn btn-ghost" data-save-name>保存</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-label"><b>所在城市</b><span>会显示在你的分享上</span></div>
          <div class="setting-ctl">
            <select class="text-input" id="cityInput" aria-label="所在城市">
              ${citySelectOptions().map(c => `<option ${c === state.me.city ? 'selected' : ''}>${esc(c)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-label"><b>页面色调</b><span>可选预设，也可以自定义任意颜色</span></div>
          <div class="setting-ctl">
            <div class="swatches">
              ${ACCENTS.map(a => `
                <button class="swatch ${prefs.accent.toLowerCase() === a.value.toLowerCase() ? 'is-active' : ''}"
                  data-accent="${a.value}" style="background:${a.value}" title="${a.name}" aria-label="${a.name}"></button>`).join('')}
            </div>
            <label class="color-pick" title="自定义颜色">
              <input type="color" id="customColor" value="${prefs.accent}" aria-label="自定义颜色">
              <span>自定义</span>
            </label>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-label"><b>外观</b><span>浅色 / 深色</span></div>
          <div class="setting-ctl">
            <div class="seg">
              <button data-theme-set="light" class="${prefs.theme === 'light' ? 'is-active' : ''}">浅色</button>
              <button data-theme-set="dark" class="${prefs.theme === 'dark' ? 'is-active' : ''}">深色</button>
            </div>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-label"><b>账号</b><span>@${esc(state.me.account)} · 加入于 ${new Date(state.me.createdAt).toLocaleDateString('zh-CN')}</span></div>
          <div class="setting-ctl">
            <button class="btn btn-ghost danger-btn" data-logout>
              <svg class="icon" aria-hidden="true"><use href="#i-logout"/></svg>退出登录
            </button>
          </div>
        </div>
      </div>`;
  }

  /* ---------------------------------------------------- 数据动作 */
  async function loadMessages() {
    if (!state.me) return;
    try {
      const d = await api('/api/messages');
      state.messages = d.messages;
      state.stats = d.stats;
      renderSidebar();
      if (state.view === 'me') renderMe();
    } catch { /* 忽略 */ }
  }

  async function login(account, password) {
    await api('/api/auth/login', { method: 'POST', body: { account, password } });
    await refreshAll();
    toast('已登录，欢迎回来');
  }

  async function register(nickname, account, password, city) {
    await api('/api/auth/register', { method: 'POST', body: { nickname, account, password, city } });
    await refreshAll();
    toast('账号已创建');
  }

  async function logout() {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
    await refreshAll();
    state.tab = 'msg';
    showView('me');
    toast('已退出登录');
  }

  async function patchMe(patch, quiet) {
    if (!state.me) return null;
    try {
      const d = await api('/api/me', { method: 'PATCH', body: patch });
      state.me = d.user;
      renderSidebar();
      return d.user;
    } catch (err) {
      if (!quiet) toast(err.message);
      return null;
    }
  }

  async function refreshAll() {
    try {
      const d = await api('/api/bootstrap');
      state.me = d.me;
      state.posts = d.posts;
      state.messages = d.messages || [];
      state.stats = d.stats;
      if (d.site) state.site = d.site;
      state.online = true;
      if (d.me) {
        prefs.theme = d.me.theme || prefs.theme;
        prefs.accent = d.me.accent || prefs.accent;
        savePrefs();
        applyTheme(prefs.theme, false);
        applyAccent(prefs.accent, false);
      }
    } catch (err) {
      state.online = false;
    }
    renderSidebar();
    if (state.view === 'home') renderHome();
    if (state.view === 'forum') renderForum();
    if (state.view === 'me') renderMe();
  }

  /* ---------------------------------------------------- 点赞 / 收藏 */
  async function toggleLike(p, btn) {
    if (!requireLogin()) return;
    const next = !p.liked;
    p.liked = next;
    p.likes += next ? 1 : -1;
    if (btn) {
      btn.classList.toggle('is-liked', next);
      btn.setAttribute('aria-pressed', String(next));
      const c = $('[data-like-count]', btn);
      if (c) c.textContent = fmt(p.likes);
    }
    try {
      const d = await api(`/api/posts/${p.id}/like`, { method: 'POST', body: { on: next } });
      p.likes = d.likes;
      if (btn) {
        const c = $('[data-like-count]', btn);
        if (c) c.textContent = fmt(p.likes);
      }
    } catch (err) {
      p.liked = !next;
      p.likes += next ? -1 : 1;
      if (btn) {
        btn.classList.toggle('is-liked', p.liked);
        const c = $('[data-like-count]', btn);
        if (c) c.textContent = fmt(p.likes);
      }
      toast(err.message);
    }
  }

  async function toggleSave(p, btn) {
    if (!requireLogin()) return;
    const next = !p.saved;
    p.saved = next;
    if (btn) {
      btn.classList.toggle('is-saved', next);
      btn.setAttribute('aria-pressed', String(next));
      toast(next ? '已加入收藏' : '已取消收藏');
    }
    try {
      await api(`/api/posts/${p.id}/save`, { method: 'POST', body: { on: next } });
    } catch (err) {
      p.saved = !next;
      if (btn) btn.classList.toggle('is-saved', p.saved);
      toast(err.message);
    }
  }

  /* ---------------------------------------------------- 详情 */
  function openDetailShell(p, comments) {
    const isVideoFile = p.media && /\.(mp4|webm|mov)$/i.test(p.media.src);
    const media = p.type === 'video'
      ? (isVideoFile
          ? `<video src="${p.media.src}" controls autoplay playsinline></video>`
          : `<img src="${p.media.src}" alt="视频预览">`)
      : p.type === 'photo'
        ? `<img src="${p.media.src}" alt="${esc(p.text)}">`
        : `<div style="padding:56px;text-align:center">
             <span style="font-family:var(--font-display);font-size:60px;color:var(--accent);opacity:.4">“</span>
             <p style="font-family:var(--font-display);font-size:20px;color:#F2EDE4;line-height:1.8;max-width:380px">${esc(p.text)}</p>
           </div>`;

    $('#detailBody').innerHTML = `
      <div class="detail-media" ${p.type === 'text' ? 'style="background:#171310"' : ''}>${media}</div>
      <div class="detail-info">
        <div class="author">
          ${avatarHTML(p.author)}
          <div class="author-txt">
            <div class="author-name">${esc(p.author?.nickname || '同频用户')}</div>
            <div class="author-meta"><svg class="icon" aria-hidden="true"><use href="#i-pin"/></svg>${esc(p.city)} · ${ago(p.createdAt)} · ${fmt(p.views)} 次浏览</div>
          </div>
          <button class="btn btn-ghost" style="margin-left:auto;padding:6px 14px;font-size:12px" data-follow>关注</button>
        </div>
        ${p.type !== 'text' ? `<p class="detail-caption">${esc(p.text)}</p>` : ''}
        ${p.tags.length ? `<div class="detail-tags">${p.tags.map(t => `<span class="tag" data-tag="${esc(t)}">${esc(t)}</span>`).join('')}</div>` : ''}
        <div class="detail-actions">
          <button class="act ${p.liked ? 'is-liked' : ''}" data-act="like" data-id="${p.id}">
            <svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg><span data-like-count>${fmt(p.likes)}</span>
          </button>
          <button class="act" data-act="share" data-id="${p.id}"><svg class="icon" aria-hidden="true"><use href="#i-share"/></svg>分享</button>
          <button class="act act-bookmark ${p.saved ? 'is-saved' : ''}" data-act="save" data-id="${p.id}">
            <svg class="icon" aria-hidden="true"><use href="#i-bookmark"/></svg>收藏
          </button>
        </div>
        <div class="comments">
          <h4>评论 <span data-comment-count>${p.comments}</span></h4>
          <div id="commentList">${comments === null ? '<p class="small muted">加载中…</p>' : comments.map(c => `
            <div class="comment">
              ${avatarHTML(c.author)}
              <div><b>${esc(c.author?.nickname || '同频用户')}</b> <small>${ago(c.createdAt)}</small><p>${esc(c.text)}</p></div>
            </div>`).join('') || '<p class="small muted">还没有评论，来说两句。</p>'}</div>
          <form class="comment-form" data-comment-form data-id="${p.id}">
            <input type="text" maxlength="200" placeholder="说点什么…" aria-label="写评论">
            <button type="submit" aria-label="发送"><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button>
          </form>
        </div>
      </div>`;
    openModal('#detailModal');
  }

  async function openDetail(id) {
    const p = state.posts.find(x => x.id === id);
    if (!p) return;
    openDetailShell(p, null);
    api(`/api/posts/${id}/view`, { method: 'POST' })
      .then(d => { p.views = d.views; })
      .catch(() => {});
    try {
      const d = await api(`/api/posts/${id}/comments`);
      if (d.post) Object.assign(p, { likes: d.post.likes, comments: d.post.comments });
      const list = $('#commentList');
      if (list) {
        list.innerHTML = d.comments.length ? d.comments.map(c => `
          <div class="comment">
            ${avatarHTML(c.author)}
            <div><b>${esc(c.author?.nickname || '同频用户')}</b> <small>${ago(c.createdAt)}</small><p>${esc(c.text)}</p></div>
          </div>`).join('') : '<p class="small muted">还没有评论，来说两句。</p>';
      }
    } catch { /* 离线时静默 */ }
  }

  async function submitComment(form) {
    if (!requireLogin()) return;
    const input = $('input', form);
    const text = input.value.trim();
    if (!text) return;
    const id = form.dataset.id;
    try {
      const d = await api(`/api/posts/${id}/comments`, { method: 'POST', body: { text } });
      const list = $('#commentList');
      const empty = list.querySelector('.muted');
      if (empty) empty.remove();
      list.insertAdjacentHTML('beforeend', `
        <div class="comment">${avatarHTML(d.comment.author)}
          <div><b>${esc(d.comment.author.nickname)}</b> <small>刚刚</small><p>${esc(d.comment.text)}</p></div>
        </div>`);
      input.value = '';
      const p = state.posts.find(x => x.id === id);
      if (p) p.comments = d.comments;
      const counter = $('[data-comment-count]');
      if (counter) counter.textContent = d.comments;
      toast('评论已发送');
    } catch (err) { toast(err.message); }
  }

  /* ---------------------------------------------------- 上传 */
  let pendingUpload = false;

  function openUpload() {
    if (!state.me) { pendingUpload = true; openModal('#loginPromptModal'); return; }
    resetUpload();
    const sel = $('#citySelect');
    if (sel) sel.innerHTML = citySelectOptions().map(c => `<option ${c === state.me.city ? 'selected' : ''}>${esc(c)}</option>`).join('');
    openModal('#uploadModal');
  }

  function resetUpload() {
    state.upload.items = [];
    $('#previews').innerHTML = '';
    $('#captionInput').value = '';
    $('#tagsInput').value = '';
    $('#charCount').textContent = '0 / 120';
    $('#fileInput').value = '';
    selectTab('photo');
  }

  function selectTab(type) {
    state.upload.type = type;
    $$('.tab').forEach(t => {
      const on = t.dataset.tab === type;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    const isText = type === 'text';
    $('#dropzone').style.display = isText ? 'none' : '';
    $('#previews').style.display = isText ? 'none' : '';
    $('#fileInput').accept = type === 'video' ? 'video/*' : 'image/*';
    $('#fileInput').multiple = type === 'photo';
    $('#dzHint').textContent = type === 'video' ? '支持 MP4 / WebM / MOV，最大 18MB' : '支持 JPG / PNG / WebP，最多 9 张';
    $('#captionInput').placeholder = isText
      ? '写下此刻想说的话，可以是三行，也可以只有一句……'
      : '写下此刻的心情、地点或一个小故事……';
  }

  function readImage(file, max, quality) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.round(img.naturalWidth * scale);
        const h = Math.round(img.naturalHeight * scale);
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve({ src: cv.toDataURL('image/jpeg', quality), w, h });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('read fail')); };
      img.src = url;
    });
  }

  function readDataUrl(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = reject;
      fr.readAsDataURL(file);
    });
  }

  async function addFiles(files) {
    const type = state.upload.type;
    if (type === 'text') return;
    const max = type === 'video' ? 1 : 9;
    const accept = type === 'video' ? f => f.type.startsWith('video') : f => f.type.startsWith('image');

    for (const f of [...files]) {
      if (state.upload.items.length >= max) break;
      if (!accept(f)) { toast(type === 'video' ? '请选择视频文件' : '请选择图片文件'); continue; }
      if (type === 'video') {
        if (f.size > 18 * 1024 * 1024) { toast('视频超过 18MB'); continue; }
        try {
          const src = await readDataUrl(f);
          state.upload.items.push({ kind: 'video', src, w: 9, h: 16 });
          renderPreviews();
        } catch { toast('视频读取失败'); }
      } else {
        if (f.size > 12 * 1024 * 1024) { toast('图片超过 12MB'); continue; }
        try {
          const { src, w, h } = await readImage(f, 1400, .82);
          state.upload.items.push({ kind: 'image', src, w, h });
          renderPreviews();
        } catch { toast('图片读取失败'); }
      }
    }
  }

  function renderPreviews() {
    $('#previews').innerHTML = state.upload.items.map((it, i) => `
      <div class="preview">
        ${it.kind === 'video'
          ? `<video src="${it.src}" muted playsinline></video><span class="preview-badge">视频</span>`
          : `<img src="${it.src}" alt="">`}
        <button type="button" data-remove="${i}" aria-label="移除"><svg class="icon" aria-hidden="true"><use href="#i-close"/></svg></button>
      </div>`).join('');
  }

  async function publish() {
    if (!requireLogin() || state.busy) return;
    const type = state.upload.type;
    const text = $('#captionInput').value.trim();
    const tags = $('#tagsInput').value.trim().split(/[\s,，#]+/).filter(Boolean).slice(0, 3);
    const city = $('#citySelect').value || state.me.city;

    if (type === 'text' && !text) { toast('写点什么再发布吧'); $('#captionInput').focus(); return; }
    if (type !== 'text' && !state.upload.items.length) { toast('先选择要分享的文件'); return; }

    const btn = $('#publishBtn');
    const label = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = '发布中…';
    state.busy = true;

    try {
      const item = state.upload.items[0];
      const body = { type, text, tags, city };
      if (type !== 'text') {
        body.media = { dataUrl: item.src, w: item.w, h: item.h, duration: item.kind === 'video' ? '00:12' : '' };
      }
      const d = await api('/api/posts', { method: 'POST', body });
      state.posts.unshift(d.post);
      state.stats.posts += 1;

      state.city = 'all'; state.type = 'all'; state.q = '';
      syncSearchInputs();
      $$('.chip').forEach(c => c.classList.toggle('is-active', c.dataset.type === 'all'));

      closeModals();
      go('home');
      renderHome();
      renderSidebar();
      toast('已发布，来自 ' + city + ' 的此刻');

      const card = $(`.card[data-id="${d.post.id}"]`);
      if (card) {
        card.classList.add('is-new');
        setTimeout(() => card.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
        setTimeout(() => card.classList.remove('is-new'), 2600);
      }
    } catch (err) {
      toast(err.message);
    } finally {
      state.busy = false;
      btn.disabled = false;
      btn.innerHTML = label;
    }
  }

  /* ---------------------------------------------------- 头像 */
  function openAvatarModal() {
    if (!requireLogin()) return;
    $('#avatarPreview').innerHTML = avatarHTML(state.me);
    openModal('#avatarModal');
  }

  async function setAvatarFromFile(file) {
    if (!file) return;
    try {
      const { src } = await readImage(file, 320, .86);
      const user = await patchMe({ avatar: src });
      if (user) {
        $('#avatarPreview').innerHTML = avatarHTML(user);
        renderSidebar();
        renderMe();
        toast('头像已更新');
      }
    } catch { toast('头像读取失败'); }
  }

  /* ---------------------------------------------------- 弹窗 */
  let lastFocus = null;

  function openModal(sel) {
    const m = $(sel);
    if (!m) return;
    lastFocus = document.activeElement;
    m.hidden = false;
    document.body.classList.add('is-locked');
    const focusable = m.querySelector('input, button, textarea, select');
    setTimeout(() => focusable?.focus({ preventScroll: true }), 60);
  }

  function closeModals() {
    $$('.modal').forEach(m => { m.hidden = true; });
    document.body.classList.remove('is-locked');
    lastFocus?.focus?.({ preventScroll: true });
  }

  /* ---------------------------------------------------- 搜索 */
  function syncSearchInputs() {
    ['#homeSearch', '#forumSearch'].forEach(sel => {
      const input = $(sel);
      if (input && input.value !== state.q) input.value = state.q;
    });
    updateSearchClear();
  }

  function updateSearchClear() {
    $$('.search-clear').forEach(b => { b.hidden = !state.q; });
  }

  /* ---------------------------------------------------- 事件 */
  function bind() {
    window.addEventListener('hashchange', () => showView(currentRoute()));

    $$('[data-route]').forEach(a => a.addEventListener('click', e => {
      const view = a.dataset.route;
      if (a.dataset.tab) state.tab = a.dataset.tab;
      if (currentRoute() === view) { e.preventDefault(); showView(view); }
    }));

    $('#themeBtn').addEventListener('click', () => {
      applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    });

    ['#homeSearch', '#forumSearch'].forEach(sel => {
      const input = $(sel);
      if (!input) return;
      let t;
      input.addEventListener('input', () => {
        clearTimeout(t);
        t = setTimeout(() => {
          state.q = input.value;
          syncSearchInputs();
          if (state.view === 'forum') renderForum(); else renderHome();
        }, 140);
      });
    });

    document.addEventListener('click', e => {
      if (e.target.closest('[data-clear]')) {
        state.q = '';
        syncSearchInputs();
        if (state.view === 'forum') renderForum(); else renderHome();
        return;
      }
      if (e.target.closest('[data-close]')) { closeModals(); return; }

      const up = e.target.closest('[data-upload]');
      if (up) { e.preventDefault(); openUpload(); return; }

      if (e.target.closest('[data-login-go]')) {
        closeModals();
        state.authTab = 'login';
        go('me');
        return;
      }

      const tagEl = e.target.closest('[data-tag]');
      if (tagEl) {
        state.q = tagEl.dataset.tag;
        syncSearchInputs();
        closeModals();
        go('home');
        renderHome();
        toast(`正在浏览 #${tagEl.dataset.tag}`);
        return;
      }

      const themeSet = e.target.closest('[data-theme-set]');
      if (themeSet) { applyTheme(themeSet.dataset.themeSet); return; }

      const accentBtn = e.target.closest('[data-accent]');
      if (accentBtn) {
        applyAccent(accentBtn.dataset.accent);
        toast('已应用新的页面色调');
        return;
      }

      if (e.target.closest('[data-change-avatar]')) { openAvatarModal(); return; }
      if (e.target.closest('[data-pick-avatar]')) { $('#avatarInput').click(); return; }

      if (e.target.closest('[data-random-avatar]')) { $('#avatarInput').click(); return; }

      const logoutBtn = e.target.closest('[data-logout]');
      if (logoutBtn) { logout(); return; }

      const saveName = e.target.closest('[data-save-name]');
      if (saveName) {
        const v = ($('#nameInput')?.value || '').trim();
        if (!v) { toast('昵称不能为空'); return; }
        patchMe({ nickname: v }).then(u => {
          if (u) { renderSidebar(); renderMe(); toast('昵称已更新'); }
        });
        return;
      }

      const markRead = e.target.closest('[data-mark-read]');
      if (markRead) {
        api('/api/messages/read', { method: 'POST' })
          .then(() => {
            state.messages.forEach(m => { m.read = true; });
            state.stats.unread = 0;
            renderSidebar(); renderMe();
            toast('消息已全部标为已读');
          })
          .catch(err => toast(err.message));
        return;
      }

      const mtab = e.target.closest('[data-me-tab]');
      if (mtab) {
        state.tab = mtab.dataset.meTab;
        try { history.replaceState(null, '', '#/me/' + state.tab); } catch { /* ignore */ }
        renderMe();
        return;
      }

      const mfilter = e.target.closest('[data-msg-filter]');
      if (mfilter) { state.msgFilter = mfilter.dataset.msgFilter; renderMe(); return; }

      const authTab = e.target.closest('[data-auth-tab]');
      if (authTab) {
        state.authTab = authTab.dataset.authTab;
        renderMe();
        if (state.authTab === 'register') $('#authNick')?.focus();
        else $('#authAccount')?.focus();
        return;
      }

      const cityPill = e.target.closest('[data-city]');
      if (cityPill) { state.city = cityPill.dataset.city; renderHome(); return; }

      const actBtn = e.target.closest('[data-act]');
      if (actBtn) {
        const id = actBtn.closest('[data-id]')?.dataset.id;
        const p = state.posts.find(x => x.id === id);
        if (!p) return;
        const act = actBtn.dataset.act;
        if (act === 'like') toggleLike(p, actBtn);
        else if (act === 'save') toggleSave(p, actBtn);
        else if (act === 'comment') openDetail(p.id);
        else if (act === 'share') copyLink();
        return;
      }

      const postEl = e.target.closest('[data-id]');
      if (postEl && state.posts.some(p => p.id === postEl.dataset.id)) {
        openDetail(postEl.dataset.id);
      }
    });

    $$('.chip').forEach(c => c.addEventListener('click', () => {
      state.type = c.dataset.type;
      $$('.chip').forEach(x => x.classList.toggle('is-active', x === c));
      renderHome();
    }));

    $('#sortBtn').addEventListener('click', () => {
      state.sort = state.sort === 'new' ? 'hot' : 'new';
      $('#sortLabel').textContent = state.sort === 'new' ? '最新' : '最热';
      renderHome();
    });

    $('#detailModal').addEventListener('click', e => {
      const followBtn = e.target.closest('[data-follow]');
      if (followBtn) followBtn.textContent = followBtn.textContent === '关注' ? '已关注' : '关注';
    });

    $('#detailModal').addEventListener('submit', e => {
      const form = e.target.closest('[data-comment-form]');
      if (!form) return;
      e.preventDefault();
      submitComment(form);
    });

    $('#meRoot').addEventListener('submit', async e => {
      const form = e.target.closest('#authForm');
      if (!form) return;
      e.preventDefault();
      const errEl = $('#authError');
      const btn = $('#authSubmit');
      const account = $('#authAccount').value.trim();
      const password = $('#authPassword').value;
      const nickname = $('#authNick')?.value.trim() || '';
      const city = $('#authCity')?.value || '北京';
      const showErr = msg => { if (errEl) { errEl.textContent = msg; errEl.hidden = false; } toast(msg); };
      if (!account || !password) return showErr('请填写账号和密码');
      if (state.authTab === 'register' && password.length < 6) return showErr('密码至少 6 位');

      btn.disabled = true;
      const label = btn.textContent;
      btn.textContent = state.authTab === 'register' ? '创建中…' : '登录中…';
      try {
        if (state.authTab === 'register') await register(nickname, account, password, city);
        else await login(account, password);
        state.authTab = 'login';
      } catch (err) {
        showErr(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = label;
      }
    });

    $('#meRoot').addEventListener('change', e => {
      if (e.target.id === 'cityInput') {
        patchMe({ city: e.target.value }).then(u => {
          if (u) { renderSidebar(); renderMe(); toast('城市已更新'); }
        });
      }
      if (e.target.id === 'customColor') applyAccent(e.target.value);
    });

    const modal = $('#uploadModal');
    modal.addEventListener('click', e => {
      const tab = e.target.closest('.tab');
      if (tab) selectTab(tab.dataset.tab);
      const rm = e.target.closest('[data-remove]');
      if (rm) {
        state.upload.items.splice(Number(rm.dataset.remove), 1);
        renderPreviews();
      }
    });

    const dz = $('#dropzone');
    const fileInput = $('#fileInput');
    dz.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('is-drag'); }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('is-drag'); }));
    dz.addEventListener('drop', e => addFiles(e.dataTransfer.files));

    $('#captionInput').addEventListener('input', e => {
      $('#charCount').textContent = `${e.target.value.length} / 120`;
    });
    $('#publishBtn').addEventListener('click', publish);

    $('#avatarInput').addEventListener('change', e => {
      const f = e.target.files?.[0];
      e.target.value = '';
      setAvatarFromFile(f);
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeModals();
      if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) {
        e.preventDefault();
        const input = state.view === 'forum' ? $('#forumSearch') : (state.view === 'home' ? $('#homeSearch') : null);
        input?.focus();
      }
    });

    let rt;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => { if (state.view === 'home') renderHome(); }, 160);
    });
  }

  /* ---------------------------------------------------- 启动 */
  async function boot() {
    const params = new URLSearchParams(location.search);
    const param = params.get('theme');
    if (param === 'dark' || param === 'light') prefs.theme = param;
    if (params.get('auth') === 'register') state.authTab = 'register';
    applyTheme(prefs.theme, false);
    applyAccent(prefs.accent, false);

    await refreshAll();

    if (!state.online) showOfflineBanner();
    if (!location.hash) {
      try { history.replaceState(null, '', '#/home'); } catch { location.hash = '#/home'; }
    }
    showView(currentRoute());
    bind();
    updateSearchClear();
  }

  function showOfflineBanner() {
    if ($('.offline-banner')) return;
    const el = document.createElement('div');
    el.className = 'offline-banner';
    el.innerHTML = '未连接到服务 · 请在项目目录运行 <code>npm start</code>，然后访问 <code>http://localhost:4173</code>';
    document.body.appendChild(el);
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
