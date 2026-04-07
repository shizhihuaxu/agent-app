# Agent App 设计方案

## 1. 项目概述

构建一个智能 Agent 应用，用户通过自然语言提问，Agent 自动判断意图、调用后端 HTTP 接口获取数据，并将结果整合为自然语言回答返回给用户。

### 核心价值

- 用户无需了解后端 API 的细节，直接用自然语言交互
- Agent 自主决策调用哪些接口、如何组合数据
- 支持多轮对话，上下文感知

---

## 2. 整体架构

```
┌─────────────┐     ┌──────────────────────────────────────────┐     ┌────────────────┐
│             │     │              Agent App                   │     │                │
│  Web UI     │────▶│                                          │────▶│  后端 HTTP API  │
│  (React)    │◀────│  DeepSeek V3 + Tool Calling + 对话管理    │◀────│  (API Key 认证)  │
│             │     │                                          │     │                │
└─────────────┘     └──────────────────────────────────────────┘     └────────────────┘
                           部署方式：Docker Compose
```

### 分层结构

```
agent-app/
├── server/                  # 后端服务
│   ├── src/
│   │   ├── agent/               # Agent 核心逻辑
│   │   │   ├── agent.ts             # Agent 主流程编排
│   │   │   ├── planner.ts           # 意图识别与执行计划
│   │   │   └── prompt.ts            # System Prompt 模板
│   │   ├── tools/               # 工具层 (Tool Definitions)
│   │   │   ├── registry.ts          # 工具注册中心
│   │   │   ├── http-tool.ts         # HTTP 调用工具基类
│   │   │   └── definitions/         # 具体工具定义（YAML 驱动，按需扩展）
│   │   ├── llm/                 # LLM 接入层
│   │   │   ├── client.ts            # DeepSeek V3 客户端封装
│   │   │   └── types.ts             # 消息类型定义
│   │   ├── conversation/        # 对话管理
│   │   │   ├── manager.ts           # 对话上下文管理
│   │   │   └── memory.ts            # 历史消息存储
│   │   ├── api/                 # 对外暴露的接口
│   │   │   ├── server.ts            # Fastify 服务入口
│   │   │   └── routes/              # 路由
│   │   │       ├── chat.ts              # 对话路由 (SSE)
│   │   │       └── tools.ts             # 工具管理路由
│   │   └── config/              # 配置
│   │       ├── tools.yaml           # 工具配置 (API 端点、参数)
│   │       └── app.ts               # 应用配置
│   ├── package.json
│   ├── tsconfig.json
│   └── Dockerfile
├── web/                     # 前端 Web UI
│   ├── src/
│   │   ├── components/          # UI 组件
│   │   │   ├── ChatWindow.tsx       # 聊天主窗口
│   │   │   ├── MessageBubble.tsx    # 消息气泡
│   │   │   ├── ToolCallCard.tsx     # 工具调用状态卡片
│   │   │   ├── InputBar.tsx         # 输入栏
│   │   │   └── Sidebar.tsx          # 对话列表侧边栏
│   │   ├── hooks/               # 自定义 Hooks
│   │   │   ├── useChat.ts           # SSE 对话 Hook
│   │   │   └── useConversation.ts   # 对话管理 Hook
│   │   ├── services/            # API 调用
│   │   │   └── api.ts               # 后端接口封装
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── vite.config.ts
│   └── Dockerfile
├── docker-compose.yml       # Docker 编排
├── .env.example             # 环境变量模板
└── README.md
```

---

## 3. 核心模块设计

### 3.1 Agent 主流程

Agent 采用 **ReAct (Reasoning + Acting)** 模式，循环执行 "思考 → 行动 → 观察" 直到得出最终答案。

