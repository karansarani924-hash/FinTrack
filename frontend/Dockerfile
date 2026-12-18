FROM node:24-bookworm-slim
WORKDIR /srv
COPY package*.json .
RUN npm ci
COPY . .
ARG API_URL=http://api:8000
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && chown -R node:node .next
USER node
CMD ["npm","start"]