FROM node:20-bookworm-slim
WORKDIR /app

COPY package.json package-lock.json* ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/core/package.json packages/core/
RUN npm install --include=dev --no-audit --no-fund

COPY . .
RUN npm run build:web

ENV NODE_ENV=production PORT=3000
EXPOSE 3000
CMD ["npm", "run", "start:all"]
