import { describe, expect, it } from 'vitest';
import { checkDockerVersions } from './docker-versions.mjs';

const dockerfile = (/** @type {string} */ tag = 'v1.66.0-noble', pnpm = '10.28.0') =>
  `FROM mcr.microsoft.com/playwright:${tag}\nWORKDIR /app\nRUN npm install --global pnpm@${pnpm}\n`;
const lock = (...versions) =>
  `packages:\n${versions.map((v) => `  '@playwright/test@${v}':\n    resolution: {}\n`).join('')}`;
const pkg = '{"packageManager":"pnpm@10.28.0+sha512.abc"}';
const run = (d, l = lock('1.66.0'), p = pkg) =>
  checkDockerVersions({ dockerfile: d, lockfile: l, packageJson: p });

describe('checkDockerVersions', () => {
  it('passes when everything matches', () => {
    expect(run(dockerfile())).toEqual([]);
  });

  it('accepts a digest pin after the tag', () => {
    expect(run(dockerfile(`v1.66.0-noble@sha256:${'a'.repeat(64)}`))).toEqual([]);
  });

  it('names both Playwright versions on a mismatch', () => {
    const [msg] = run(dockerfile(), lock('1.67.0'));
    expect(msg).toContain('1.66.0');
    expect(msg).toContain('1.67.0');
    expect(msg).toContain('Dockerfile');
    expect(msg).toContain('digest');
  });

  it('names both pnpm versions on a mismatch', () => {
    const problems = run(dockerfile('v1.66.0-noble', '10.27.0'));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('10.27.0');
    expect(problems[0]).toContain('10.28.0');
  });

  it('fails when FROM is missing', () => {
    const problems = run('RUN npm install --global pnpm@10.28.0\n');
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('FROM');
  });

  it('fails when the pnpm line is missing', () => {
    const problems = run('FROM mcr.microsoft.com/playwright:v1.66.0-noble\n');
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('pnpm');
  });

  it('fails when the lockfile has no Playwright key', () => {
    const problems = run(dockerfile(), 'packages:\n');
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('no @playwright/test');
  });

  it('fails when the lockfile has two Playwright versions', () => {
    const problems = run(dockerfile(), lock('1.66.0', '1.65.0'));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('several');
  });

  it('fails when packageManager is missing', () => {
    const problems = run(dockerfile(), lock('1.66.0'), '{}');
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('packageManager');
  });
});
