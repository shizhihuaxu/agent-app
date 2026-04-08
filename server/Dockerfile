FROM node:20-alpine AS builder
WORKDIR /app
# better-sqlite3 等原生模块在 Alpine 上可能需要本地编译
RUN apk add --no-cache python3 make g++
COPY package*.json ./
ENV CI=true \
    npm_config_audit=false \
    npm_config_fund=false
# 规避部分 npm 在 Alpine 上 “Exit handler never called” 的已知问题
RUN npm install -g npm@10.9.2 && npm ci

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
