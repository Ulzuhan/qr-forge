# React assets are built separately; the runtime contains Go and CA certificates.

FROM node:26-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214 AS assets
WORKDIR /app
# Playwright es dependencia de desarrollo y su instalación baja navegadores.
# Aquí no se usan y no deben aparecer ni en esta capa intermedia.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package*.json ./
# `npm ci` completo: vite, Tailwind y PostCSS son dependencias de desarrollo, y
# sin ellas no hay nada que compilar. Nada de esto llega al runtime.
RUN npm ci
COPY vite.config.mts postcss.config.mjs ./
COPY web ./web
COPY public ./public
RUN npx vite build

FROM golang:1.27.5-bookworm@sha256:d545147393d9f53226bb60624f0f53a6173493c9d3eb456ec800e15b9152036e AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd ./cmd
COPY internal ./internal
# Los assets vienen de la etapa anterior y NUNCA del host: `internal/web/dist`
# está en .dockerignore para que un `vite build` local no decida qué se embebe.
COPY --from=assets /app/internal/web/dist ./internal/web/dist
# CGO fuera: el driver de SQLite es Go puro (modernc.org/sqlite), así que el
# binario sale estático y no hay que arrastrar toolchain de C al runtime.
# -trimpath deja las rutas de compilación fuera, que es lo que permite
# reconstruirlo igual desde otro directorio.
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/qrforge ./cmd/qrforge

# Conserva el usuario y los permisos de los volúmenes existentes. El binario
# estático y su sonda no necesitan gestor de paquetes, shell ni BusyBox.
RUN mkdir -p /rootfs/etc /rootfs/data /rootfs/home/qrforge /rootfs/tmp \
 && printf 'qrforge:x:10001:10001:QR-Forge:/home/qrforge:/sbin/nologin\n' > /rootfs/etc/passwd \
 && printf 'qrforge:x:10001:\n' > /rootfs/etc/group \
 && chown 10001:10001 /rootfs/data /rootfs/home/qrforge \
 && chmod 0700 /rootfs/data && chmod 1777 /rootfs/tmp

FROM scratch AS runtime
ENV PATH=/usr/local/bin HOSTNAME=0.0.0.0 PORT=3459 QRFORGE_DB_PATH=/data/qrforge.db
COPY --from=build /rootfs/ /
# TLS para el proveedor de identidad.
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=build /out/qrforge /usr/local/bin/qrforge
USER qrforge
EXPOSE 3459
VOLUME ["/data"]

# La sonda va dentro del binario porque aquí no hay node con el que preguntar.
# Pega a /api/health y NO a un QR real: visitar un código registraría un escaneo
# cada treinta segundos y ensuciaría las estadísticas de alguien.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["qrforge", "health"]

# Sin ExecStartPre ni entrypoint de Node: el binario inicializa la base él mismo.
CMD ["qrforge"]
