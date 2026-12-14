# 部署到公网（让任何网络、任何设备都能登录）

登录的本质：浏览器把账号密码发到**服务器**。所以「换网络也能登录」= 网站必须有一个公网地址，
并且账号数据在**同一台服务器**上。

- 本机 `http://127.0.0.1:4173`：只有这台电脑能登录
- 同一 Wi-Fi `http://192.168.x.x:4173`：只有同一路由器下能登录
- 公网域名（本文）：任何网络都能登录

---

## 方案 A：Railway（推荐，最简单，支持持久磁盘）

1. 把项目推到 GitHub（私有仓库即可，`data/` 已在 `.gitignore` 里，不会上传用户数据）。
2. 打开 [railway.app](https://railway.app) → New Project → Deploy from GitHub repo → 选择仓库。
   Railway 会自动识别 Node，执行 `npm start`。
3. 在服务里添加持久卷：**Settings → Volumes → Add Volume**，挂载路径填 `/app/data`。
4. 在 **Variables** 里加一条：`HOST=0.0.0.0`（`PORT` 由平台自动注入，不用管）。
5. **Settings → Networking → Generate Domain**，得到 `https://xxx.up.railway.app`。
6. 打开域名 → 注册账号 → 正常使用。

> 账号数据：新环境是空库，直接注册即可。想保留本机原来的账号，见文末「迁移数据」。

## 方案 B：Render（有 `render.yaml`，可一键 Blueprint）

1. 推到 GitHub。
2. Render → New → Blueprint → 选择仓库，会自动读取 `render.yaml`。
3. 注意：**持久磁盘需要付费实例**（Starter 起）。免费实例没有磁盘，重新部署会清空数据。
4. 部署完成后用分配的 `https://xxx.onrender.com` 访问。

## 方案 C：自己的 VPS（最可控，推荐长期）

```bash
# 服务器上（已装 Docker）
git clone <你的仓库> tongpin && cd tongpin
docker build -t tongpin .
docker run -d --restart unless-stopped \
  -p 80:4173 \
  -e HOST=0.0.0.0 \
  -v /srv/tongpin-data:/app/data \
  --name tongpin tongpin
```

- 用 Nginx / Caddy 反向代理并申请 HTTPS（Caddy 一行配置即可自动证书）。
- HTTPS 下会话 Cookie 会自动带 `Secure`，更安全。

## 方案 D：临时隧道（只想马上用手机试一下）

在**本机**服务已启动的前提下：

```bash
ssh -R 80:localhost:4173 serveo.net
# 或
ssh -R 80:localhost:4173 nokey@localhost.run
```

终端会打印一个 `https://xxxx.serveousercontent.com` 地址，手机 4G 也能打开。

代价：本机必须开机、命令必须一直运行；每次重启地址都会变；免费版首次访问可能有提示页；
网站处于公网可访问状态（任何人拿到链接都能注册）。**只适合临时演示。**

---

## 迁移本机数据到云端

账号、内容都在 `data/`：

```
data/db.json      用户、帖子、点赞、评论、消息
data/uploads/     上传的图片与视频
```

- **Railway**：本地装 CLI（`npm i -g @railway/cli`）→ `railway login` → `railway link` →
  `railway run bash`，把 `data/db.json` 与 `data/uploads/` 传到 `/app/data/`。
- **VPS**：`scp data/db.json user@server:/srv/tongpin-data/ && scp -r data/uploads user@server:/srv/tongpin-data/`
- **Render**：付费磁盘可用 Shell 上传；免费实例建议直接重新注册。

迁移前先停服务，避免写入冲突；迁移后重启容器。

## 上线前建议

1. **HTTPS**：公网必须开，否则 Cookie 不能加 `Secure`。
2. **限制注册**：现在是任何人可注册，公开前可加邀请码（`server.js` 注册接口里加一个校验）。
3. **备份**：定时复制 `data/db.json` 与 `data/uploads/`。
4. **改端口/密码策略**：按需调整 `PORT`、密码最小长度、登录限流阈值。
5. **换成数据库**：JSON 文件适合小规模；用户多了换 SQLite/Postgres（`lib/store.js` 是唯一数据层，替换成本低）。
