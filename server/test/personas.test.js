import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPersona, listEras } from '../personas.js';

// Every key of an object, nested ones as "a.b".
const keysOf = (value, prefix = '') =>
  Object.entries(value).flatMap(([key, inner]) =>
    typeof inner === 'object' ? keysOf(inner, `${prefix}${key}.`) : [`${prefix}${key}`]);

test('every era gives the browser the same UI lines, and the model its year', () => {
  const [first, ...rest] = listEras();
  for (const era of rest) assert.deepEqual(keysOf(era), keysOf(first), `era ${era.id} is missing a line or has an extra one`);

  for (const era of [first, ...rest]) {
    assert.ok(!('style' in era) && !('voice' in era), 'prompt text stays on the server');
    const { prompt, voice } = getPersona(era.id);
    assert.ok(prompt.includes(`You live in ${era.id}`));
    // Codex only gets this line when the era changes mid-session; it has to carry the year.
    assert.ok(voice.includes(era.botName) && voice.includes(`nothing from after ${era.id}`));
  }
});

test('switching era mid-conversation tells the model its new character and language', async () => {
  const { eraSwitchNote } = await import('../personas.js');
  assert.equal(eraSwitchNote(undefined, '1885'), '');
  assert.equal(eraSwitchNote('1885', '1885'), '');
  const note = eraSwitchNote('1085', '1885');
  assert.ok(note.includes('Deputy Rivets') && note.includes('English') && note.includes('文機先生'));
  assert.ok(getPersona('1885').voice.includes('English'));
  assert.ok(getPersona('1085').voice.includes('Traditional Chinese'));
});
