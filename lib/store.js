'use strict';
/**
 * JSON 数据库：单文件、原子写入。
 * 首次启动创建空库，所有内容都来自真实用户。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const SEED_DIR = path.join(__dirname, '..', 'seed');
const SEED_FILE = path.join(SEED_DIR, 'db.json');
const SEED_UPLOAD_DIR = path.join(SEED_DIR, 'uploads');

let db = null;
let timer = null;

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

const nextId = prefix => prefix + crypto.randomBytes(6).toString('hex');

function emptyDB() {
  return {
    users: [],
    sessions: [],
    posts: [],
    likes: [],
    saves: [],
    comments: [],
    messages: [],
    createdAt: Date.now()
  };
}

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

/**
 * 演示种子：当 data 为空（新部署、容器重启后磁盘重置）时，
 * 自动从 seed/ 恢复一份内容，避免演示时白屏。
 */
function restoreSeed() {
  if (!fs.existsSync(SEED_FILE)) return;
  try {
    if (!fs.existsSync(DB_FILE)) {
      const raw = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
      raw.sessions = []; // 种子里的会话一律作废
      fs.writeFileSync(DB_FILE, JSON.stringify(raw));
      console.log('[store] 已从 seed/db.json 恢复演示数据');
    }
    if (fs.existsSync(SEED_UPLOAD_DIR)) {
      for (const name of fs.readdirSync(SEED_UPLOAD_DIR)) {
        const src = path.join(SEED_UPLOAD_DIR, name);
        const dst = path.join(UPLOAD_DIR, name);
        if (fs.statSync(src).isFile() && !fs.existsSync(dst)) {
          fs.copyFileSync(src, dst);
        }
      }
    }
  } catch (err) {
    console.error('[store] 种子恢复失败：', err.message);
  }
}

function load() {
  ensureDirs();
  restoreSeed();
  if (fs.existsSync(DB_FILE)) {
    try {
      db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      for (const key of ['users', 'sessions', 'posts', 'likes', 'saves', 'comments', 'messages']) {
        if (!Array.isArray(db[key])) db[key] = [];
      }
      return db;
    } catch (err) {
      console.error('[store] db.json 解析失败，已备份并重建：', err.message);
      try { fs.renameSync(DB_FILE, DB_FILE + '.broken-' + Date.now()); } catch { /* ignore */ }
    }
  }
  db = emptyDB();
  writeNow();
  return db;
}

function writeNow() {
  if (!db) return;
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}

function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { writeNow(); } catch (err) { console.error('[store] 写入失败：', err.message); }
  }, 80);
}

function get() {
  if (!db) load();
  return db;
}

module.exports = { get, load, save, writeNow, ensureDirs, UPLOAD_DIR, DB_FILE, DATA_DIR, nextId, hashPassword };