```
用户提问
   │
   ▼
┌─────────────────────┐
│  LLM 推理 (思考)     │◀──────────────┐
│  - 分析用户意图       │               │
│  - 决定下一步行动     │               │
└─────────┬───────────┘               │
          │                           │
    ┌─────▼─────┐                     │
    │ 需要调用工具? │                    │
    └─────┬─────┘                     │
      是  │    否                      │
    ┌─────▼─────┐  ┌─────────────┐   │
    │ 执行工具调用 │  │ 生成最终回答  │   │
    │ (HTTP请求)  │  └─────────────┘   │
    └─────┬─────┘                     │
          │                           │
    ┌─────▼─────┐                     │
    │ 观察执行结果 │─────────────────────┘
    └───────────┘
```

**关键设计点：**

- 单次对话最大循环次数限制（防止无限循环），建议默认 5 次
- 每次循环携带完整上下文（用户问题 + 历史工具调用结果）
- 支持并行工具调用（LLM 一次返回多个 tool_call 时并发执行）

### 3.2 工具层（Tool Layer）

工具是 Agent 与后端 API 之间的桥梁。每个工具对应一个或一组后端接口。

#### 工具定义格式

```typescript
interface ToolDefinition {
  name: string;            // 工具唯一标识，如 "query_user"
  description: string;     // 自然语言描述，供 LLM 理解工具用途
  parameters: JSONSchema;  // 输入参数的 JSON Schema
  endpoint: {
    url: string;           // 后端 API 地址，支持路径参数模板
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    headers?: Record<string, string>;
    timeout?: number;
  };
  auth?: {                 // API 认证配置
    type: 'api_key';
    keyName: string;       // API Key 的参数名
    location: 'header' | 'query';  // Key 放在 Header 还是 Query
    envVar: string;        // 从哪个环境变量读取 Key 值
  };
  responseMapping?: {      // 可选：响应数据映射/裁剪
    extractPath?: string;  // 从响应 JSON 中提取指定路径
    maxItems?: number;     // 列表数据截断
  };
}
```

#### 工具配置示例 (`tools.yaml`)

```yaml
tools:
  - name: query_user_info
    description: "根据用户ID或手机号查询用户信息，包括姓名、注册时间、会员等级等"
    parameters:
      type: object
      properties:
        user_id:
          type: string
          description: "用户ID"
        phone:
          type: string
          description: "手机号"
      required: []  # 至少提供一个
    endpoint:
      url: "https://api.example.com/users/search"
      method: GET
      timeout: 5000
    auth:
      type: api_key
      keyName: X-API-Key
      location: header
      envVar: BACKEND_API_KEY
    responseMapping:
      extractPath: "data"

  - name: query_orders
    description: "查询用户的订单列表，支持按时间范围和状态筛选"
    parameters:
      type: object
      properties:
        user_id:
          type: string
          description: "用户ID"
        status:
          type: string
          enum: [pending, paid, shipped, completed, cancelled]
          description: "订单状态"
        start_date:
          type: string
          description: "开始日期 (YYYY-MM-DD)"
        end_date:
          type: string
          description: "结束日期 (YYYY-MM-DD)"
      required: [user_id]
    endpoint:
      url: "https://api.example.com/orders"
      method: GET
      timeout: 10000
    auth:
      type: api_key
      keyName: X-API-Key
      location: header
      envVar: BACKEND_API_KEY
    responseMapping:
      extractPath: "data.orders"
      maxItems: 20
```

**设计要点：**

- 工具定义与代码解耦，通过 YAML 配置文件管理，新增 API 只需加配置无需改代码
- `description` 字段至关重要，它决定了 LLM 能否正确选择工具
- `responseMapping` 用于裁剪过大的 API 响应，避免超出 LLM 上下文窗口

### 3.3 LLM 接入层

#### 模型选择：DeepSeek V3


| 项目         | 说明                                   |
| ------------ | -------------------------------------- |
| 模型         | DeepSeek V3 (deepseek-chat)            |
| API 地址     | `https://api.deepseek.com`             |
| 协议         | OpenAI 兼容格式，可直接使用 OpenAI SDK |
| Tool Calling | 支持 Function Calling                  |
| 上下文窗口   | 64K tokens                             |
| 优势         | 性价比高、中文能力强、推理能力优秀     |

