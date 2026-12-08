FROM node:22-slim
WORKDIR /app
COPY package.json ./
COPY server.js db.js importer.js ./
COPY public ./public
ENV NODE_ENV=production \
    DB_PATH=/data/docs.db
# Mount a persistent volume at /data so the database survives restarts and redeploys.
EXPOSE 3000
CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
