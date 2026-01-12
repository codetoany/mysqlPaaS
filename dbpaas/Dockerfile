# 构建阶段
FROM node:20-alpine AS builder

# 安装 pnpm
RUN npm install -g pnpm

WORKDIR /app

# 复制依赖文件
COPY package.json pnpm-lock.yaml ./

# 配置国内镜像源并安装依赖 (挂载 pnpm 下缓存)
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    npm config set registry https://registry.npmmirror.com/ && \
    pnpm config set registry https://registry.npmmirror.com/ && \
    pnpm install

# 复制源代码
COPY . .

# 构建项目
RUN head -n 20 src/pages/InstanceDetail.tsx
RUN pnpm run build

# 运行阶段
FROM nginx:alpine

# 从构建阶段复制打包后的文件到 nginx 目录
COPY --from=builder /app/dist/static /usr/share/nginx/html

# nginx 配置
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
