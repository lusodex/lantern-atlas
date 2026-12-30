import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bellwater, forPlayers, newPin, validSnapshot } from '../src/lib/atlas.ts';

test('sample and new locations are private by default', () => {
  const sample = bellwater();
  const added = newPin({ x: 4, y: -1 });
  assert.equal(added.x, 1);
  assert.equal(added.y, 0);
  assert.equal(added.revealed, false);
  assert.deepEqual(forPlayers([...sample, added]), []);
});

test('projection excludes private notes, internal identifiers, and hidden locations before numbering', () => {
  const [light, cove] = bellwater();
  light.revealed = true;
  const original = forPlayers([cove, light]);
  assert.deepEqual(original, [
    {
      number: 1,
      x: light.x,
      y: light.y,
      name: 'Old Light',
      caption: 'The lamp burns green at low tide.'
    }
  ]);
  light.note = 'daybreak';
  cove.x = 0.92;
  cove.name = 'Something else';
  assert.deepEqual(forPlayers([cove, light]), original);
  cove.revealed = true;
  assert.deepEqual(
    forPlayers([cove, light]).map((p) => p.number),
    [1, 2]
  );
  assert.equal(JSON.stringify(forPlayers([cove, light])).includes('daybreak'), false);
});

test('restoring a saved empty map differs from a first run and invalid data is rejected', () => {
  const sample = bellwater();
  assert.ok(validSnapshot({ revision: 1, pins: [] }));
  assert.ok(validSnapshot({ revision: 0, pins: sample }));
  assert.ok(!validSnapshot({ revision: 1, pins: [...sample, sample[0]] }));
  assert.ok(!validSnapshot({ revision: 1, pins: [{ ...sample[0], x: 1.1 }] }));
  assert.ok(!validSnapshot({ revision: 1, pins: [{ ...sample[0], revealed: 'false' }] }));
  assert.ok(!validSnapshot({ revision: -1, pins: [] }));
});
