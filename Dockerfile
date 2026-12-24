# 시놀로지 NAS용 이미지. PC에서 DM_ERP_nas_package.bat이 만든다. 평소 PC에서 쓰는 방식과는 관계없다.
# 앱, 접속 창구(Caddy), 백업·설치 도구를 한 이미지에 넣고, 켤 때 명령만 다르게 준다.
FROM caddy:2.11.4-alpine AS caddy

# chromium은 PDF를 만들 때, openssl은 접속 인증서를 만들 때 쓴다.
FROM node:26-alpine AS base
RUN apk add --no-cache chromium openssl font-noto-symbols

FROM node:26-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY scripts/copy-pdfjs.mjs scripts/
RUN npm ci --ignore-scripts --no-audit --no-fund && node scripts/copy-pdfjs.mjs
COPY . .
ENV NAS_BUILD=1 NEXT_PUBLIC_PASSWORD_LOGIN=on NEXT_TELEMETRY_DISABLED=1
RUN npm run build && cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/

FROM node:26-alpine AS tools
WORKDIR /tools
COPY nas/package.json nas/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund

FROM base
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 TZ=Asia/Seoul PDF_BROWSER_PATH=/usr/bin/chromium-browser XDG_DATA_HOME=/tmp XDG_CONFIG_HOME=/tmp
COPY --from=caddy /usr/bin/caddy /usr/local/bin/caddy
COPY --from=tools /tools /tools
COPY nas/Caddyfile /etc/caddy/Caddyfile
COPY nas/tools.mjs scripts/backup.mjs /tools/
COPY supabase/migrations /tools/migrations
COPY --chown=node:node --from=build /src/.next/standalone /app
WORKDIR /app
USER node
CMD ["node", "server.js"]
