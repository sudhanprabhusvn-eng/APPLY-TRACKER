import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

export const CLIENT_ROOT = path.resolve(import.meta.dirname, '..');
const CACHE_DIR = path.join(CLIENT_ROOT, 'node_modules', '.cache');

const SHARED_EXTERNALS = [
  'react',
  'react-dom',
  'react-router-dom',
  'axios',
  'lucide-react',
  'recharts',
  'date-fns',
];

/**
 * Bundles client JSX/ESM entrypoints with esbuild (externalizing React/vendor runtime)
 * so Node test suites execute real components via react-dom/server.
 */
export async function loadClientTestBundle(bundleName, entrySource) {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  const outfile = path.join(CACHE_DIR, `${bundleName}-${process.pid}.mjs`);

  await esbuild.build({
    stdin: {
      contents: entrySource,
      resolveDir: CLIENT_ROOT,
      loader: 'jsx',
    },
    bundle: true,
    outfile,
    format: 'esm',
    platform: 'browser',
    jsx: 'automatic',
    external: SHARED_EXTERNALS,
  });

  const mod = await import(`${pathToFileURL(outfile).href}?t=${Date.now()}`);
  return {
    mod,
    cleanup: () => fs.rm(outfile, { force: true }),
  };
}
