# syntax=docker/dockerfile:1

# Stage 1: build the client (Vite SPA)
FROM node:26-slim AS client-build
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Stage 2: build the server (tsc)
FROM node:26-slim AS server-build
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/ ./
RUN npm run build

# Stage 3: runtime with production dependencies only
FROM node:26-slim AS runtime
ENV NODE_ENV=production \
    PORT=2567
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=server-build /app/server/dist ./dist
COPY --from=client-build /app/client/dist /app/client/dist
USER node
EXPOSE 2567
# Exec form: node is PID 1 and receives SIGTERM (Colyseus graceful shutdown).
CMD ["node", "dist/index.js"]
