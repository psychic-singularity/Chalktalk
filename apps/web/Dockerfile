FROM node:22.20.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/package.json
RUN npm ci
COPY apps/web ./apps/web
COPY fixtures ./fixtures
# Next rewrites are compiled at build time. No host URL or secrets enter this build.
ENV API_INTERNAL_BASE_URL=http://api:8000 NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22.20.0-bookworm-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 API_INTERNAL_BASE_URL=http://api:8000
WORKDIR /app/apps/web
COPY --from=build --chown=node:node /app /app
USER node
EXPOSE 3000
CMD ["node", "../../node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
