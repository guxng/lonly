# 同频 TONGPIN · 多城分享社区

照片、短视频、纯文字三类内容的多城分享社区。**真实账号体系 + 服务端存储**，零第三方依赖（Node 标准库即可运行）。

- 侧边导航三模块：**主页 / 论坛 / 我的**
- 注册 / 登录 / 会话，密码加盐哈希（scrypt），HttpOnly Cookie
- 发布图文，点赞、收藏、评论、浏览计数全部落库
- 消息中心：浏览、评论、点赞、推送
- 个性化：昵称、头像、城市、**自定义任意页面色调**、深浅外观

## 一、运行

**Windows：双击 `start.cmd`**（会自动寻找 Node，找不到就用 DSH 自带的运行时）。
看到 `访问地址：http://127.0.0.1:4173` 后，在浏览器打开这个地址即可。

**命令行**（需要 Node 18+ 且已在 PATH 中）：

```bash
npm start          # 打开 http://localhost:4173
```

> 这台机器没有把 Node 装进系统 PATH，直接 `npm start` 会提示找不到命令，请用 `start.cmd`。

**服务需要一直运行**：关闭窗口、退出登录或重启电脑后网站就打不开了，重新双击 `start.cmd` 即可（数据保存在 `data/`，不会丢）。

**手机 / 同一 Wi-Fi 的其他设备**：双击 `start-lan.cmd`，用 `http://<本机内网IP>:4173` 打开
（本机当前是 `http://192.168.2.55:4173`，IP 变化后重新查一下）。首次运行 Windows 可能弹防火墙提示，选择"允许访问"。

首次启动是一个空站：打开页面 → 左下角「我的 / 登录」→ 切到「注册」，填昵称、账号、密码和城市即可。

## 二、部署成公网网址

代码本身就是一个标准 Node Web 服务，`data/` 目录保存全部数据。

**Docker（推荐）**

```bash
docker build -t tongpin .
docker run -d -p 4173:4173 -v tongpin-data:/app/data --name tongpin tongpin
```

**Render / Railway / Fly.io 等平台**

1. 把整个目录推到 GitHub；
2. 新建 Web Service，构建命令留空，启动命令 `node server.js`；
3. 运行环境选 Node 18+，设置环境变量 `HOST=0.0.0.0`；
4. 挂载持久磁盘到 `/app/data`（否则重启后数据会丢）。

**自己的 VPS**

```bash
git clone <repo> && cd tongpin
HOST=0.0.0.0 PORT=4173 node server.js   # 用 pm2/systemd 守护
```

前面套一层 Nginx/Caddy 做 HTTPS 即可（HTTPS 下会话 Cookie 会自动带 `Secure`）。

## 三、账号与安全

- 密码用 `crypto.scrypt` + 随机盐哈希存储，不保存明文
- 会话：32 字节随机 token，存在 `HttpOnly; SameSite=Lax` Cookie 里，30 天过期
- 注册 / 登录接口有简单的 IP 限流（10 分钟 24 次）
- 上传限制：图片 ≤ 12MB（前端压到 1400px），视频 ≤ 18MB
- 生产环境建议：换成 Postgres/SQLite、加邮箱验证、接入对象存储、开启 HTTPS

## 四、目录

```
server.js             HTTP 服务：静态资源 + JSON API
lib/store.js          JSON 数据库（原子写入，首次启动为空库）
data/db.json          运行后生成：用户、帖子、点赞、评论、消息
data/uploads/         用户上传的图片与视频
index.html            页面骨架（侧边栏 + 三个视图 + 弹窗）
assets/css/style.css  设计系统与响应式
assets/js/app.js      前端逻辑（原生 JS，调用 API）
Dockerfile            容器化部署
```

## 五、接口一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/register` | 注册（账号 / 密码 / 昵称） |
| POST | `/api/auth/login` | 登录，写入会话 Cookie |
| POST | `/api/auth/logout` | 退出 |
| GET | `/api/bootstrap` | 启动数据：我、内容流、消息、统计 |
| PATCH | `/api/me` | 改昵称 / 城市 / 头像 / 色调 / 外观 |
| POST | `/api/posts` | 发布（图文或视频，base64） |
| GET | `/api/posts/:id` | 单条内容 |
| POST | `/api/posts/:id/like` | 点赞 / 取消 |
| POST | `/api/posts/:id/save` | 收藏 / 取消 |
| POST | `/api/posts/:id/view` | 浏览 +1 |
| GET/POST | `/api/posts/:id/comments` | 评论列表 / 发评论 |
| GET | `/api/messages` | 消息与统计 |
| POST | `/api/messages/read` | 全部已读 |

## 六、清空数据 / 重新开始

停止服务，删除 `data/db.json` 和 `data/uploads/` 下的文件，重启后会得到空站（账号也需要重新注册）。

## 七、页面入口

- 主页 `#/home`
- 论坛 `#/forum`
- 我的 `#/me`、消息 `#/me/msg`、作品 `#/me/works`、设置 `#/me/settings`
- 深色直达 `?theme=dark`
