import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';

const LOAD_ENV_URL = pathToFileURL(path.resolve(process.cwd(), 'src/loadEnv.js')).href;
const NAMES = ['WOR_SECRET', 'WOR_SHARED'];

function runLoadEnv(cwd, nodeEnv) {
  const env = { ...process.env };
  for (const name of [
    ...NAMES,
    'DOTENV_PRIVATE_KEY_PRODUCTION',
    'DOTENV_PRIVATE_KEY_DEVELOPMENT',
    'WOR_REMINDER_SKIP_LOAD_ENV',
  ]) {
    delete env[name];
  }
  if (nodeEnv === undefined) delete env.NODE_ENV;
  else env.NODE_ENV = nodeEnv;
  const script =
    'process.chdir(' +
    JSON.stringify(cwd) +
    '); await import(' +
    JSON.stringify(LOAD_ENV_URL) +
    '); console.log(JSON.stringify(Object.fromEntries(' +
    JSON.stringify(NAMES) +
    '.map((n) => [n, process.env[n] ?? null]))));';
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(),
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return JSON.parse(out.trim().split('\n').at(-1));
}

describe('loadEnv', () => {
  let dir;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wor-loadenv-'));
    fs.writeFileSync(path.join(dir, '.env.production'), 'WOR_SECRET=prod-secret\n');
    fs.writeFileSync(path.join(dir, '.env.config'), 'WOR_SHARED=config\nWOR_SECRET=from-config\n');
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('layers .env.production over .env.config in production', () => {
    assert.deepEqual(runLoadEnv(dir, 'production'), {
      WOR_SECRET: 'prod-secret',
      WOR_SHARED: 'config',
    });
  });

  it('loads only .env.config without NODE_ENV=production (there is no dev mode)', () => {
    const expected = { WOR_SECRET: 'from-config', WOR_SHARED: 'config' };
    assert.deepEqual(runLoadEnv(dir, 'development'), expected);
    assert.deepEqual(runLoadEnv(dir, undefined), expected);
  });

  it('loads no project env files under NODE_ENV=test', () => {
    assert.deepEqual(runLoadEnv(dir, 'test'), { WOR_SECRET: null, WOR_SHARED: null });
  });

  it('refuses to start production without .env.production', () => {
    fs.rmSync(path.join(dir, '.env.production'));
    assert.throws(() => runLoadEnv(dir, 'production'), /Missing \.env\.production/);
  });

  it('refuses an unknown NODE_ENV', () => {
    assert.throws(() => runLoadEnv(dir, 'staging'), /Unsupported NODE_ENV/);
  });

  it('decrypts .env.production with the key from .env.keys', async () => {
    const require = createRequire(import.meta.url);
    const { set } = require('@dotenvx/dotenvx');
    const prodFile = path.join(dir, '.env.production');
    fs.writeFileSync(prodFile, '');
    await set('WOR_SECRET', 'line1\nline2', {
      path: prodFile,
      envKeysFile: path.join(dir, '.env.keys'),
      encrypt: true,
      quiet: true,
    });
    assert.match(fs.readFileSync(prodFile, 'utf8'), /WOR_SECRET="?encrypted:/);
    assert.ok(fs.existsSync(path.join(dir, '.env.keys')));
    assert.equal(runLoadEnv(dir, 'production').WOR_SECRET, 'line1\nline2');
  });
});
