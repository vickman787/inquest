ARG APP=deposit
FROM node:24-bookworm-slim AS builder
ARG APP
WORKDIR /repo
RUN npm install --global pnpm@12.18.0
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY apps/deposit/package.json apps/deposit/
COPY apps/panel/package.json apps/panel/
COPY packages ./packages
RUN pnpm install --frozen-lockfile
COPY apps ./apps
ENV BUILD_STANDALONE=1
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @inquest/$APP build

FROM node:24-bookworm-slim
ARG APP
ENV NODE_ENV=production
ENV APP=${APP}
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=builder /repo/apps/$APP/.next/standalone ./
COPY --from=builder /repo/apps/$APP/.next/static ./apps/$APP/.next/static
COPY --from=builder /repo/apps/$APP/public ./apps/$APP/public
USER node
EXPOSE 3000
CMD node apps/$APP/server.js
