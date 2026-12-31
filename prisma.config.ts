import 'dotenv/config';
import { defineConfig } from '@prisma/orm-postgres/config';
import { definePrismaConfig } from 'prisma/config';

export default definePrismaConfig({
  orm: defineConfig({
    contract: 'prisma/contract.prisma',
    output: 'src/generated/prisma',
    migrations: { dir: 'migrations' },
    db: { connection: process.env.DATABASE_URL },
  }),
  skills: { agents: ['agents'] },
});