**注意事项：**

- DeepSeek API 兼容 OpenAI 格式，只需修改 `baseURL` 和 `apiKey` 即可切换
- 如果后续需要切换模型（如 GPT-4o、Claude），只需修改配置，代码无需变动
- 建议在配置中预留模型切换能力，便于对比评测

#### 核心交互流程

```typescript
import OpenAI from 'openai';

const client = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: 'https://api.deepseek.com',
});

async function chat(messages: Message[]): Promise<LLMResponse> {
  const response = await client.chat.completions.create({
    model: "deepseek-chat",
    messages,
    tools: toolRegistry.getToolSchemas(),
    tool_choice: "auto",
  });

  const choice = response.choices[0];
  if (choice.message.tool_calls?.length) {
    return { type: 'tool_calls', calls: choice.message.tool_calls };
  } else {
    return { type: 'answer', content: choice.message.content };
  }
}
```

### 3.4 对话管理

```typescript
interface ConversationContext {
  id: string;                  // 对话唯一标识
  messages: Message[];         // 完整消息历史
  metadata: {
    createdAt: Date;
    lastActiveAt: Date;
    toolCallCount: number;     // 已执行的工具调用次数
  };
}

// 消息类型
type Message =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };
```

**策略：**

- 短期对话直接保持完整消息列表
- 消息列表过长时，对早期的 tool 结果做摘要压缩
- 单次对话结束后可持久化（可选，后续扩展）

---

## 4. System Prompt 设计

System Prompt 是 Agent 行为的核心控制点：

```
你是一个智能数据助手，帮助用户查询和分析业务数据。

## 行为准则
1. 仔细理解用户的问题，判断需要查询哪些数据
2. 使用提供的工具调用后端接口获取数据
3. 如果一个工具的结果不够，可以调用多个工具组合数据
4. 基于获取到的数据，用清晰易懂的自然语言回答用户
5. 如果数据不足以回答问题，明确告诉用户缺少什么信息
6. 不要编造数据，所有数据必须来自工具调用的结果

## 回答格式
- 数据较多时使用表格展示
- 涉及金额时注明单位
- 涉及时间时使用易读格式
```

---

## 5. 错误处理策略


| 错误场景            | 处理方式                           |
| --------------- | ------------------------------ |
| API 超时          | 重试 1 次，仍失败则告知用户"该服务暂时不可用"      |
| API 返回 4xx      | 解析错误信息，转化为用户可理解的提示             |
| API 返回 5xx      | 告知用户"后端服务异常，请稍后重试"             |
| LLM 返回无效的工具调用参数 | 记录日志，跳过该调用，让 LLM 重新推理          |
| 工具调用次数超限        | 中止循环，将已有结果汇总给用户                |
| API 响应数据过大      | 通过 responseMapping 裁剪，或截断后附加提示 |


---

## 6. 技术选型

### 后端


| 组件       | 方案          | 理由                          |
| -------- | ----------- | --------------------------- |
| 语言       | TypeScript  | 类型安全，前后端统一语言                |
| 运行时      | Node.js 20+ | LTS 稳定版                     |
| LLM SDK  | OpenAI SDK  | DeepSeek 兼容 OpenAI 格式，轻量直接  |
| HTTP 客户端 | axios       | 拦截器支持 API Key 注入、超时、重试      |
| Web 框架   | Fastify     | 高性能，TypeScript 原生支持，插件生态好   |
| 配置管理     | yaml + zod  | 结构化配置 + 运行时校验               |
| 日志       | pino        | 高性能 JSON 结构化日志，Fastify 原生集成 |


### 前端


| 组件          | 方案                     | 理由                               |
| ------------- | ------------------------ | ---------------------------------- |
| 框架          | React 19                 | 最新稳定版，use() Hook、Actions 等新特性 |
| 构建工具      | Vite                     | 极速 HMR，开箱即用 TypeScript 支持 |
| UI 组件库     | Tailwind CSS + shadcn/ui | 现代美观，高度可定制               |
| 状态管理      | zustand                  | 轻量，适合中小型应用               |
| Markdown 渲染 | react-markdown           | Agent 回答支持 Markdown 格式       |


