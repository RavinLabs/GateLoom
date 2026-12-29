import assert from 'node:assert/strict';
import test from 'node:test';
import { requestUserQuestion, resolveUserQuestion } from '../../src/composer/userQuestions.js';

test('requestUserQuestion pauses until resolved with MCQ or custom answer', async () => {
  let emittedId = '';
  const pending = requestUserQuestion({
    question: 'Which repo should I scan?',
    options: ['RavinLabs/GateLoom', 'RavinLabs/FAIM'],
    recommended: 'RavinLabs/GateLoom',
    approvalMode: 'auto',
    onRequest: (ev) => {
      emittedId = ev.id;
      assert.equal(ev.type, 'question_request');
      assert.equal(ev.options.length, 2);
      assert.equal(ev.multiSelect, false);
    },
  });
  assert.ok(emittedId.startsWith('q-'));
  assert.equal(resolveUserQuestion(emittedId, { selected: ['RavinLabs/FAIM'], custom: 'check main branch' }), true);
  const res = await pending;
  assert.deepEqual(res.selected, ['RavinLabs/FAIM']);
  assert.equal(res.custom, 'check main branch');
});

test('requestUserQuestion auto-picks recommended option in full access mode', async () => {
  let prompted = false;
  const res = await requestUserQuestion({
    question: 'Create PR or show diff?',
    options: ['Show diff', 'Create PR'],
    recommended: 'Show diff',
    approvalMode: 'full',
    onRequest: () => {
      prompted = true;
    },
  });
  assert.equal(prompted, false);
  assert.equal(res.skipped, true);
  assert.deepEqual(res.selected, ['Show diff']);
});

test('requestUserQuestion resolves to skipped on abort', async () => {
  const ac = new AbortController();
  const pending = requestUserQuestion({
    question: 'Pick one',
    options: ['A', 'B'],
    signal: ac.signal,
    onRequest: () => {},
  });
  ac.abort();
  const res = await pending;
  assert.equal(res.skipped, true);
});
