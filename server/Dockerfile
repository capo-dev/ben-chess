FROM node:20-slim

WORKDIR /app

# Install stockfish system binary (reliable fallback, npm package attempted first)
RUN apt-get update && apt-get install -y --no-install-recommends stockfish && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

EXPOSE 3001

CMD ["node", "src/index.js"]
