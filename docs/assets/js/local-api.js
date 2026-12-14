/* =========================================================
   同频 TONGPIN — 静态演示模式
   在浏览器本地模拟服务器接口（账号、内容、点赞、评论、消息）
   数据存在当前浏览器的 localStorage 里，不跨设备同步。
   ========================================================= */
(function () {
  'use strict';

  const KEY = 'tf_static_v1';
  const SID = 'tf_static_sid';
  const realFetch = window.fetch ? window.fetch.bind(window) : null;
  let db = null;

  const uid = prefix => prefix + Math.random().toString(16).slice(2, 10) + Date.now().toString(16).slice(-4);
  const now = () => Date.now();

  function seed() {
    const t = now();
    return {
      users: [{
        id: 'u_demo', account: 'demo', nickname: '同频演示', city: '杭州', avatar: '',
        accent: '#D2542B', theme: 'light', grad: ['#B45309', '#F0A15A'],
        pass: 'demo1234', createdAt: t - 10 * 864e5
      }],
      sessions: [],
      posts: [
        {
          id: 'p_demo1', userId: 'u_demo', type: 'photo', city: '杭州',
          text: '今天把窗外的雨拍了下来，城市像刚洗过。', tags: ['城市夜行'],
          media: { src: 'seed/uploads/3bb452a2ec7c6eea8419.jpg', w: 1400, h: 836 },
          duration: '', baseLikes: 12, baseComments: 3, baseViews: 286, views: 0,
          createdAt: t - 2 * 3600e3
        },
        {
          id: 'p_demo2', userId: 'u_demo', type: 'text', city: '上海',
          text: '把日子过成一张慢慢显影的底片：不着急，光会来的。', tags: ['慢生活', '城市夜行'],
          media: null, duration: '', baseLikes: 26, baseComments: 5, baseViews: 412, views: 0,
          createdAt: t - 26 * 3600e3
        }
      ],
      likes: [], saves: [],
      comments: [{
        id: 'c_demo1', postId: 'p_demo1', userId: 'u_demo',
        text: '雨后的城市确实很安静。', createdAt: t - 3600e3
      }],
      messages: [{
        id: 'm_demo1', userId: 'u_demo', kind: 'push',
        text: '欢迎来到同频，发布你的第一条分享吧。',
        actorId: null, postId: null, read: false, createdAt: t - 1800e3
      }],
      createdAt: t
    };
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch (e) { return false; }
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { db = JSON.parse(raw); return; }
    } catch (e) { /* ignore */ }
    db = seed();
    save();
  }

  const token = () => { try { return localStorage.getItem(SID) || null; } catch (e) { return null; } };

  function currentUser() {
    const t = token();
    if (!t) return null;
    const s = db.sessions.find(x => x.token === t);
    if (!s) return null;
    return db.users.find(u => u.id === s.userId) || null;
  }

  const countLikes = p => (p.baseLikes || 0) + db.likes.filter(l => l.postId === p.id).length;
  const countComments = p => (p.baseComments || 0) + db.comments.filter(c => c.postId === p.id).length;
  const countViews = p => (p.baseViews || 0) + (p.views || 0);

  function author(id) {
    const u = db.users.find(x => x.id === id);
    return u
      ? { id: u.id, nickname: u.nickname, avatar: u.avatar || '', grad: u.grad || null }
      : { id: 'deleted', nickname: '已注销', avatar: '', grad: null };
  }

  function pubUser(u) {
    if (!u) return null;
    return {
      id: u.id, account: u.account, nickname: u.nickname, city: u.city,
      avatar: u.avatar || '', accent: u.accent || '#D2542B', theme: u.theme || 'light',
      grad: u.grad || null, createdAt: u.createdAt
    };
  }

  function serPost(p, me) {
    return {
      id: p.id, type: p.type, text: p.text || '', tags: p.tags || [], city: p.city || '',
      media: p.media || null, duration: p.duration || '',
      views: countViews(p), createdAt: p.createdAt,
      likes: countLikes(p), comments: countComments(p),
      liked: me ? db.likes.some(l => l.postId === p.id && l.userId === me.id) : false,
      saved: me ? db.saves.some(s => s.postId === p.id && s.userId === me.id) : false,
      mine: me ? p.userId === me.id : false,
      author: author(p.userId)
    };
  }

  function statsFor(u) {
    if (!u) return { posts: 0, likes: 0, views: 0, comments: 0, saved: 0, unread: 0 };
    const mine = db.posts.filter(p => p.userId === u.id);
    return {
      posts: mine.length,
      likes: mine.reduce((s, p) => s + countLikes(p), 0),
      views: mine.reduce((s, p) => s + countViews(p), 0),
      comments: mine.reduce((s, p) => s + countComments(p), 0),
      saved: db.saves.filter(x => x.userId === u.id).length,
      unread: db.messages.filter(m => m.userId === u.id && !m.read).length
    };
  }

  function siteStats() {
    const authors = new Set(db.posts.map(p => p.userId));
    const cities = new Set(db.posts.map(p => p.city).filter(Boolean));
    const start = new Date(); start.setHours(0, 0, 0, 0);
    return {
      posts: db.posts.length,
      people: authors.size,
      users: db.users.length,
      cities: cities.size,
      today: db.posts.filter(p => p.createdAt >= start.getTime()).length
    };
  }

  function messagesFor(u) {
    if (!u) return [];
    return db.messages
      .filter(m => m.userId === u.id)
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(m => ({
        id: m.id, kind: m.kind, text: m.text, read: !!m.read,
        postId: m.postId || null, createdAt: m.createdAt,
        actor: m.actorId ? author(m.actorId) : null
      }));
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function postTitle(p) {
    const s = String(p.text || '').split(/[。！？!?\n]/)[0].trim();
    return s.length > 18 ? s.slice(0, 18) + '…' : (s || '你的分享');
  }

  function notify(ownerId, actorId, kind, text, postId) {
    if (!ownerId || ownerId === actorId) return;
    db.messages.push({
      id: uid('m_'), userId: ownerId, kind, text,
      actorId: actorId || null, postId: postId || null, read: false, createdAt: now()
    });
  }

  async function hashPass(password, salt) {
    const src = salt + ':' + password;
    try {
      if (window.crypto && crypto.subtle && window.TextEncoder) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(src));
        return Array.from(new Uint8Array(buf)).map(b => ('0' + b.toString(16)).slice(-2)).join('');
      }
    } catch (e) { /* fall through */ }
    let h = 0;
    for (let i = 0; i < src.length; i++) h = (h * 31 + src.charCodeAt(i)) >>> 0;
    return 'x' + h.toString(16);
  }

  function json(data, status) {
    return new Response(JSON.stringify(data), {
      status: status || 200,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    });
  }

  const err = (message, status) => json({ error: message }, status || 400);

  async function handle(path, init) {
    const method = ((init && init.method) || 'GET').toUpperCase();
    let body = {};
    if (init && init.body) {
      try { body = JSON.parse(init.body); } catch (e) { body = {}; }
    }
    const me = currentUser();

    if (path === '/api/bootstrap') {
      const posts = db.posts.slice().sort((a, b) => b.createdAt - a.createdAt).map(p => serPost(p, me));
      return json({ me: pubUser(me), posts, messages: messagesFor(me), stats: statsFor(me), site: siteStats() });
    }

    if (path === '/api/auth/login' && method === 'POST') {
      const account = String(body.account || '').trim().toLowerCase();
      const password = String(body.password || '');
      const user = db.users.find(u => u.account.toLowerCase() === account);
      if (!user) return err('账号或密码不正确', 401);
      if (user.pass) {
        if (user.pass !== password) return err('账号或密码不正确', 401);
      } else {
        const h = await hashPass(password, user.salt || '');
        if (h !== user.hash) return err('账号或密码不正确', 401);
      }
      const t = uid('s_');
      db.sessions.push({ token: t, userId: user.id, createdAt: now() });
      try { localStorage.setItem(SID, t); } catch (e) { /* ignore */ }
      save();
      return json({ user: pubUser(user) });
    }

    if (path === '/api/auth/register' && method === 'POST') {
      const account = String(body.account || '').trim();
      const password = String(body.password || '');
      if (!/^[A-Za-z0-9_.@-]{3,32}$/.test(account)) return err('账号需为 3–32 位字母、数字或 _ . @ -');
      if (password.length < 6) return err('密码至少 6 位');
      if (db.users.some(u => u.account.toLowerCase() === account.toLowerCase())) return err('该账号已被注册', 409);
      const salt = uid('salt_');
      const user = {
        id: uid('u_'), account, nickname: String(body.nickname || account).trim().slice(0, 20) || account,
        city: String(body.city || '北京').slice(0, 20), avatar: '',
        accent: '#D2542B', theme: 'light', grad: ['#B45309', '#F0A15A'],
        salt, hash: await hashPass(password, salt), createdAt: now()
      };
      db.users.push(user);
      const t = uid('s_');
      db.sessions.push({ token: t, userId: user.id, createdAt: now() });
      try { localStorage.setItem(SID, t); } catch (e) { /* ignore */ }
      save();
      return json({ user: pubUser(user) });
    }

    if (path === '/api/auth/logout' && method === 'POST') {
      const t = token();
      if (t) {
        db.sessions = db.sessions.filter(s => s.token !== t);
        try { localStorage.removeItem(SID); } catch (e) { /* ignore */ }
        save();
      }
      return json({ ok: true });
    }

    if (path === '/api/me' && method === 'PATCH') {
      if (!me) return err('请先登录', 401);
      if (body.nickname !== undefined) {
        const n = String(body.nickname).trim().slice(0, 20);
        if (!n) return err('昵称不能为空');
        me.nickname = n;
      }
      if (body.city !== undefined) me.city = String(body.city).slice(0, 20) || me.city;
      if (body.accent !== undefined) {
        if (!/^#[0-9a-f]{6}$/i.test(body.accent)) return err('颜色格式不正确');
        me.accent = body.accent;
      }
      if (body.theme !== undefined) me.theme = body.theme === 'dark' ? 'dark' : 'light';
      if (body.avatar !== undefined) {
        const av = String(body.avatar || '');
        if (av && !/^data:image\/(png|jpe?g|webp);base64,/.test(av)) return err('头像格式不正确');
        if (av.length > 600000) return err('头像过大', 413);
        me.avatar = av;
      }
      save();
      return json({ user: pubUser(me) });
    }

    if (path === '/api/posts' && method === 'POST') {
      if (!me) return err('请先登录', 401);
      const type = ['photo', 'video', 'text'].includes(body.type) ? body.type : 'text';
      const text = String(body.text || '').trim().slice(0, 500);
      const tags = (Array.isArray(body.tags) ? body.tags : []).map(t => String(t).slice(0, 20)).filter(Boolean).slice(0, 3);
      const city = String(body.city || '').slice(0, 20) || me.city;
      let media = null;
      let duration = '';
      if (type !== 'text') {
        if (!body.media || !body.media.dataUrl) return err('请先选择文件');
        media = { src: body.media.dataUrl, w: Number(body.media.w) || 4, h: Number(body.media.h) || 5 };
        duration = String(body.media.duration || '').slice(0, 8);
      }
      if (type === 'text' && !text) return err('写点什么再发布吧');
      const post = {
        id: uid('p_'), userId: me.id, type, city, text, tags, media, duration,
        baseLikes: 0, baseComments: 0, baseViews: 0, views: 0, createdAt: now()
      };
      db.posts.unshift(post);
      if (!save()) { db.posts.shift(); return err('本地空间不足，换一张小一点的图片试试', 413); }
      return json({ post: serPost(post, me) });
    }

    const m = path.match(/^\/api\/posts\/([\w-]+)\/(like|save|view|comments)$/);
    if (m) {
      const post = db.posts.find(p => p.id === m[1]);
      if (!post) return err('内容不存在', 404);
      const action = m[2];

      if (action === 'view' && method === 'POST') {
        post.views = (post.views || 0) + 1;
        save();
        return json({ views: countViews(post) });
      }

      if (action === 'comments' && method === 'GET') {
        const comments = db.comments
          .filter(c => c.postId === post.id)
          .sort((a, b) => a.createdAt - b.createdAt)
          .map(c => ({ id: c.id, text: c.text, createdAt: c.createdAt, author: author(c.userId) }));
        return json({ post: serPost(post, me), comments });
      }

      if (action === 'comments' && method === 'POST') {
        if (!me) return err('请先登录后评论', 401);
        const text = String(body.text || '').trim().slice(0, 200);
        if (!text) return err('评论不能为空');
        const comment = { id: uid('c_'), postId: post.id, userId: me.id, text, createdAt: now() };
        db.comments.push(comment);
        if (post.userId !== me.id) {
          notify(post.userId, me.id, 'comment',
            `评论了你：<span class="quote-inline">“${escapeHtml(text)}”</span>`, post.id);
        }
        save();
        return json({
          comment: { id: comment.id, text: comment.text, createdAt: comment.createdAt, author: author(me.id) },
          comments: countComments(post)
        });
      }

      if ((action === 'like' || action === 'save') && method === 'POST') {
        if (!me) return err('请先登录', 401);
        const on = body.on !== false;
        const list = action === 'like' ? db.likes : db.saves;
        const idx = list.findIndex(x => x.postId === post.id && x.userId === me.id);
        if (on && idx === -1) {
          list.push({ postId: post.id, userId: me.id, createdAt: now() });
          if (action === 'like') {
            notify(post.userId, me.id, 'like', `赞了你的《${escapeHtml(postTitle(post))}》`, post.id);
          }
        } else if (!on && idx >= 0) {
          list.splice(idx, 1);
        }
        save();
        return json(action === 'like'
          ? { liked: on, likes: countLikes(post) }
          : { saved: on });
      }
    }

    if (path === '/api/messages' && method === 'GET') {
      if (!me) return err('请先登录', 401);
      return json({ messages: messagesFor(me), stats: statsFor(me) });
    }

    if (path === '/api/messages/read' && method === 'POST') {
      if (!me) return err('请先登录', 401);
      db.messages.forEach(x => { if (x.userId === me.id) x.read = true; });
      save();
      return json({ ok: true });
    }

    return err('接口不存在', 404);
  }

  load();

  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.indexOf('/api/') === 0) {
      try {
        return await handle(url.split('?')[0], init);
      } catch (e) {
        return json({ error: '本地存储异常：' + e.message }, 500);
      }
    }
    if (realFetch) return realFetch(input, init);
    return json({ error: '离线' }, 503);
  };
})();
