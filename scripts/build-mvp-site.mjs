import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const build = spawnSync('npm', ['run', 'build'], { cwd: 'site', stdio: 'inherit', env: process.env });
if (build.status !== 0) process.exit(build.status ?? 1);
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync('site/dist', 'dist', { recursive: true });
mkdirSync('dist/.openai', { recursive: true });
cpSync('.openai/hosting.json', 'dist/.openai/hosting.json');
