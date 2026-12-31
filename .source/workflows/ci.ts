import { existsSync } from 'node:fs';
import { join } from 'node:path';

import {
  action,
  artifact,
  defineWorkflow,
  manual,
  pullRequest,
  setup,
} from '@tanstack-source/ci';

const SHARDS = [1, 2, 3];

const TARGETS = {
  chromium: { script: 'test', browsers: ['chromium'] },
  all: {
    script: 'test:all',
    browsers: ['chromium', 'firefox', 'webkit', 'msedge', 'chrome'],
  },
  firefox: { script: 'test:firefox', browsers: ['firefox'] },
  webkit: { script: 'test:webkit', browsers: ['webkit'] },
  'mobile:chrome': { script: 'test:mobile:chrome', browsers: ['chromium'] },
  'mobile:safari': { script: 'test:mobile:safari', browsers: ['webkit'] },
  edge: { script: 'test:edge', browsers: ['msedge'] },
  chrome: { script: 'test:chrome', browsers: ['chrome'] },
};

// `inputs.browser` is empty on pull request runs.
function resolveTarget(browser: unknown) {
  const name = String(browser || 'chromium');

  if (!Object.hasOwn(TARGETS, name)) {
    throw new Error(`Unknown browser target: ${name}`);
  }

  return TARGETS[name as keyof typeof TARGETS];
}

// `src ci run` starts no services, so local runs fall back to Docker Compose.
function resolveDatabaseUrl(trust: string) {
  return trust === 'local' ? '' : 'postgresql://test:test@db:5432/test';
}

function hasBlobReports(workspace: string) {
  return existsSync(join(workspace, 'all-blob-reports'));
}

export default defineWorkflow('ci', {
  on: [
    pullRequest({ branches: ['main'] }),
    manual({
      inputs: {
        browser: {
          type: 'choice',
          options: [
            'chromium',
            'all',
            'firefox',
            'webkit',
            'mobile:chrome',
            'mobile:safari',
            'edge',
            'chrome',
          ],
          description: 'Playwright target to run',
          default: 'chromium',
        },
      },
    }),
  ],
  cancelOlderRuns: false,
})
  .job('test', {
    image: 'browser',
    size: 'medium',
    checkout: { depth: 0 },
    matrix: { shard: SHARDS },
    services: {
      db: {
        image: 'postgres:17-alpine',
        env: {
          POSTGRES_USER: 'test',
          POSTGRES_PASSWORD: 'test',
          POSTGRES_DB: 'test',
        },
        ports: [5432],
      },
    },
    egress: [
      'nodejs.org',
      'registry.npmjs.org',
      'binaries.prisma.sh',
      'cdn.playwright.dev',
      'playwright.download.prss.microsoft.com',
      'storage.googleapis.com',
    ],
    steps: [
      {
        name: 'Register the blob report upload',
        do: (ctx) => {
          ctx.afterJob(
            (after) =>
              artifact({
                name: `blob-report-${ctx.matrix.shard}`,
                paths: ['blob-report'],
                retentionDays: 1,
              }).do(after),
            { name: 'Upload blob report', always: true },
          );
        },
      },
      setup.node(),
      setup.pnpm(),
      { name: 'Install dependencies', run: 'pnpm install --frozen-lockfile' },
      {
        name: 'Generate Prisma schema',
        run: 'pnpm db:generate',
        env: { DATABASE_URL: 'postgresql://ci:ci@localhost:5432/ci' },
      },
      { name: 'Lint check', run: 'pnpm lint:check' },
      { name: 'Type check', run: 'pnpm test:types' },
      {
        name: 'Install Playwright Browsers',
        do: (ctx) =>
          ctx.sh`pnpm exec playwright install ${resolveTarget(ctx.inputs.browser).browsers}`,
      },
      {
        name: 'Run Playwright tests',
        do: (ctx) =>
          ctx.sh`CI=true E2E_DATABASE_URL=${resolveDatabaseUrl(ctx.trust)} pnpm ${resolveTarget(ctx.inputs.browser).script} --shard=${ctx.matrix.shard}/${SHARDS.length}`,
      },
    ],
  })
  .job('merge-reports', {
    needs: ['test'],
    when: 'always',
    image: 'browser',
    size: 'medium',
    egress: ['registry.npmjs.org', 'nodejs.org'],
    steps: [
      setup.node(),
      setup.pnpm(),
      { name: 'Install dependencies', run: 'pnpm install --frozen-lockfile' },
      action(
        // v5
        'actions/download-artifact@634f93cb2916e3fdff6788551b99b062d0335ce0',
        {
          name: 'Download blob reports',
          id: 'download',
          with: {
            path: 'all-blob-reports',
            pattern: 'blob-report-*',
            'merge-multiple': true,
          },
          continueOnError: true,
        },
      ),
      {
        name: 'Merge into HTML report',
        if: (ctx) => hasBlobReports(ctx.workspace),
        run: 'pnpm exec playwright merge-reports --reporter html ./all-blob-reports',
      },
      {
        ...artifact({
          name: 'html-report',
          paths: ['playwright-report'],
          retentionDays: 14,
        }),
        if: (ctx) => hasBlobReports(ctx.workspace),
      },
    ],
  });
