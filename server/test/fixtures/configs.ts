import type { ScannedFileInput } from '../../src/types.js';

/** Shared insecure/safe config fixtures for scanner + patcher tests. Test inputs only — never shipped data. */

export const INSECURE_WORKFLOW = `name: ci
on: [push]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: echo building
`;

export const WRITE_ALL_WORKFLOW = `name: ci
permissions: write-all
on: [push]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - run: echo hi
`;

export const SECRET_BUILD_ARG_WORKFLOW = `name: ci
permissions:
  contents: read
on: [push]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: docker/build-push-action@0123456789abcdef0123456789abcdef01234567
        with:
          build-args: |
            NPM_TOKEN=\${{ secrets.NPM_TOKEN }}
`;

export const SECURE_WORKFLOW = `name: ci
permissions:
  contents: read
on: [push]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@0123456789abcdef0123456789abcdef01234567
      - run: echo building
`;

export const INSECURE_DOCKERFILE = `FROM node
ARG NPM_TOKEN
ENV NPM_TOKEN=\${NPM_TOKEN}
RUN chmod 777 /app
CMD ["node", "index.js"]
`;

export const SECRET_PROMOTING_DOCKERFILE = `FROM node:22-alpine
ARG NPM_TOKEN
ENV NPM_TOKEN=\${NPM_TOKEN}
USER node
CMD ["node", "index.js"]
`;

export const SECURE_DOCKERFILE = `FROM node:22-alpine
USER node
HEALTHCHECK CMD true
CMD ["node", "index.js"]
`;

export const INSECURE_COMPOSE = `services:
  app:
    build: .
    privileged: true
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
    ports:
      - "5432:5432"
`;

export const LOCALHOST_DEV_COMPOSE = `services:
  db:
    image: postgres:16
    ports:
      - "127.0.0.1:5432:5432"
`;

export const SECURE_COMPOSE = `services:
  app:
    build: .
    security_opt:
      - no-new-privileges:true
    ports:
      - "127.0.0.1:8080:8080"
`;

export function fileInput(pathName: string, content: string): ScannedFileInput {
  return { path: pathName, content };
}

export const CROSS_FILE_LEAK_FILES: ScannedFileInput[] = [
  fileInput('.github/workflows/build.yml', SECRET_BUILD_ARG_WORKFLOW),
  fileInput('Dockerfile', SECRET_PROMOTING_DOCKERFILE),
];
