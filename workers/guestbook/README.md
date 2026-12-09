# `pinwei-guestbook` — 零依赖夜场审核制留言簿（Cloudflare Worker + D1）

面向静态站点的轻量级免登录留言簿与私密反馈后端，全程运行在 Cloudflare 边缘节点（免费额度：每日 500 万读 / 10 万写 / 5 GB 存储），主站无需自建后端或数据库。

## 核心特性

- **双通道分离**：公开 `观展留言`（先审后发，支持馆长回复与关联展品标签）与私密 `荐藏 / 捉虫`（代码级硬拦截，永不误公开）。
- **零外部追踪 & 防刷保护**：`Origin` 白名单、蜜罐字段防机器人、加盐 SHA-256 IP 哈希 60s 冷却限流（不落明文 IP）、4 KB 请求体上限。
- **自带暗金单页审核台**：访问 `/api/guestbook/admin` 输入 `ADMIN_TOKEN` 即可一键审核、回复、归档或删除；可选配飞书 Webhook 即时推送新留言。

## 快速部署

```bash
cd workers/guestbook
npx wrangler login
npx wrangler d1 create pinwei-guestbook
# 将返回的 database_id 填入 wrangler.toml，并取消 routes 与 [[d1_databases]] 注释

npx wrangler d1 execute pinwei-guestbook --remote --file=schema.sql
npx wrangler secret put ADMIN_TOKEN
npx wrangler secret put IP_SALT
# 可选飞书群机器人提醒：
# npx wrangler secret put NOTIFY_WEBHOOK_URL

npx wrangler deploy
```

## 本地测试

```bash
node test.mjs
```
