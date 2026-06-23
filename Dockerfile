FROM node:20-alpine

WORKDIR /app

# Install production deps first for better layer caching.
COPY package.json package-lock.json* ./
RUN npm install --omit=dev

COPY server.js ./
COPY public ./public

ENV PORT=3000
# Set BASE_PATH=/muthur at run time if the proxy forwards the prefix unchanged.
# Leave unset if the proxy strips /muthur before forwarding.
EXPOSE 3000

CMD ["node", "server.js"]
