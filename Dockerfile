# The standalone Node server (design 5.9). The image holds only the bundled server: no source, no
# node_modules (node:sqlite is built in) and no development dependencies.
# The base is node:22-alpine, pinned by digest (`docker buildx imagetools inspect node:22-alpine`).

FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS build
WORKDIR /src
COPY package.json package-lock.json ./
# no install scripts: the bundle needs only esbuild, which ships its binary as a package
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build:node

FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a
WORKDIR /app
COPY --from=build /src/dist/server.mjs ./server.mjs
# the volume's mount point belongs to the user the server runs as, so a new named volume does too
RUN mkdir /data && chown node:node /data
USER node
ENV DATA_DIR=/data PORT=8080 NODE_ENV=production
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||8080)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
# node:sqlite is still flagged experimental on Node 22; that notice is the only warning it prints
CMD ["node", "--disable-warning=ExperimentalWarning", "server.mjs"]
