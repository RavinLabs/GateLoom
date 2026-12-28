/** Test fixtures only — realistic misconfigured config sets used by the automated test suite. Not user-facing demo data. */
import type { ScannedFileInput } from './types.js';

export interface DemoPreset {
  id: string;
  name: string;
  tagline: string;
  files: ScannedFileInput[];
}

export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: 'cross-file-secret-leak',
    name: 'CI Secret → Dockerfile Layer Leak',
    tagline: 'Shows CF-001 (build-arg secret → ARG/ENV), CF-002 (write-all + root image), manual_review digest/SHA rules, and a dev override context exception.',
    files: [
      {
        path: '.github/workflows/build-and-push.yml',
        kind: 'workflow',
        content: `name: Build and Push Image
on:
  pull_request_target:
    branches: [main]

permissions: write-all

jobs:
  docker:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout PR head
        uses: actions/checkout@v4
        with:
          ref: \${{ github.event.pull_request.head.sha }}

      - name: Build and push image
        uses: docker/build-push-action@v5
        with:
          context: .
          push: true
          tags: ghcr.io/example/api:latest
          build-args: |
            NPM_TOKEN=\${{ secrets.NPM_TOKEN }}
`,
      },
      {
        path: 'Dockerfile',
        kind: 'dockerfile',
        content: `FROM node:latest
WORKDIR /app
ARG NPM_TOKEN
ENV NPM_TOKEN=$NPM_TOKEN
COPY package*.json ./
RUN npm ci
COPY . .
RUN chmod -R 777 /app
CMD ["node", "dist/server.js"]
`,
      },
      {
        path: 'docker-compose.dev.yml',
        kind: 'compose',
        content: `services:
  db:
    image: postgres:16-alpine
    ports:
      - "127.0.0.1:5432:5432"
`,
      },
    ],
  },
  {
    id: 'injection-and-public-db',
    name: 'Script Injection + Public DB Port',
    tagline: 'Shows CF-003 (untrusted event expression in run:), CF-002, and DC-004 public Postgres exposure.',
    files: [
      {
        path: '.github/workflows/release.yml',
        kind: 'workflow',
        content: `name: Release Container
on:
  issues:
    types: [opened]

jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - name: Log issue title
        run: echo "Building for \${{ github.event.issue.title }}"
      - name: Build image
        run: docker build --build-arg API_SECRET=\${{ secrets.API_SECRET }} -t app:prod .
`,
      },
      {
        path: 'Dockerfile',
        kind: 'dockerfile',
        content: `FROM python:3.12-slim
WORKDIR /srv
ARG API_SECRET
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["python", "app.py"]
`,
      },
      {
        path: 'docker-compose.yml',
        kind: 'compose',
        content: `services:
  postgres:
    image: postgres:16
    privileged: true
    ports:
      - "5432:5432"
`,
      },
    ],
  },
];
