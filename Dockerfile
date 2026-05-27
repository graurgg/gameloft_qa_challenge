# Official Playwright image — ships Node 20 plus pre-installed browsers and
# all required system libs. Pinned to match the @playwright/test version in
# package.json so the runtime and library agree.
FROM mcr.microsoft.com/playwright:v1.60.0-jammy

WORKDIR /app

# Install deps first to leverage Docker's layer cache when only source changes.
COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund

COPY . .

# The wrapper SPA + Playwright HTML report.
EXPOSE 3000

ENV PORT=3000 \
    NODE_ENV=production

# Boot the Express wrapper. Reviewers can also `docker run ... npx playwright test`
# to bypass the wrapper and run the suite headlessly.
CMD ["npx", "tsx", "server/index.ts"]
