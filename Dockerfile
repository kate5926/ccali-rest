FROM node:22-bookworm-slim

WORKDIR /app
ENV TZ=America/Lima

COPY package*.json ./
RUN npm ci

COPY . .
# VITE_OCULTAR_DEMO=1 oculta las "cuentas de prueba" en la pantalla de ingreso
ARG VITE_OCULTAR_DEMO=0
ENV VITE_OCULTAR_DEMO=$VITE_OCULTAR_DEMO
RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/app/data
VOLUME ["/app/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:3000/api/salud').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.js"]
