FROM node:24.14.0-bookworm-slim AS build
WORKDIR /site
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run typecheck && npm test && npm run build
FROM nginx:1.29.6-alpine
COPY --from=build /site/dist /usr/share/nginx/html