### 部署


| 组件   | 方案                      | 理由           |
| ---- | ----------------------- | ------------ |
| 容器化  | Docker + Docker Compose | 前后端统一编排，一键启动 |
| 前端镜像 | nginx + 静态文件            | 生产环境标准方案     |
| 后端镜像 | Node.js Alpine          | 体积小、安全       |


---

## 7. API 接口设计

### 7.1 对话接口 (SSE 流式)

```
POST /api/chat
Content-Type: application/json

{
  "conversation_id": "optional-uuid",   // 空则创建新对话
  "message": "帮我查一下用户 10086 最近一个月的订单"
}
```

**响应（SSE 流）：**

```
event: thinking
data: {"content": "正在分析您的问题..."}

event: tool_call
data: {"tool": "query_orders", "params": {"user_id": "10086", "start_date": "2026-03-03"}}

event: tool_result
data: {"tool": "query_orders", "status": "success", "summary": "找到 5 条订单"}

event: answer
data: {"content": "用户 10086 最近一个月共有 5 笔订单..."}

event: done
data: {"conversation_id": "uuid-xxx"}
```

### 7.2 工具管理接口

```
GET  /api/tools              # 获取已注册工具列表
POST /api/tools/reload       # 热重载工具配置
```

---

## 8. 可观测性

### 日志与追踪

每次对话生成一个 trace，包含：

```json
{
  "trace_id": "uuid",
  "conversation_id": "uuid",
  "user_message": "用户原始问题",
  "steps": [
    {
      "type": "llm_call",
      "model": "deepseek-chat",
      "input_tokens": 1200,
      "output_tokens": 150,
      "duration_ms": 800
    },
    {
      "type": "tool_call",
      "tool": "query_orders",
      "params": { "user_id": "10086" },
      "http_status": 200,
      "duration_ms": 230
    }
  ],
  "total_duration_ms": 2100,
  "total_tokens": 2500
}
```

---

## 9. Web UI 设计

### 页面布局

```
┌──────────────────────────────────────────────────────┐
│  Agent App                                     [设置] │
├──────────┬───────────────────────────────────────────┤
│          │                                           │
│ 对话列表  │          聊天主窗口                         │
│          │                                           │
│ [新对话]  │  ┌─────────────────────────────────────┐  │
│          │  │ 用户: 查一下用户10086的最近订单        │  │
│ > 对话1   │  ├─────────────────────────────────────┤  │
│   对话2   │  │ 🔧 调用 query_orders...             │  │
│   对话3   │  │ ✅ 返回 5 条记录                     │  │
│          │  ├─────────────────────────────────────┤  │
│          │  │ 助手: 用户10086最近有5笔订单...       │  │
│          │  └─────────────────────────────────────┘  │
│          │                                           │
│          │  ┌─────────────────────────────┬──────┐  │
│          │  │ 请输入您的问题...             │ 发送  │  │
│          │  └─────────────────────────────┴──────┘  │
└──────────┴───────────────────────────────────────────┘
```

### 核心交互特性

- **流式输出**：通过 SSE 实时显示 Agent 的思考过程和回答
- **工具调用可视化**：展示 Agent 调用了哪些工具、传了什么参数、返回了什么结果（可折叠）
- **多轮对话**：侧边栏管理多个对话，支持切换和新建
- **Markdown 渲染**：Agent 回答支持表格、代码块、列表等格式
- **响应式布局**：适配桌面和移动端

### SSE 前端处理

```typescript
function useChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  async function sendMessage(content: string) {
    setIsStreaming(true);
    const eventSource = new EventSource('/api/chat', {
      method: 'POST',
      body: JSON.stringify({ message: content }),
    });

    eventSource.addEventListener('tool_call', (e) => {
      // 显示工具调用状态卡片
    });

    eventSource.addEventListener('answer', (e) => {
      // 流式追加 Agent 回答文字
    });

    eventSource.addEventListener('done', () => {
      setIsStreaming(false);
    });
  }
}
```

