# Multi-stage Dockerfile for API Server & Judge Worker
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json tsconfig.json ./
RUN npm ci
COPY src ./src
COPY scripts ./scripts
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
# docker-cli enables the judge worker to spawn sibling ephemeral sandbox containers
RUN apk add --no-cache docker-cli
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
COPY sandbox ./sandbox
COPY db ./db

CMD ["node", "dist/src/server.js"]
