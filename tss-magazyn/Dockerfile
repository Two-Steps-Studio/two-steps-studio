# Magazyn on Node 22. The server runs its TypeScript directly and uses only
# what comes with Node, so the image has no node_modules at all.
FROM node:22-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --ignore-scripts
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production TZ=Europe/Warsaw PORT=3020 DATA_DIR=/data WEB_DIR=/app/dist
COPY package.json ./
COPY server ./server
COPY shared ./shared
COPY --from=web /app/dist ./dist
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 3020
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:3020/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--disable-warning=ExperimentalWarning", "--max-old-space-size=192", "server/main.ts"]
