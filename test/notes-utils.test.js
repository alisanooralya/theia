import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mediaKindFromType,
  normalizeNoteName,
  normalizeSearchKeyword,
  parseNoteArgs,
  parseNoteHashtag,
} from '#features/notes/notes-utils.js';

test('normalizeNoteName menormalkan nama dan menolak nama tidak valid', () => {
  assert.equal(normalizeNoteName('  My_Note-1  '), 'my_note-1');
  assert.throws(() => normalizeNoteName(''), /wajib diisi/i);
  assert.throws(() => normalizeNoteName('nama dengan spasi'), /hanya boleh/i);
  assert.throws(() => normalizeNoteName('-awal'), /hanya boleh/i);
  assert.throws(() => normalizeNoteName('a'.repeat(65)), /maksimal/i);
});

test('parseNoteArgs memisahkan flag scope dan target', () => {
  assert.deepEqual(parseNoteArgs('note1 isi catatan'), {
    tokens: ['note1', 'isi', 'catatan'],
    scopeHint: null,
    target: null,
  });

  assert.deepEqual(parseNoteArgs('note1 isi --personal'), {
    tokens: ['note1', 'isi'],
    scopeHint: 'personal',
    target: null,
  });

  assert.deepEqual(parseNoteArgs('note1 --target 628123456789'), {
    tokens: ['note1'],
    scopeHint: null,
    target: '628123456789',
  });

  assert.deepEqual(parseNoteArgs('note1 --target=123@g.us'), {
    tokens: ['note1'],
    scopeHint: null,
    target: '123@g.us',
  });

  assert.deepEqual(parseNoteArgs('note1 isi -p'), {
    tokens: ['note1', 'isi'],
    scopeHint: 'personal',
    target: null,
  });

  assert.deepEqual(parseNoteArgs('note1 -g'), {
    tokens: ['note1'],
    scopeHint: 'group',
    target: null,
  });

  assert.deepEqual(parseNoteArgs('note1 -t 123@g.us'), {
    tokens: ['note1'],
    scopeHint: null,
    target: '123@g.us',
  });
});

test('parseNoteArgs menolak kombinasi flag yang bertentangan', () => {
  assert.throws(
    () => parseNoteArgs('note1 --personal --group'),
    /Pilih salah satu/i
  );
  assert.throws(
    () => parseNoteArgs('note1 --target'),
    /membutuhkan JID/i
  );
  assert.throws(
    () => parseNoteArgs('note1 --target='),
    /membutuhkan JID/i
  );
  assert.throws(
    () => parseNoteArgs('note1 --target 123 --personal'),
    /Jangan gabungkan/i
  );
});

test('mediaKindFromType memetakan tipe pesan Baileys', () => {
  assert.equal(mediaKindFromType('imageMessage'), 'image');
  assert.equal(mediaKindFromType('videoMessage'), 'video');
  assert.equal(mediaKindFromType('ptvMessage'), 'video');
  assert.equal(mediaKindFromType('audioMessage'), 'audio');
  assert.equal(mediaKindFromType('documentMessage'), 'document');
  assert.equal(mediaKindFromType('stickerMessage'), 'sticker');
  assert.equal(mediaKindFromType('conversation'), null);
});

test('normalizeSearchKeyword menolak keyword kosong', () => {
  assert.equal(normalizeSearchKeyword('  hello dunia  '), 'hello dunia');
  assert.throws(() => normalizeSearchKeyword('   '), /kata kunci/i);
});

test('parseNoteHashtag hanya menerima satu hashtag nama catatan', () => {
  assert.equal(parseNoteHashtag('#rules'), 'rules');
  assert.equal(parseNoteHashtag('  #Rules  '), 'rules');
  assert.equal(parseNoteHashtag('#aturan_grup-2'), 'aturan_grup-2');

  assert.equal(parseNoteHashtag('rules'), null);
  assert.equal(parseNoteHashtag('#'), null);
  assert.equal(parseNoteHashtag('#rules extra'), null);
  assert.equal(parseNoteHashtag('#rules --personal'), null);
  assert.equal(parseNoteHashtag('#-awal'), null);
  assert.equal(parseNoteHashtag(`#${'a'.repeat(65)}`), null);
  assert.equal(parseNoteHashtag(undefined), null);
});
