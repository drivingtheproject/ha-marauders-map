# Home Assistant add-on, or plain Docker:
#   docker build -t marauder marauder/ && docker run -d -p 8099:8099 -v marauder-data:/data marauder
ARG BUILD_FROM=node:22-alpine
FROM ${BUILD_FROM}
RUN command -v node >/dev/null || apk add --no-cache nodejs
WORKDIR /opt/marauder
COPY server/ server/
COPY app/ app/
ENV DATA_DIR=/data PORT=8099
EXPOSE 8099
CMD ["node", "/opt/marauder/server/server.js"]
