# Step 1: Build the React Frontend
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Step 2: Set up the Production Server
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Upgrade OS packages to fix vulnerabilities (including openssl)
RUN apk update && apk upgrade --no-cache && \
    apk add --no-cache chromium nss freetype harfbuzz ca-certificates ttf-freefont

ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

COPY package*.json ./
RUN npm install --omit=dev
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server ./server

# Create database folder and set permissions
RUN mkdir -p /app/db && chown -R node:node /app

USER node
EXPOSE 3001
ENV PORT=3001
ENV DATABASE_PATH=/app/db/enomai_aio.db

CMD ["node", "server/server.js"]
