# ---- Stage 1: install production dependencies ----
FROM node:22-alpine AS deps
WORKDIR /app
# Copy only package.json + package-lock.json first so this layer is cached until dependencies change.
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# ---- Stage 2: small runtime image ----
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package*.json ./
COPY src ./src
COPY scripts ./scripts
# The official node image ships a non-root user called "node".
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:3000/health || exit 1
CMD ["node", "src/server.js"]
