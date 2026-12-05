# Construction du client puis image d’exécution
FROM node:20-alpine AS client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm install
COPY client/ ./
RUN npm run build

FROM node:20-alpine
# Fournit pg_dump et pg_restore pour les sauvegardes natives PostgreSQL.
RUN apk add --no-cache postgresql18-client
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY database/ database/
COPY server/ server/
COPY scripts/ scripts/
COPY --from=client /app/client/dist client/dist
ENV NODE_ENV=production PORT=3000 PGHOST=postgres PGPORT=5432 PGUSER=school_manager PGDATABASE=school_manager PG_POOL_MAX=10
VOLUME ["/app/uploads"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:3000/api/health || exit 1
CMD ["sh","-c","node database/init.pg.js && node server/index.js"]
