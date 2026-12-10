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
RUN npm run build

FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-client ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app /app
USER node
CMD ["npm", "start", "--", "--hostname", "0.0.0.0"]
