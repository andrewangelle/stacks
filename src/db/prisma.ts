import type { Scalars } from '@prisma/orm-postgres/components/runtime';
import type { SqlMiddleware } from '@prisma/orm-postgres/family-runtime';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract, Models } from '~/generated/prisma/contract.d';
import contractJson from '~/generated/prisma/contract.json' with {
  type: 'json',
};

export type Activity = Scalars<Models.public_Activity>;
export type Checklist = Scalars<Models.public_Checklist>;
export type ChecklistItem = Scalars<Models.public_ChecklistItem>;

const logQueries: SqlMiddleware = {
  name: 'log-queries',
  familyId: 'sql',
  async beforeEncode(plan) {
    console.log(plan.sql);
  },
};

function createDb() {
  const databaseUrl = process.env.DATABASE_URL;

  if (typeof databaseUrl !== 'string' || databaseUrl.length === 0) {
    throw new Error(
      'DATABASE_URL must be set to use Prisma (copy .env.example to .env for local dev).',
    );
  }

  return postgres({
    contract: contractFromJson<Contract>(contractJson),
    url: databaseUrl,
    transactionOptions: { timeout: 5000 },
    middleware: process.env.NODE_ENV === 'development' ? [logQueries] : [],
  });
}

declare global {
  var prismaDb: ReturnType<typeof createDb> | undefined;
}

export const db = globalThis.prismaDb ?? createDb();

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

if (process.env.NODE_ENV !== 'production') {
  globalThis.prismaDb = db;
}
