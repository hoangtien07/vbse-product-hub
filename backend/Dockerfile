FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY scripts ./scripts
ENV NODE_ENV=production PORT=3000 DB_FILE=/data/producthub.db STORAGE_DIR=/data/files STATIC_DIR=/app/site AUTH_MODE=oidc COOKIE_SECURE=true
# Giao diện: mount hoặc COPY thư mục site vào /app/site (index.html + assets)
VOLUME /data
EXPOSE 3000
USER node
CMD ["node", "--disable-warning=ExperimentalWarning", "src/server.js"]
