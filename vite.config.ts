import netlify from '@netlify/vite-plugin-tanstack-start';
import viteReact from '@vitejs/plugin-react'
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import * as dotenv from 'dotenv';
import { defineConfig } from 'vite';
import { sentryTanstackStart } from "@sentry/tanstackstart-react/vite";
import rsc from '@vitejs/plugin-rsc'

dotenv.config();

export default defineConfig({
  server: {
    port: 3000,
  },

  build: {
    rolldownOptions: {
      onwarn(warning, warn) {
        // Ignore sourcemap warnings
        if (warning.code === 'SOURCEMAP_BROKEN') {
          return;
        }

        warn(warning);
      }

    }
  },

  environments: {
    ssr: { build: { minify: true } },
    rsc: { build: { minify: true } },
  },
  
  optimizeDeps: {
    include: ['react-is', '@mui/utils/deepmerge', '@pigment-css/react'],
    // pg and @prisma/orm-postgres are server-only. Excluding them stops Vite's client
    // dep scanner from discovering them mid-session and triggering a re-optimize +
    // full reload, which tears down the shared optimized React/pigment chunks and
    // causes transient "Invalid hook call" and stale-chunk ENOENT errors.
    // Radix keeps its dismissable-layer stack in a module-level context, so the
    // optimizer inlining a second copy into another prebundled chunk gives the
    // Dialog and the Popover separate layer sets — each then reads as the top
    // layer and Escape closes both. Leaving it unbundled keeps one instance.
    exclude: ['pg', '@prisma/orm-postgres', 'radix-ui'],
  },

  ssr: {
    // Bundle react-icons for SSR — Node otherwise loads .esm.js as CJS and throws
    // "Cannot use import statement outside a module" on Netlify.
    noExternal: ['react-is', '@mui/utils', 'react-icons'],
    optimizeDeps: {
      include: [
        'react-is',
        '@mui/utils/deepmerge',
        'react-icons',
      ],
    },

    external: [
      '@prisma/orm-postgres',
    ],
  },

  resolve: {
    tsconfigPaths: true,
    alias: {
      'react/jsx-runtime.js': 'react/jsx-runtime',
      'react/jsx-dev-runtime.js': 'react/jsx-dev-runtime',

      // The pg package optionally tries to import pg-native (a native C++ PostgreSQL client), 
      // and Vite chokes on it because pg-native isn't installed and
      // Vite can't resolve optional peer deps the same way Node.js can.
      'pg-native': '/dev/null',
    },
  },
  plugins: [
    {
      name: 'externalize-pg-in-dev',
      apply: 'serve',
      config: () => ({ ssr: { external: ['pg'] } }),
    },
    tanstackStart({
      rsc: {
        enabled: true
      }
    }),
    netlify({
      dev: {
        // Nothing here is an edge function: `netlify.toml` declares none and
        // SSR ships as a Netlify Function. Standing the emulator up anyway is
        // fatal — @netlify/edge-functions-dev spawns Deno with `--allow-scripts`,
        // which Deno rejects (2.9.6 does, 2.5.6 does not), and the unhandled
        // rejection takes the whole dev server down before it listens. CI has no
        // Deno of its own so it downloads the newest one and always hits this.
        // Re-enable once that package stops passing the flag.
        edgeFunctions: { enabled: false },
      },
    }),
    rsc(),
    viteReact({
      compiler: true
    }),
    sentryTanstackStart({
      org: "andrewangelle",
      project: "stacks",
      authToken: process.env.SENTRY_AUTH_TOKEN,
    }),
  ],
});
