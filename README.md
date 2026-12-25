# Cloudflare Workers Demo

静态站点 + 轻量 API 的最小可运行示例，面向 Cloudflare **Workers Builds（Connect GitHub）** 流程。

## 结构

| 路径 | 作用 |
| --- | --- |
| `public/` | 静态页面源码 |
| `scripts/build.js` | 将 `public/` 构建到 `dist/`，并生成 `dist/build-info.json` |
| `src/index.js` | Worker 入口，处理 `/api/*`，其余交给 `env.ASSETS.fetch` |
| `wrangler.jsonc` | Worker 名称、兼容性日期、静态资源与路由配置 |

`assets.run_worker_first = ["/api/*"]` 保证 API 路径优先进入 Worker；`not_found_handling = "single-page-application"` 让前端路由回退到 `index.html`。

## 接口

- `GET /api/health`：返回环境名、边缘节点 `colo` 和服务器时间
- `GET /api/build`：读取构建期生成的 `build-info.json`（含 `WORKERS_CI_COMMIT_SHA` / `WORKERS_CI_BRANCH`）
- `POST /api/echo`：回显提交的 JSON

## 本地运行

```bash
npm install
npm run build
npm run dev
```

访问 `http://localhost:8787`。部署前可用 `npm run check`（即 `wrangler deploy --dry-run`）检查打包。

## Cloudflare Workers Builds 配置

Dashboard → Workers & Pages → Create application → GitHub，选择本仓库；**Worker 名称需与 `wrangler.jsonc` 中的 `name` 一致**（`cloudflare-workers-demo`）。

| 设置项 | 值 |
| --- | --- |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Preview command | `npx wrangler preview`（默认，非生产分支自动预览） |

运行时变量名和密钥在 Workers 的 **Settings → Variables and Secrets** 或 `wrangler secret put` 中配置，与 Build variables 互不打通。
