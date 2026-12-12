import fs from 'node:fs';
import path from 'node:path';

import dotenvx from '@dotenvx/dotenvx';

const { config: loadEnvFile } = dotenvx;

/**
 * Env files for one process, in load order (the first file that defines a name wins; a real
 * process.env value beats every file). Layout (enforced by scripts/ci/check-env-files.mjs):
 *
 *   .env.production   encrypted with dotenvx, secrets only. Required when NODE_ENV=production.
 *   .env.config       plaintext, non-secret settings.
 *
 * There is no development mode. Without NODE_ENV=production only .env.config is loaded, so
 * the secrets stay unset. NODE_ENV=test loads nothing.
 */
export function resolveEnvFilePaths(projectRoot, nodeEnv = process.env.NODE_ENV) {
  const normalized = (nodeEnv ?? '').trim().toLowerCase();

  if (normalized === 'test') return [];

  if (normalized && normalized !== 'production' && normalized !== 'development') {
    throw new Error(
      '[Config] Unsupported NODE_ENV "' + nodeEnv + '". Use production, development, or test.',
    );
  }

  const files = [];
  if (normalized === 'production') {
    const secretsPath = path.join(projectRoot, '.env.production');
    if (!fs.existsSync(secretsPath)) {
      throw new Error('[Config] Missing .env.production. Refusing to start production without it.');
    }
    files.push(secretsPath);
  }
  files.push(path.join(projectRoot, '.env.config'));
  return files.filter((candidate) => fs.existsSync(candidate));
}

/** Loads .env.keys (when present) and then the layered env files for the current NODE_ENV. */
export function loadAppEnv(projectRoot = process.cwd()) {
  const keysPath = path.join(projectRoot, '.env.keys');
  if (fs.existsSync(keysPath)) {
    loadEnvFile({ path: keysPath, quiet: true });
  }

  const envFilePaths = resolveEnvFilePaths(projectRoot);
  if (envFilePaths.length === 0) return envFilePaths;
  try {
    loadEnvFile({ path: envFilePaths, quiet: true });
  } catch (error) {
    console.error(
      '[Config] Failed to load environment from ' +
        envFilePaths.map((file) => '"' + path.basename(file) + '"').join(', ') +
        '.',
    );
    throw error;
  }
  return envFilePaths;
}

if (process.env.WOR_REMINDER_SKIP_LOAD_ENV !== '1') {
  loadAppEnv(path.resolve(process.cwd()));
}
