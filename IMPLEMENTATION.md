# Agent App 实施总结

基于 [DESIGN.md](./DESIGN.md) 设计方案，全部 4 个 Phase 已实现完成。以下为各阶段的实施内容与关键设计说明。

---

## Phase 1：后端 Agent 核心

### 项目结构

```
server/
├── src/
│   ├── main.ts                    # 入口：加载配置 → 注册工具 → 启动服务
│   ├── logger.ts                  # pino 结构化日志
│   ├── config/
│   │   ├── app.ts                 # zod 校验的环境变量配置
│   │   └── tools.yaml             # YAML 驱动的工具定义（2 个示例工具）
│   ├── llm/
│   │   ├── types.ts               # ChatMessage / ToolCall / LLMResponse 类型
│   │   ├── client.ts              # OpenAI SDK 封装，按模型配置创建客户端
│   │   └── models.ts              # 多模型配置管理
│   ├── tools/
│   │   ├── registry.ts            # 工具注册中心：YAML 解析 + zod 校验 + Schema 生成
│   │   ├── http-tool.ts           # HTTP 执行器：API Key 注入、超时重试、响应裁剪
│   │   └── openapi-importer.ts    # OpenAPI Spec 自动导入工具定义
│   ├── conversation/
│   │   ├── memory.ts              # 对话存储接口（可插拔：内存 / SQLite）
│   │   └── manager.ts             # 对话上下文管理（创建/追加/压缩）
│   ├── storage/
│   │   ├── database.ts            # SQLite 数据库初始化 + 迁移
│   │   └── conversation-store.ts  # SQLite 持久化对话存储
│   ├── stats/
│   │   └── usage-stats.ts         # Token 用量记录 + 成本估算
│   ├── agent/
│   │   ├── prompt.ts              # System Prompt 模板
│   │   └── agent.ts               # ReAct 主循环：思考→工具调用→观察→回答
│   ├── tracer.ts                  # 请求级调用链追踪
│   └── api/
│       ├── server.ts              # Fastify 服务创建 + 请求日志
│       └── routes/
│           ├── chat.ts            # POST /api/chat — SSE 流式对话
│           ├── tools.ts           # 工具管理 + OpenAPI 导入
│           ├── stats.ts           # 使用统计查询
│           └── models.ts          # 模型列表 + 切换
├── package.json
├── tsconfig.json
└── Dockerfile
```

### 核心设计要点

| 模块 | 关键实现 |
|------|---------|
| **LLM 客户端** | 基于 OpenAI SDK，`baseURL` 指向 DeepSeek，可通过环境变量切换模型 |
| **工具注册** | YAML 配置驱动，zod 运行时校验，新增 API 只需改配置无需改代码 |
| **HTTP 执行器** | 自动注入 API Key（header/query）、超时自动重试 1 次、4xx/5xx 错误分类处理 |
| **Agent 主循环** | ReAct 模式循环（默认最多 5 轮），支持并行工具调用 |
| **SSE 流式** | 实时推送 thinking → tool_call → tool_result → answer → done 事件 |
| **对话管理** | 可插拔存储接口，支持内存与 SQLite 两种实现 |

---

## Phase 2：Web UI 前端

### 项目结构

