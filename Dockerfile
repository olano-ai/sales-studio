# The standalone Sales Studio server: a Node.js process, a SQLite file and a
# folder of uploads. See docs/self-hosting.md.
#
#   docker build -t sales-studio .
#   docker run -d --name sales-studio -p 3000:3000 -v sales-studio-data:/data sales-studio

FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build:standalone

FROM node:22-bookworm-slim
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    SALES_STUDIO_DATA_DIR=/data
WORKDIR /app
# The build output carries its own node_modules: only what the server needs.
COPY --from=build /app/dist/standalone ./dist/standalone
COPY --from=build /app/standalone/start.mjs /app/standalone/admin.mjs ./standalone/
# Everything the server keeps lives in /data. It runs as the unprivileged
# "node" user (uid 1000), which owns that directory and nothing else.
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "standalone/start.mjs"]
