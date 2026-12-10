# Node 22 (Active LTS), not the 25 Dependabot proposed in #37 — 25 is a
# non-LTS "Current" release with no long-term support window, while 22 is
# the actual minimum this app's dependencies need: isomorphic-dompurify
# 3.22+ (see its "engines" field) dropped Node 20 support entirely,
# requiring ^22.22.2 at minimum.
#
# Pinned to a digest instead of the mutable `22-alpine` tag so a rebuild
# always gets the exact same base image (supply-chain reproducibility) —
# kept in sync going forward via Dependabot's docker ecosystem (see
# .github/dependabot.yml). Bump both the tag comment and the digest
# together when Dependabot opens a PR for this.
FROM node:26-alpine@sha256:c6ad9e9c1d80f6eb607c26b4b0a132ff7a2344fad1c78ea3baa2a7d4c8de6d94 AS base

# Dependencies
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY frontend/package.json ./package.json
RUN npm install --legacy-peer-deps

# Build
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY frontend/ .
ENV NODE_ENV=production
# Next.js inlines NEXT_PUBLIC_* vars into the client bundle at build time, not
# runtime — a plain docker-compose/Helm env var arriving after this point is
# too late, so it must come in as a build ARG here instead.
ARG NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
ENV NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=$NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
# Next's deploymentId (#613): the build is stamped with the commit, so a tab
# left open across a deploy sends its old id with every navigation and Server
# Action, and Next reloads the page instead of running it against a build that
# can't decrypt its bound arguments. Static files also get ?dpl=<sha>. The
# config is baked into the standalone output, so the runner needs nothing.
ARG GIT_SHA=unknown
ENV NEXT_DEPLOYMENT_ID=$GIT_SHA
RUN npx prisma generate
# A fixed Server Actions key (#613): Next otherwise makes a new random key per
# build, so a tab left open across a deploy sends bound arguments the new build
# can't decrypt (a 500 instead of the action). CI derives the key from an
# existing repo secret and hands it in as a BuildKit secret, so it never lands
# in an image layer or the build history. Without it (local builds, PRs that
# get no secrets) the file is missing and Next makes its own random key.
RUN --mount=type=secret,id=server_actions_key \
    if [ -s /run/secrets/server_actions_key ]; then \
      export NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="$(cat /run/secrets/server_actions_key)"; \
    fi; \
    npm run build

# Runner
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Install prisma CLI v7 locally (NOT globally) for running migrations at
# startup — must match the @prisma/client/prisma versions pinned in
# package.json (7.9.1), since a mismatched CLI/client major version is
# exactly the kind of drift Prisma warns against.
#
# A global `npm install -g` (Prisma 6's approach here) breaks in Prisma 7:
# prisma.config.ts does `import { defineConfig } from "prisma/config"`, and
# when the CLI loads that file, Node resolves that bare specifier relative
# to prisma.config.ts's own location (/app), not the CLI's install
# location — a global install never lands on /app's module resolution path,
# so the config load fails with "Cannot find module 'prisma/config'". A
# plain local install puts `prisma` in /app/node_modules, which both fixes
# that resolution and is what `npx prisma migrate deploy` in entrypoint.sh
# picks up automatically (npx checks ./node_modules/.bin first).
RUN npm install prisma@7.9.1 --no-save

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
# Prisma 7 moved the datasource URL out of schema.prisma and into
# prisma.config.ts (see that file's own comments) — entrypoint.sh's
# `prisma migrate deploy` needs this file present at /app (the CLI resolves
# the schema/migrations paths relative to it) or it fails to load any config.
COPY --from=builder --chown=nextjs:nodejs /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder --chown=nextjs:nodejs /app/entrypoint.sh ./entrypoint.sh

RUN chmod +x /app/entrypoint.sh

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
# The commit this image was built from, reported by /api/health so anyone can
# see which version production actually runs (curl goodtribes.org/api/health).
# Set by docker-image.yml; last in the file so it never busts the layer cache.
ARG GIT_SHA=unknown
ENV APP_VERSION=$GIT_SHA

CMD ["/bin/sh", "/app/entrypoint.sh"]
