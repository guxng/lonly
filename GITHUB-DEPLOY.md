# 周三交付：15 分钟上线，电脑不用一直开

## 为什么推荐 Render

- **免费，不用信用卡**（Railway 试用期后要绑卡）
- 部署完给你一个 `https://tongpin-xxxx.onrender.com` 的固定网址，任何网络、任何设备都能打开
- 你的电脑关机也不影响
- 免费实例 15 分钟没人访问会休眠，再打开需要 **30–60 秒**唤醒（演示前先点开一次就行）

代价：免费实例的磁盘是临时的，**重启/重新部署会回到 seed 里的演示数据**。
我已经处理好了：项目里加了 `seed/`，数据为空时自动恢复（1 个账号 + 1 条分享 + 图片），所以演示时不会出现白屏。

---

## 第 1 步：把代码传到仓库（网页操作，不用装 Git）

仓库 `guxng/lonly` 已经建好，目前是**空的**。直接打开上传页：

**<https://github.com/guxng/lonly/upload/main>**

1. 打开本机 `deepseek-harness\default-workspace\deploy` 文件夹
2. **全选里面的内容**（Ctrl+A：`assets`、`lib`、`seed` 三个文件夹 + 9 个文件）
3. 拖进浏览器的上传区域，等列表出现（共 14 个文件）
4. 页面底部点 **Commit changes**

> 拖的是 `deploy` **里面**的东西，不是 `deploy` 文件夹本身。
> 传完仓库首页应该直接看到 `package.json`、`server.js`、`seed`。

## 第 2 步：Render 部署（用 Public Git 地址，不用连 GitHub）

1. 打开 <https://render.com>，用 Google / GitLab / GitHub 任一方式登录
2. 点 **New +** → **Web Service**
3. 页面拉到最下面，点 **Public Git repository**，粘贴：
   `https://github.com/guxng/lonly.git`
4. 填写：
   - **Name**：`lonly`
   - **Region**：Singapore
   - **Branch**：`main`
   - **Runtime**：Node
   - **Build Command**：`npm install`
   - **Start Command**：`node server.js`
   - **Instance Type**：**Free**
5. 点 **Create Web Service**，等 1–3 分钟，日志出现 `同频 TONGPIN 已启动`

不需要设置 `HOST`——代码检测到云平台的 `PORT` 会自动监听 `0.0.0.0`。

## 第 3 步：拿到网址并验证

1. 页面顶部会出现 `https://lonly-xxxx.onrender.com`，点开
2. 能看到 2 条演示内容（作者「同频演示」）说明 seed 生效
3. **演示账号：`demo` / `demo1234`**（密码已写入 seed，可直接登录）
4. 手机**关掉 Wi-Fi 用 4G** 打开同一个网址，登录验证

## 演示当天的 3 个注意事项

1. **提前 1 分钟打开网址**，把休眠的服务唤醒（冷启动 30–60 秒，别在台上等）
2. **演示过程中不要点重新部署**，否则回到 seed，你现场新注册的账号会消失
3. 需要"现场注册"的效果就注册；需要"老账号有内容"的效果就用 `demo / demo1234` 登录

## 数据与持久化

- 免费实例重启后：`data/` 清空 → 自动从 `seed/db.json` 恢复（1 个账号 + 2 条内容 + 图片）
- 想保留演示中新产生的数据：升级到 Starter（约 \$7/月），并挂载磁盘 `/app/data`
  （`render.yaml` 里已写好 disk 段，取消注释即可）

## 备用方案：Railway

如果 Render 卡住，Railway 也能用：

1. <https://railway.app> → Login with GitHub → New Project → Deploy from GitHub repo
2. 选 `guxng/lonly` → 部署
3. Settings → Networking → Generate Domain
4. 注意：Railway 试用额度用完后需要绑卡（Hobby 约 \$5/月）

## 常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| 打开要等很久 | 免费实例休眠中，正常，等 30–60 秒 |
| 502 / Application failed to respond | 部署还没完成，或 Start Command 不是 `node server.js` |
| 构建失败 `No start script` | 代码传进了子目录，仓库根目录缺 `package.json`，按第 1 步重传 |
| 页面能开但没内容 | 检查仓库里有没有 `seed/` 文件夹（含 `db.json`） |
| 重新部署后新账号没了 | 免费实例的正常行为，见上面「数据与持久化」 |
| 手机打不开 | 确认用的是 `onrender.com` 网址，不是 `127.0.0.1` |

## 安全提醒

- Render 自带 HTTPS，登录 Cookie 会带 `Secure`。
- 网址是公开的，任何人打开都能注册。作业演示够用；要限制注册告诉我，我加邀请码。
