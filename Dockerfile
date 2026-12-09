FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
ENV MONGOMS_DISABLE_POSTINSTALL=1
RUN npm ci
COPY . .
RUN node export.mjs && npm run build && npm prune --omit=dev
FROM node:22-bookworm-slim
WORKDIR /app
ENV HOST=0.0.0.0 PORT=4173 NODE_ENV=production
COPY --from=build --chown=node:node /app /app
USER node
EXPOSE 4173
CMD ["npm","start"]
