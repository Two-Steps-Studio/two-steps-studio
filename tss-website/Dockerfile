# Production image of the website: Next.js standalone server on Node 22.
# Build: docker build -t tss-website --build-arg NEXT_PUBLIC_SUPABASE_URL=... .
# Run:   docker run -p 3000:3000 --env-file .env.production tss-website
# NEXT_PUBLIC_* values are inlined into the browser bundle at build time,
# so they are build args; server-only secrets are passed at run time.

FROM node:22-slim AS deps
WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package.json package-lock.json ./
# --ignore-scripts: no dependency needs an install script to build or run
# the site (sharp and SWC ship prebuilt binaries), and it skips the
# downloads (PhantomJS) entirely.
RUN npm ci --no-audit --no-fund --ignore-scripts

# TZ: dates the server prints (posts, comments, the Journal) are Polish time.
# Without it they were UTC, one or two hours behind.
FROM node:22-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 TZ=Europe/Warsaw
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_POSTHOG_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_POSTHOG_KEY=$NEXT_PUBLIC_POSTHOG_KEY
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    TZ=Europe/Warsaw \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# Last, so a new commit doesn't invalidate the layers above.
ARG TSS_COMMIT
ENV TSS_COMMIT=$TSS_COMMIT
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
