FROM node:22-bookworm-slim

# @napi-rs/canvas renders images fine without this (drawImage doesn't need
# it), but text rendering (fillText/measureText) goes through fontconfig on
# Linux to resolve font families -- "-slim" strips fontconfig out to save
# space, so GlobalFonts.registerFromPath()/ctx.font never actually find a
# usable font and every fillText call silently draws nothing. Profile cards
# came out with backgrounds/avatars/badges but zero text.
RUN apt-get update && apt-get install -y --no-install-recommends fontconfig fonts-noto-color-emoji tzdata \
    && rm -rf /var/lib/apt/lists/*

# /event_create reads "25.12.2026 18:00" as local time and the bot prints
# dates with toLocaleString('pl-PL') - in a UTC container both were off by
# 1-2 h for everyone on the server.
ENV TZ=Europe/Warsaw

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

CMD ["node", "index.js"]
