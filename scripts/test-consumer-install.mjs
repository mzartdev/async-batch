import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const npmCli = process.env.npm_execpath;
if (!npmCli) {
  throw new Error('Run this check via npm run test:consumer.');
}

const tsc = fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url));
const consumer = mkdtempSync(join(tmpdir(), 'async-batch-consumer-'));

try {
  const providedTarball = process.argv[2];
  const tarball = providedTarball
    ? resolve(providedTarball)
    : join(consumer, JSON.parse(execFileSync(process.execPath, [
      npmCli, 'pack', '--json', '--pack-destination', consumer,
    ], { encoding: 'utf8' }))[0].filename);

  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  execFileSync(process.execPath, [
    npmCli, 'install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', tarball,
  ], { cwd: consumer, stdio: 'inherit' });

  copyFileSync(new URL('../test/fixtures/consumer.mts', import.meta.url), join(consumer, 'consumer.mts'));
  execFileSync(process.execPath, [
    tsc, '--strict', '--module', 'nodenext', '--target', 'es2024', 'consumer.mts',
  ], { cwd: consumer, stdio: 'inherit' });
  execFileSync(process.execPath, [join(consumer, 'consumer.mjs')], { cwd: consumer, stdio: 'inherit' });
} finally {
  rmSync(consumer, { recursive: true, force: true });
}