---

## 10. Docker 部署方案

### docker-compose.yml

```yaml
version: '3.8'

services:
  server:
    build:
      context: ./server
      dockerfile: Dockerfile
    ports:
      - "3000:3000"
    environment:
      - DEEPSEEK_API_KEY=${DEEPSEEK_API_KEY}
      - BACKEND_API_KEY=${BACKEND_API_KEY}
      - NODE_ENV=production
    volumes:
      - ./server/src/config/tools.yaml:/app/config/tools.yaml  # 工具配置可热更新
    restart: unless-stopped

  web:
    build:
      context: ./web
      dockerfile: Dockerfile
    ports:
      - "80:80"
    depends_on:
      - server
    restart: unless-stopped
```

### 后端 Dockerfile (server/Dockerfile)

```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
COPY src/config/tools.yaml ./config/
EXPOSE 3000
CMD ["node", "dist/main.js"]
```

### 前端 Dockerfile (web/Dockerfile)

```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
```

### nginx.conf（前端反向代理）

```nginx
server {
    listen 80;

    location / {
        root /usr/share/nginx/html;
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://server:3000;
        proxy_http_version 1.1;
        proxy_set_header Connection '';
        proxy_buffering off;           # SSE 必须关闭缓冲
        proxy_cache off;
    }
}
```

### 环境变量 (.env.example)

```env
# DeepSeek LLM
DEEPSEEK_API_KEY=sk-xxxxxxxxxxxxxxxxxxxx

# 后端业务 API 认证
BACKEND_API_KEY=your-backend-api-key-here
```

### 启动命令

```bash
# 复制环境变量并填入真实值
cp .env.example .env

# 一键启动
docker compose up -d

# 查看日志
docker compose logs -f server
```

---

## 11. 实施计划

### Phase 1：后端 Agent 核心 — 预计 2-3 天

- 项目初始化（monorepo：server + web）
- DeepSeek V3 客户端封装（OpenAI SDK，baseURL 指向 DeepSeek）
- 工具注册中心 + YAML 配置解析 + zod 校验
- HTTP 工具执行器 + API Key 认证注入
- Agent 主循环（ReAct 模式）
- Fastify Web 服务 + SSE 流式响应
- 基础错误处理与日志

### Phase 2：Web UI 前端 — 预计 2-3 天

- Vite + React + Tailwind 项目搭建
- 聊天主窗口 + 消息气泡组件
- SSE 流式接收 + 工具调用状态可视化
- 多对话管理（侧边栏 + 对话切换）
- Markdown 渲染（表格、代码块）
- 响应式适配

### Phase 3：部署与完善 — 预计 1-2 天

- Docker 镜像构建（server + web）
- docker-compose 编排 + nginx 反代
- 对话上下文管理完善
- 请求日志 & 调用链追踪
- 工具配置热重载

### Phase 4：增强功能 — 按需

- 对话历史持久化（SQLite / PostgreSQL）
- 使用统计 & Token 成本监控
- 模型切换能力（预留配置，按需启用）
- OpenAPI Spec 自动导入工具定义

---

## 12. 已确认决策


| 决策项       | 结论                                               |
| --------- | ------------------------------------------------ |
| LLM 模型    | DeepSeek V3 (`deepseek-chat`)，通过 OpenAI SDK 兼容接入 |
| 后端 API 认证 | API Key 方式，通过环境变量配置，工具层自动注入请求头                   |
| 部署形态      | Docker Compose，前后端分离容器化部署                        |
| 前端交互      | Web UI（React + Vite + Tailwind）                  |
| 后端 API 列表 | 待定，后续提供 API 文档后配置到 `tools.yaml`                  |


### 待提供

- **后端 API 文档**：提供后即可配置 `tools.yaml`，无需修改代码

