import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import withPatchedGradle from '../plugins/withPatchedGradle.cjs';

async function fixture(t, contents) {
  const root = await mkdtemp(path.join(tmpdir(), 'dinelink-gradle-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const wrapper = path.join(root, 'gradle', 'wrapper', 'gradle-wrapper.properties');
  await mkdir(path.dirname(wrapper), { recursive: true });
  await writeFile(wrapper, contents);
  const config = withPatchedGradle({ name: 'test', slug: 'test' });
  const run = () => config.mods.android.dangerous({
    ...config,
    modRequest: { platformProjectRoot: root, projectRoot: root, platform: 'android', modName: 'dangerous' },
  });
  return { wrapper, run };
}

test('Expo mod upgrades the wrapper, replaces the old checksum and is repeatable', async (t) => {
  const { wrapper, run } = await fixture(t,
    'distributionUrl=https\\://services.gradle.org/distributions/gradle-9.3.1-bin.zip\r\n' +
    'distributionSha256Sum=old-checksum\r\nnetworkTimeout=10000\r\nvalidateDistributionUrl=true\r\n');
  await run();
  const patched = await readFile(wrapper, 'utf8');
  assert.match(patched, /gradle-8\.14\.9-bin\.zip/);
  assert.match(patched, /distributionSha256Sum=a74b0d619ee5e00f660528209c00d653b176ff2bdd98f449573c5817c74cb8ff/);
  assert.match(patched, /networkTimeout=10000\r\nvalidateDistributionUrl=true/);
  assert.doesNotMatch(patched, /old-checksum/);
  await run();
  assert.equal(await readFile(wrapper, 'utf8'), patched);
});

test('wrapper without checksum gains exactly one verification entry', async (t) => {
  const { wrapper, run } = await fixture(t, 'distributionUrl=old\nnetworkTimeout=10000\n');
  await run();
  await run();
  assert.equal((await readFile(wrapper, 'utf8')).match(/^distributionSha256Sum=/gm).length, 1);
});

test('missing distribution URL fails rather than silently leaving the build unpatched', async (t) => {
  const { run } = await fixture(t, 'networkTimeout=10000\n');
  await assert.rejects(run, /distributionUrl is missing/);
});