```
web/
├── src/
│   ├── main.tsx                     # 入口
│   ├── App.tsx                      # 主布局：侧边栏 + 聊天区 + 响应式适配
│   ├── index.css                    # Tailwind + 全局样式
│   ├── types/
│   │   └── index.ts                 # Message / Conversation / ToolCallInfo / SSEEvent
│   ├── store/
│   │   └── index.ts                 # zustand 全局状态管理
│   ├── services/
│   │   └── api.ts                   # 后端 API 封装（SSE POST 流式解析）
│   ├── hooks/
│   │   ├── useChat.ts               # SSE 对话 Hook：发送消息 + 事件处理
│   │   └── useConversation.ts       # 对话管理 Hook
│   └── components/
│       ├── Sidebar.tsx              # 侧边栏：新建/切换/删除对话
│       ├── ChatWindow.tsx           # 聊天主窗口：消息列表 + 自动滚动
│       ├── MessageBubble.tsx        # 消息气泡：用户/助手/思考状态
│       ├── ToolCallCard.tsx         # 工具调用卡片：状态指示 + 参数折叠
│       └── InputBar.tsx             # 输入栏：自适应高度 + 发送/停止按钮
├── index.html
├── package.json
├── vite.config.ts                   # Vite + API 代理到后端 3000 端口
├── tailwind.config.js               # Tailwind + typography 插件
├── postcss.config.js
├── nginx.conf                       # 生产环境 nginx 反代配置
├── Dockerfile
└── tsconfig*.json
```

### 核心特性实现

| 特性 | 实现方式 |
|------|---------|
| **SSE 流式接收** | `fetch` + `ReadableStream` 手动解析 SSE（支持 POST，非 EventSource） |
| **工具调用可视化** | `ToolCallCard` 组件：spinner/成功/失败三种状态，参数可折叠展示 |
| **多对话管理** | zustand store 管理多个 `Conversation`，侧边栏切换/新建/删除 |
| **Markdown 渲染** | `react-markdown` + `remark-gfm` 支持表格、代码块、列表等 |
| **响应式布局** | 移动端侧边栏抽屉式展开，桌面端固定 264px 侧边栏 |
| **状态管理** | zustand 轻量 store，消息流实时追加更新 |

### 技术选型

| 组件 | 方案 |
|------|------|
| 框架 | React 19 |
| 构建工具 | Vite 6 |
| UI 样式 | Tailwind CSS 3 + @tailwindcss/typography |
| 状态管理 | zustand 5 |
| Markdown 渲染 | react-markdown + remark-gfm |

---

## Phase 3：部署与完善

### Docker 部署

| 文件 | 说明 |
|------|------|
| `server/Dockerfile` | 多阶段构建，builder 编译 TS → 生产镜像仅含 dist + node_modules |
| `web/Dockerfile` | 多阶段构建，Vite 编译 → nginx 静态托管 |
| `web/nginx.conf` | SPA 路由 + `/api/` 反向代理到 server:3000，SSE 关闭缓冲 |
| `docker-compose.yml` | 编排 server + web 两个服务，tools.yaml 通过 volume 挂载可热更新 |
| `server/.dockerignore` / `web/.dockerignore` | 排除 node_modules、dist 等，加速构建 |

### 调用链追踪

`RequestTracer` 模块为每次用户请求生成完整 trace，结构如下：

```json
{
  "trace_id": "uuid",
  "conversation_id": "uuid",
  "user_message": "用户原始问题",
  "steps": [
    { "type": "llm_call", "model": "deepseek-chat", "input_tokens": 1200, "output_tokens": 150, "duration_ms": 800 },
    { "type": "tool_call", "tool": "query_orders", "params": { "user_id": "10086" }, "http_status": 200, "duration_ms": 230 }
  ],
  "total_duration_ms": 2100,
  "total_tokens": 2500
}
```

每轮 LLM 调用和工具调用都记录到 trace，对话结束时通过 `logger.info({ trace })` 输出。

### 对话上下文压缩

超过 40 条消息时自动启用压缩策略：
- 始终保留 system prompt（第一条消息）
- 保留最近 39 条消息完整内容
- 老消息中长 tool 结果截断到 500 字符，附加 `...[已截断]` 标记

### 工具配置热重载

- `fs.watch` 监听 tools.yaml 文件变更，300ms 防抖后自动 `reload()`
- 同时支持 `POST /api/tools/reload` 手动触发

---

## Phase 4：增强功能

### 1. 对话历史持久化（SQLite）

