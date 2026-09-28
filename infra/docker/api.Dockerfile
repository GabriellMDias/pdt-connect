FROM node:20

# Instala cliente PostgreSQL 16 (pg_dump 16)
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
      wget gnupg lsb-release ca-certificates \
      fonts-liberation libasound2 libatk-bridge2.0-0 libatk1.0-0 \
      libc6 libcairo2 libcups2 libdbus-1-3 libdrm2 libexpat1 \
      libfontconfig1 libgbm1 libglib2.0-0 libgtk-3-0 libnspr4 libnss3 \
      libpango-1.0-0 libpangocairo-1.0-0 libstdc++6 libx11-6 \
      libx11-xcb1 libxcb1 libxcomposite1 libxdamage1 libxext6 \
      libxfixes3 libxrandr2 libxshmfence1 xdg-utils && \
    echo "deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list && \
    wget --quiet -O - https://www.postgresql.org/media/keys/ACCC4CF8.asc | gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg && \
    apt-get update && \
    apt-get install -y --no-install-recommends postgresql-client-16 && \
    rm -rf /var/lib/apt/lists/*

# A API roda como root nesta imagem. O Chromium precisa deste modo explícito;
# a instalação das bibliotecas acima continua obrigatória para o processo iniciar.
ENV REPORT_PDF_DISABLE_SANDBOX=true

# Diretorio raiz do monorepo
WORKDIR /usr/src/app

# Copia manifests primeiro para melhorar cache das dependencias
COPY package.json ./package.json
COPY apps/api/package*.json ./apps/api/
COPY apps/web/package*.json ./apps/web/
COPY apps/api/prisma/schema.prisma ./apps/api/prisma/schema.prisma
COPY apps/api/prisma/data-dictionary-generator.cjs ./apps/api/prisma/data-dictionary-generator.cjs

# Instala dependencias dos dois projetos usados em producao
RUN npm ci --prefix apps/api && npm ci --prefix apps/web

# Copia codigo fonte do backend e frontend
COPY apps/api ./apps/api
COPY apps/web ./apps/web

# Gera Prisma Client e builda os projetos. O monorepo pode ultrapassar o heap
# padrão do Node durante a compilação; o limite maior é aplicado somente ao build.
RUN NODE_OPTIONS=--max-old-space-size=4096 npm run build --prefix apps/api
RUN NODE_OPTIONS=--max-old-space-size=4096 npm run build --prefix apps/web

# Backend roda a partir de apps/api
WORKDIR /usr/src/app/apps/api

EXPOSE 4495
CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed && npm run start:prod"]
