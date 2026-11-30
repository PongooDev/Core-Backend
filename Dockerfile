FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY gamedata ./gamedata

# Accounts, profiles, tokens, logs, islands and settings live here; mount a volume to keep them.
RUN mkdir /data && chown node:node /data
VOLUME /data
USER node

# 5595 TCP: HTTP, HTTPS and XMPP. 22222/udp: the game's region pings. 5060 UDP and TCP: Vivox SIP.
# 5062-5199/udp: Vivox voice (RTP and RTCP).
EXPOSE 5595/tcp 22222/udp 5060/udp 5060/tcp 5062-5199/udp

# Remote access is on so the published ports are reachable from outside the container (set a publicAddress for
# friends on the internet in the admin panel's Friends page or with --public-address).
ENTRYPOINT ["node", "src/main.js", "--data", "/data", "--remote-access"]