- 使用 `better-sqlite3`，WAL 模式保证读写并发性能
- 三张表：
  - `conversations` — 对话元信息（id、title、时间戳、工具调用计数）
  - `messages` — 消息序列化存储（role、content、tool_calls JSON、tool_call_id）
  - `usage_stats` — 用量记录（tokens、模型、耗时）
- 通过 `ConversationStore` 接口抽象，`setConversationStore()` 注入实现，上层业务代码无感知
- 首条用户消息自动提取前 20 字符作为对话标题

### 2. 使用统计 & Token 成本监控

- 每次 Agent 请求完成时自动将 trace 写入 `usage_stats` 表
- 内置主流模型定价（单位：美元/百万 tokens）：

| 模型 | 输入价格 | 输出价格 |
|------|---------|---------|
| deepseek-chat | $0.27 | $1.10 |
| deepseek-reasoner | $0.55 | $2.19 |
| gpt-4o | $2.50 | $10.00 |
| gpt-4o-mini | $0.15 | $0.60 |
| claude-3-5-sonnet | $3.00 | $15.00 |

- 查询 API 示例：

```
GET /api/stats/usage?since=2026-04-01&until=2026-04-07
GET /api/stats/usage?conversation_id=xxx
```

- 返回按模型维度的用量汇总 + 估算成本

### 3. 模型切换能力

- 环境变量 `LLM_MODELS` 支持 JSON 数组配置多个模型：

```json
[
  {"id":"deepseek","name":"DeepSeek V3","baseURL":"https://api.deepseek.com","apiKey":"sk-xxx","model":"deepseek-chat"},
  {"id":"gpt4o","name":"GPT-4o","baseURL":"https://api.openai.com/v1","apiKey":"sk-yyy","model":"gpt-4o"}
]
```

- 未配置时自动从 `DEEPSEEK_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` 生成默认模型
- LLM 客户端按 `baseURL + apiKey` 缓存 OpenAI 实例，避免重复创建
- API 返回中对 apiKey 做脱敏处理（仅显示前 6 位）

### 4. OpenAPI Spec 自动导入工具定义

- 支持 JSON 和 YAML 格式的 OpenAPI 3.x / Swagger 2.x 规范
- 自动提取：路径参数、查询参数、请求体属性 → 生成 `ToolDefinition`
- 智能命名：优先使用 `operationId`，否则从 HTTP 方法 + 路径生成
- 可选注入 API Key 认证配置
- 返回生成的 YAML 内容，可直接粘贴到 `tools.yaml`

```
POST /api/tools/import-openapi
{
  "spec": "<OpenAPI JSON or YAML string>",
  "auth_env_var": "BACKEND_API_KEY",
  "auth_key_name": "X-API-Key",
  "auth_location": "header"
}
```

---

## 完整 API 端点一览

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/chat` | SSE 流式对话（thinking → tool_call → tool_result → answer → done） |
| `GET` | `/api/tools` | 获取已注册工具列表 |
| `POST` | `/api/tools/reload` | 热重载工具配置 |
| `POST` | `/api/tools/import-openapi` | 从 OpenAPI Spec 导入工具定义 |
| `GET` | `/api/models` | 列出所有可用模型及当前活跃模型 |
| `POST` | `/api/models/switch` | 切换当前活跃模型 |
| `GET` | `/api/stats/usage` | Token 用量 & 成本统计查询 |
| `GET` | `/api/health` | 健康检查 |

---

## 启动方式

### 开发模式

```bash
# 后端
cd server
cp ../.env.example ../.env   # 填入 DEEPSEEK_API_KEY
npm run dev                   # tsx watch 开发模式（端口 3000）

# 前端
cd web
npm run dev                   # Vite 开发模式（端口 5179，自动代理 /api 到 3000）
```

### 生产部署

```bash
cp .env.example .env          # 填入真实配置
cp server/src/config/example.tools.yaml server/src/config/tools.yaml # 填入真实的 openapi 接口
docker compose up -d          # 一键启动
docker compose logs -f server # 查看后端日志
```

访问 `http://localhost` 即可使用 Web UI。

