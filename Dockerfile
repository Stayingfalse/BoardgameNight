FROM node:22-alpine
WORKDIR /app
COPY *.js *.html ./
COPY assets ./assets
COPY play ./play
RUN mkdir /data && chown node:node /data
USER node
ENV DATA_DIR=/data PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "server.js"]
