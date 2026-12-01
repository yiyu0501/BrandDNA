// Regression tests for the outing preview (出車預告): the draft must announce the next stall that has not ended,
// must not start with the topic instruction, and the demo schedule must post before the stall it announces.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'branddna-outing-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const out = join(dir, 'truck.mjs');
writeFileSync(out, buildSync({ entryPoints: ['api/src/routes/truck.ts'], bundle: true, write: false, format: 'esm', platform: 'node', target: 'node22' }).outputFiles[0].text);
const { seedTruckState, ruleCaption, upcomingStalls, TOPICS } = await import(pathToFileURL(out).href);

// 2026-11-18 20:00 Taipei: today's 11:00–14:00 stall is over, tomorrow's 14:00 market is next.
const EVENING = '2026-11-18T12:00:00.000Z';
// 2026-11-18 12:00 Taipei: today's stall is still running.
const NOON = '2026-11-18T04:00:00.000Z';

test('a stall that already ended today is not the next outing', () => {
  const state = seedTruckState(EVENING);
  assert.deepEqual(upcomingStalls(state, EVENING).map(s => s.id), ['demo-stall-next']);
  assert.deepEqual(upcomingStalls(seedTruckState(NOON), NOON).map(s => s.id), ['demo-stall-today', 'demo-stall-next']);
});

test('the outing draft announces the next stall and does not start with the topic instruction', () => {
  const state = seedTruckState(EVENING);
  const caption = ruleCaption(state, 'instagram', TOPICS[0].topic, 'stall', EVENING);
  const first = caption.split('\n')[0];
  assert.doesNotMatch(first, /時間、地點與預訂方式/);
  assert.equal(first, '週末市集見！');
  assert.match(caption, /📍 11\/19（四） 14:00–18:00｜週末市集/);
  assert.doesNotMatch(caption, /校園廣場/);
});

test('a topic the merchant typed is still used as the headline', () => {
  const state = seedTruckState(EVENING);
  assert.equal(ruleCaption(state, 'facebook', '雨天照常出車', 'stall', EVENING).split('\n')[0], '雨天照常出車');
});

test('the demo scheduled preview goes out before the stall it announces', () => {
  const state = seedTruckState(EVENING);
  const post = state.posts.find(p => p.id === 'demo-post-scheduled');
  const stall = state.stalls.find(s => s.id === 'demo-stall-next');
  const stallStart = Date.parse(`${stall.date}T${stall.start}:00+08:00`);
  assert.ok(Date.parse(post.scheduledAt) < stallStart, `${post.scheduledAt} should be before ${stall.date} ${stall.start}`);
});

const { previewTiming } = await import('../pages/static/truck/outing-timing.mjs');

test('the schedule check warns only for an outing preview that would go out after the next stall starts', () => {
  const { stalls } = seedTruckState(EVENING);
  const preview = { topicKey: 'stall' };
  const late = previewTiming(preview, stalls, '2026-11-19T07:00:00.000Z', EVENING); // 11/19 15:00 Taipei
  assert.equal(late.stall.id, 'demo-stall-next');
  assert.match(late.message, /11\/19（四） 14:00 週末市集開始後才發出/);
  assert.equal(previewTiming(preview, stalls, '2026-11-19T01:00:00.000Z', EVENING), null); // 11/19 09:00 Taipei
  assert.equal(previewTiming({ topicKey: 'thanks' }, stalls, '2026-11-19T07:00:00.000Z', EVENING), null);
  assert.equal(previewTiming(preview, [], '2026-11-19T07:00:00.000Z', EVENING), null);
});
