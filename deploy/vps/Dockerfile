FROM node:24-bookworm-slim AS builder
WORKDIR /repo
RUN npm install --global pnpm@12.18.0
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY apps/deposit/package.json apps/deposit/
RUN pnpm install --frozen-lockfile
COPY apps ./apps
ENV BUILD_STANDALONE=1
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @inquest/deposit build

FROM node:24-bookworm-slim
ENV NODE_ENV=production
ENV PORT=3417
ENV HOSTNAME=0.0.0.0
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=builder /repo/apps/deposit/.next/standalone ./
COPY --from=builder /repo/apps/deposit/.next/static ./apps/deposit/.next/static
COPY --from=builder /repo/apps/deposit/public ./apps/deposit/public
USER node
EXPOSE 3417
CMD ["node", "apps/deposit/server.js"]
