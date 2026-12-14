FROM node:24-bookworm-slim AS build
WORKDIR /app
ARG NEXT_PUBLIC_BRAND_LEGAL_NAME=""
ARG NEXT_PUBLIC_BRAND_ADDRESS=""
ARG NEXT_PUBLIC_BRAND_PHONE=""
ARG NEXT_PUBLIC_BRAND_TAX_ID=""
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_BRAND_LEGAL_NAME=$NEXT_PUBLIC_BRAND_LEGAL_NAME \
    NEXT_PUBLIC_BRAND_ADDRESS=$NEXT_PUBLIC_BRAND_ADDRESS \
    NEXT_PUBLIC_BRAND_PHONE=$NEXT_PUBLIC_BRAND_PHONE \
    NEXT_PUBLIC_BRAND_TAX_ID=$NEXT_PUBLIC_BRAND_TAX_ID
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev && npm cache clean --force

FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-client ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app /app
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health?mode=live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "node scripts/migrate-estate-postgres.mjs --if-uninitialized && exec npm start -- --hostname 0.0.0.0"]
