'use strict';
/**
 * 同频 TONGPIN — 零依赖 Node 服务
 * 静态资源 + JSON API（账号、内容、点赞、收藏、评论、消息）
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const store = require('./lib/store');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 4173);
// 云平台会注入 PORT：此时默认监听所有网卡，否则只监听本机
const HOST = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
const MAX_BODY = 26 * 1024 * 1024;      // 26MB（视频 base64 上限）
const MAX_IMAGE = 6 * 1024 * 1024;
const MAX_VIDEO = 18 * 1024 * 1024;
const SESSION_DAYS = 30;

store.load();
const db = () => store.get();

/* ------------------------------------------------------------ 小工具 */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.woff2': 'font/woff2'
};

function sendJSON(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function sendText(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const out = {};
  raw.split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('内容过大'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('请求格式错误'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

const ok = v => typeof v === 'string' && v.trim().length > 0;
const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const HEX = /^#[0-9a-f]{6}$/i;
const ACCOUNT = /^[A-Za-z0-9_.@-]{3,32}$/;
const GRAD_POOL = [
  ['#B45309', '#F0A15A'], ['#2F4858', '#5B8C9E'], ['#7C2D12', '#C2410C'],
  ['#14532D', '#4D7C0F'], ['#4C1D95', '#7C3AED'], ['#831843', '#BE185D']
];

function isSecure(req) {
  return req.headers['x-forwarded-proto'] === 'https' || req.socket.encrypted;
}

/* ------------------------------------------------------------ 会话 */
function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db().sessions.push({ token, userId, createdAt: Date.now() });
  store.save();
  return token;
}

function sessionCookie(req, token, maxAge) {
  const bits = [
    `sid=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`
  ];
  if (isSecure(req)) bits.push('Secure');
  return bits.join('; ');
}

function currentUser(req) {
  const token = parseCookies(req).sid;
  if (!token) return null;
  const d = db();
  const session = d.sessions.find(s => s.token === token);
  if (!session) return null;
  if (Date.now() - session.createdAt > SESSION_DAYS * 864e5) {
    d.sessions = d.sessions.filter(s => s.token !== token);
    store.save();
    return null;
  }
  return d.users.find(u => u.id === session.userId) || null;
}

function destroySession(req) {
  const token = parseCookies(req).sid;
  if (!token) return;
  db().sessions = db().sessions.filter(s => s.token !== token);
  store.save();
}

/* ------------------------------------------------------------ 序列化 */
function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, account: u.account, nickname: u.nickname, city: u.city,
    avatar: u.avatar || '', accent: u.accent || '#D2542B', theme: u.theme || 'light',
    grad: u.grad || null,
    createdAt: u.createdAt
  };
}

const countLikes = p => (p.baseLikes || 0) + db().likes.filter(l => l.postId === p.id).length;
const countComments = p => (p.baseComments || 0) + db().comments.filter(c => c.postId === p.id).length;
const countViews = p => (p.baseViews || 0) + (p.views || 0);

function author(userId) {
  const u = db().users.find(x => x.id === userId);
  return u
    ? { id: u.id, nickname: u.nickname, avatar: u.avatar || '', grad: u.grad || null }
    : { id: 'deleted', nickname: '已注销', avatar: '', grad: null };
}

function serializePost(p, me) {
  return {
    id: p.id,
    type: p.type,
    text: p.text || '',
    tags: p.tags || [],
    city: p.city || '',
    media: p.media || null,
    duration: p.duration || '',
    views: countViews(p),
    createdAt: p.createdAt,
    likes: countLikes(p),
    comments: countComments(p),
    liked: me ? db().likes.some(l => l.postId === p.id && l.userId === me.id) : false,
    saved: me ? db().saves.some(s => s.postId === p.id && s.userId === me.id) : false,
    mine: me ? p.userId === me.id : false,
    author: author(p.userId)
  };
}

function statsFor(user) {
  const d = db();
  if (!user) return { posts: 0, likes: 0, views: 0, comments: 0, saved: 0, unread: 0 };
  const mine = d.posts.filter(p => p.userId === user.id);
  return {
    posts: mine.length,
    likes: mine.reduce((s, p) => s + countLikes(p), 0),
    views: mine.reduce((s, p) => s + countViews(p), 0),
    comments: mine.reduce((s, p) => s + countComments(p), 0),
    saved: d.saves.filter(s => s.userId === user.id).length,
    unread: d.messages.filter(m => m.userId === user.id && !m.read).length
  };
}

function siteStats() {
  const d = db();
  const authors = new Set(d.posts.map(p => p.userId));
  const cities = new Set(d.posts.map(p => p.city).filter(Boolean));
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return {
    posts: d.posts.length,
    people: authors.size,
    users: d.users.length,
    cities: cities.size,
    today: d.posts.filter(p => p.createdAt >= start.getTime()).length
  };
}

function messagesFor(user) {
  if (!user) return [];
  return db().messages
    .filter(m => m.userId === user.id)
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(m => ({
      id: m.id,
      kind: m.kind,
      text: m.text,
      read: !!m.read,
      postId: m.postId || null,
      createdAt: m.createdAt,
      actor: m.actorId ? author(m.actorId) : null
    }));
}

function notify(ownerId, actorId, kind, text, postId) {
  if (!ownerId || ownerId === actorId) return;
  db().messages.push({
    id: store.nextId('m_'),
    userId: ownerId,
    kind,
    text,
    actorId: actorId || null,
    postId: postId || null,
    read: false,
    createdAt: Date.now()
  });
}

function postTitle(p) {
  const s = String(p.text || '').split(/[。！？!?\n]/)[0].trim();
  return s.length > 18 ? s.slice(0, 18) + '…' : (s || '你的分享');
}

/* ------------------------------------------------------------ 上传 */
function saveDataUrl(dataUrl, limit) {
  const m = /^data:(image|video)\/([a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(String(dataUrl || ''));
  if (!m) throw Object.assign(new Error('文件格式不正确'), { status: 400 });
  const buf = Buffer.from(m[3], 'base64');
  if (buf.length > limit) throw Object.assign(new Error('文件过大'), { status: 413 });
  let ext = m[2].toLowerCase();
  if (ext === 'jpeg') ext = 'jpg';
  if (!/^(jpg|png|webp|gif|mp4|webm|mov)$/.test(ext)) throw Object.assign(new Error('不支持的文件类型'), { status: 400 });
  const name = crypto.randomBytes(10).toString('hex') + '.' + ext;
  fs.writeFileSync(path.join(store.UPLOAD_DIR, name), buf);
  return { src: '/uploads/' + name, kind: m[1].toLowerCase(), bytes: buf.length };
}

/* ------------------------------------------------------------ 限流 */
const attempts = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const rec = attempts.get(ip) || { n: 0, reset: now + 10 * 60000 };
  if (now > rec.reset) { rec.n = 0; rec.reset = now + 10 * 60000; }
  rec.n += 1;
  attempts.set(ip, rec);
  return rec.n > 24;
}

/* ------------------------------------------------------------ API */
async function handleApi(req, res, url) {
  const p = url.pathname;
  const me = currentUser(req);

  /* --- 注册 --- */
  if (p === '/api/auth/register' && req.method === 'POST') {
    if (rateLimited(req.socket.remoteAddress)) return sendJSON(res, 429, { error: '操作太频繁，请稍后再试' });
    const body = await readBody(req);
    const account = clip(body.account, 32);
    const password = String(body.password || '');
    const nickname = clip(body.nickname, 20) || account;
    const city = clip(body.city, 20) || '北京';
    if (!ACCOUNT.test(account)) return sendJSON(res, 400, { error: '账号需为 3–32 位字母、数字或 _ . @ -' });
    if (password.length < 6 || password.length > 72) return sendJSON(res, 400, { error: '密码至少 6 位' });
    if (db().users.some(u => u.account.toLowerCase() === account.toLowerCase())) {
      return sendJSON(res, 409, { error: '该账号已被注册' });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const user = {
      id: store.nextId('u_'),
      account,
      nickname: nickname.slice(0, 20),
      city,
      avatar: '',
      accent: '#D2542B',
      theme: 'light',
      grad: GRAD_POOL[Math.floor(Math.random() * GRAD_POOL.length)],
      salt,
      hash: store.hashPassword(password, salt),
      createdAt: Date.now()
    };
    db().users.push(user);
    store.save();
    const token = createSession(user.id);
    res.setHeader('Set-Cookie', sessionCookie(req, token, SESSION_DAYS * 86400));
    return sendJSON(res, 200, { user: publicUser(user) });
  }

  /* --- 登录 --- */
  if (p === '/api/auth/login' && req.method === 'POST') {
    if (rateLimited(req.socket.remoteAddress)) return sendJSON(res, 429, { error: '尝试次数过多，请稍后再试' });
    const body = await readBody(req);
    const account = clip(body.account, 32).toLowerCase();
    const password = String(body.password || '');
    const user = db().users.find(u => u.account.toLowerCase() === account);
    if (!user) return sendJSON(res, 401, { error: '账号或密码不正确' });
    const hash = store.hashPassword(password, user.salt);
    const a = Buffer.from(hash, 'hex');
    const b = Buffer.from(user.hash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return sendJSON(res, 401, { error: '账号或密码不正确' });
    }
    const token = createSession(user.id);
    res.setHeader('Set-Cookie', sessionCookie(req, token, SESSION_DAYS * 86400));
    return sendJSON(res, 200, { user: publicUser(user) });
  }

  /* --- 登出 --- */
  if (p === '/api/auth/logout' && req.method === 'POST') {
    destroySession(req);
    res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
    return sendJSON(res, 200, { ok: true });
  }

  /* --- 启动数据 --- */
  if (p === '/api/bootstrap' && req.method === 'GET') {
    const posts = db().posts
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(x => serializePost(x, me));
    return sendJSON(res, 200, {
      me: publicUser(me),
      posts,
      messages: messagesFor(me),
      stats: statsFor(me),
      site: siteStats()
    });
  }

  /* --- 我的资料 --- */
  if (p === '/api/me' && req.method === 'PATCH') {
    if (!me) return sendJSON(res, 401, { error: '请先登录' });
    const body = await readBody(req);
    if (body.nickname !== undefined) {
      const n = clip(body.nickname, 20);
      if (n.length < 1) return sendJSON(res, 400, { error: '昵称不能为空' });
      me.nickname = n;
    }
    if (body.city !== undefined) me.city = clip(body.city, 20) || me.city;
    if (body.accent !== undefined) {
      if (!HEX.test(body.accent)) return sendJSON(res, 400, { error: '颜色格式不正确' });
      me.accent = body.accent;
    }
    if (body.theme !== undefined) me.theme = body.theme === 'dark' ? 'dark' : 'light';
    if (body.avatar !== undefined) {
      const av = String(body.avatar || '');
      if (av && !/^data:image\/(png|jpe?g|webp);base64,/.test(av)) return sendJSON(res, 400, { error: '头像格式不正确' });
      if (av.length > 600000) return sendJSON(res, 413, { error: '头像过大' });
      me.avatar = av;
    }
    store.save();
    return sendJSON(res, 200, { user: publicUser(me) });
  }

  /* --- 发帖 --- */
  if (p === '/api/posts' && req.method === 'POST') {
    if (!me) return sendJSON(res, 401, { error: '请先登录' });
    const body = await readBody(req);
    const type = ['photo', 'video', 'text'].includes(body.type) ? body.type : 'text';
    const text = clip(body.text, 500);
    const tags = (Array.isArray(body.tags) ? body.tags : [])
      .map(t => clip(t, 20)).filter(Boolean).slice(0, 3);
    const city = clip(body.city, 20) || me.city;
    let media = null;
    let duration = '';

    if (type !== 'text') {
      if (!body.media || !body.media.dataUrl) return sendJSON(res, 400, { error: '请先选择文件' });
      const saved = saveDataUrl(body.media.dataUrl, type === 'video' ? MAX_VIDEO : MAX_IMAGE);
      if (type === 'video' && saved.kind !== 'video') return sendJSON(res, 400, { error: '请上传视频文件' });
      if (type === 'photo' && saved.kind !== 'image') return sendJSON(res, 400, { error: '请上传图片文件' });
      media = { src: saved.src, w: Number(body.media.w) || 4, h: Number(body.media.h) || 5 };
      duration = clip(body.media.duration || '', 8);
    }
    if (type === 'text' && !text) return sendJSON(res, 400, { error: '写点什么再发布吧' });
    if (type !== 'text' && !text) { /* 允许只有图片 */ }

    const post = {
      id: store.nextId('p_'),
      userId: me.id,
      type, city, text, tags, media, duration,
      baseLikes: 0, baseComments: 0, baseViews: 0, views: 0,
      createdAt: Date.now()
    };
    db().posts.unshift(post);
    store.save();
    return sendJSON(res, 200, { post: serializePost(post, me) });
  }

  /* --- 点赞 / 收藏 / 浏览 / 评论列表 --- */
  const actionMatch = p.match(/^\/api\/posts\/([\w-]+)\/(like|save|view|comments)$/);
  if (actionMatch) {
    const post = db().posts.find(x => x.id === actionMatch[1]);
    if (!post) return sendJSON(res, 404, { error: '内容不存在' });
    const action = actionMatch[2];

    if (action === 'view' && req.method === 'POST') {
      post.views = (post.views || 0) + 1;
      store.save();
      return sendJSON(res, 200, { views: countViews(post) });
    }

    if (action === 'comments' && req.method === 'GET') {
      const comments = db().comments
        .filter(c => c.postId === post.id)
        .sort((a, b) => a.createdAt - b.createdAt)
        .map(c => ({ id: c.id, text: c.text, createdAt: c.createdAt, author: author(c.userId) }));
      return sendJSON(res, 200, { post: serializePost(post, me), comments });
    }

    if (action === 'comments' && req.method === 'POST') {
      if (!me) return sendJSON(res, 401, { error: '请先登录后评论' });
      const body = await readBody(req);
      const text = clip(body.text, 200);
      if (!text) return sendJSON(res, 400, { error: '评论不能为空' });
      const comment = { id: store.nextId('c_'), postId: post.id, userId: me.id, text, createdAt: Date.now() };
      db().comments.push(comment);
      if (post.userId !== me.id) {
        notify(post.userId, me.id, 'comment',
          `评论了你：<span class="quote-inline">“${escapeHtml(text)}”</span>`, post.id);
      }
      store.save();
      return sendJSON(res, 200, {
        comment: { id: comment.id, text: comment.text, createdAt: comment.createdAt, author: author(me.id) },
        comments: countComments(post)
      });
    }

    if ((action === 'like' || action === 'save') && req.method === 'POST') {
      if (!me) return sendJSON(res, 401, { error: '请先登录' });
      const body = await readBody(req);
      const on = body.on !== false;
      const list = action === 'like' ? db().likes : db().saves;
      const idx = list.findIndex(x => x.postId === post.id && x.userId === me.id);
      if (on && idx === -1) {
        list.push({ postId: post.id, userId: me.id, createdAt: Date.now() });
        if (action === 'like') {
          notify(post.userId, me.id, 'like', `赞了你的《${escapeHtml(postTitle(post))}》`, post.id);
        }
      } else if (!on && idx >= 0) {
        list.splice(idx, 1);
      }
      store.save();
      return sendJSON(res, 200, action === 'like'
        ? { liked: on, likes: countLikes(post) }
        : { saved: on });
    }
  }

  /* --- 单条详情 --- */
  const detailMatch = p.match(/^\/api\/posts\/([\w-]+)$/);
  if (detailMatch && req.method === 'GET') {
    const post = db().posts.find(x => x.id === detailMatch[1]);
    if (!post) return sendJSON(res, 404, { error: '内容不存在' });
    return sendJSON(res, 200, { post: serializePost(post, me) });
  }

  /* --- 消息 --- */
  if (p === '/api/messages' && req.method === 'GET') {
    if (!me) return sendJSON(res, 401, { error: '请先登录' });
    return sendJSON(res, 200, { messages: messagesFor(me), stats: statsFor(me) });
  }
  if (p === '/api/messages/read' && req.method === 'POST') {
    if (!me) return sendJSON(res, 401, { error: '请先登录' });
    db().messages.forEach(m => { if (m.userId === me.id) m.read = true; });
    store.save();
    return sendJSON(res, 200, { ok: true });
  }

  return sendJSON(res, 404, { error: '接口不存在' });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ------------------------------------------------------------ 静态资源 */
function serveStatic(req, res, url) {
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { return sendText(res, 400, 'Bad request'); }
  if (pathname === '/') pathname = '/index.html';

  const isUpload = pathname.startsWith('/uploads/');
  const allowed = pathname === '/index.html' || pathname === '/favicon.ico' ||
    pathname.startsWith('/assets/') || isUpload;
  if (!allowed) return sendText(res, 404, 'Not found');
  if (pathname.includes('\0')) return sendText(res, 400, 'Bad request');

  const base = isUpload ? path.resolve(store.UPLOAD_DIR) : path.resolve(ROOT);
  const rel = isUpload ? pathname.slice('/uploads/'.length) : pathname.slice(1);
  const file = path.resolve(base, rel);
  if (!file.startsWith(base + path.sep)) return sendText(res, 403, 'Forbidden');

  let stat;
  try { stat = fs.statSync(file); } catch { return sendText(res, 404, 'Not found'); }
  if (!stat.isFile()) return sendText(res, 404, 'Not found');

  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  // 页面与脚本每次都校验，避免部署后拿到旧版本；上传文件使用随机文件名，可长期缓存
  const cache = isUpload ? 'public, max-age=604800, immutable'
    : ext === '.html' ? 'no-store'
    : 'no-cache';

  const range = req.headers.range;
  if (range && isUpload) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (m) {
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
      if (start <= end) {
        res.writeHead(206, {
          'Content-Type': type,
          'Content-Length': end - start + 1,
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Cache-Control': cache
        });
        fs.createReadStream(file, { start, end }).pipe(res);
        return;
      }
    }
  }

  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': stat.size,
    'Cache-Control': cache,
    'Last-Modified': stat.mtime.toUTCString()
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

/* ------------------------------------------------------------ 启动 */
const server = http.createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');

  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const done = err => {
    if (err && err.status) return sendJSON(res, err.status, { error: err.message });
    console.error('[server]', err);
    if (!res.headersSent) sendJSON(res, 500, { error: '服务器错误' });
  };

  try {
    if (url.pathname.startsWith('/api/')) {
      handleApi(req, res, url).catch(done);
    } else {
      serveStatic(req, res, url);
    }
  } catch (err) {
    done(err);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n  同频 TONGPIN 已启动`);
  console.log(`  访问地址：http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}\n`);
});

function shutdown() {
  store.writeNow();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
