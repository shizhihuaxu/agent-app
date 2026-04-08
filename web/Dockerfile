FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
ENV CI=true \
    npm_config_audit=false \
    npm_config_fund=false
RUN npm install -g npm@10.9.2 && npm ci

COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
