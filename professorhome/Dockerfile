# Home Assistant add-on, or plain Docker:
#   docker build -t professorhome professorhome/ && docker run -d -p 8099:8099 -v professorhome-data:/data professorhome
# Node 22.5+ has SQLite built in (node:sqlite), used for the data (server/db.js)
ARG BUILD_FROM=node:22-alpine
FROM ${BUILD_FROM}
RUN (command -v node >/dev/null || apk add --no-cache nodejs) && apk add --no-cache openssl
WORKDIR /opt/professorhome
COPY server/ server/
COPY app/ app/
ENV DATA_DIR=/data PORT=8099
EXPOSE 8099 8443
CMD ["node", "/opt/professorhome/server/server.js"]
