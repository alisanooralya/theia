import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFilterMatcher,
  filterMediaOptions,
  findMatchingFilter,
  mediaKindFromType,
  normalizeFilterKeyword,
} from '#features/filters/filter-utils.js';

const FILTERS = [
  { keyword: 'spam', response: 'Dilarang spam.' },
  { keyword: 'promo', response: 'Promosi hanya di jam promo.' },
  { keyword: 'jual beli', response: 'Gunakan grup jual beli.' },
  { keyword: 'promo mingguan', response: 'Promo mingguan ada di pinned.' },
];

test('normalizeFilterKeyword merapikan dan memvalidasi kata filter', () => {
  assert.equal(normalizeFilterKeyword('  Spam  '), 'spam');
  assert.equal(normalizeFilterKeyword('Jual   Beli'), 'jual beli');
  assert.throws(() => normalizeFilterKeyword('   '), /wajib diisi/i);
  assert.throws(
    () => normalizeFilterKeyword('a'.repeat(101)),
    /maksimal/i
  );
  assert.throws(() => normalizeFilterKeyword('baris\u0000baru'), /kontrol/i);
  assert.equal(normalizeFilterKeyword('baris\nbaru'), 'baris baru');
});

test('buildFilterMatcher mencocokkan kata utuh dan tidak peka huruf', () => {
  const matcher = buildFilterMatcher('spam');
  assert.equal(matcher.test('Tolong jangan SPAM di sini'), true);
  assert.equal(matcher.test('jangan spam!'), true);
  assert.equal(matcher.test('spammer datang'), false);
  assert.equal(matcher.test('antispam'), false);
});

test('buildFilterMatcher mendukung frasa multi-kata', () => {
  const matcher = buildFilterMatcher('silver palace');
  assert.equal(matcher.test('info silver palace dong'), true);
  assert.equal(matcher.test('Silver  Palace'), true);
  assert.equal(matcher.test('silver\npalace'), true);
  assert.equal(matcher.test('silverpalace'), false);
  assert.equal(matcher.test('silver istana palace'), false);
});

test('findMatchingFilter memilih keyword terpanjang yang cocok', () => {
  assert.equal(
    findMatchingFilter(FILTERS, 'info promo mingguan dong').keyword,
    'promo mingguan'
  );
  assert.equal(
    findMatchingFilter(FILTERS, 'ada promo apa hari ini').keyword,
    'promo'
  );
  assert.equal(findMatchingFilter(FILTERS, 'jual beli akun').keyword, 'jual beli');
  assert.equal(findMatchingFilter(FILTERS, 'halo semua'), null);
  assert.equal(findMatchingFilter(FILTERS, '   '), null);
  assert.equal(findMatchingFilter([], 'spam'), null);
});

test('findMatchingFilter aman untuk keyword dengan karakter regex', () => {
  const filters = [{ keyword: 'harga (promo)', response: 'cek pinned' }];
  assert.equal(
    findMatchingFilter(filters, 'berapa harga (promo) sekarang').keyword,
    'harga (promo)'
  );
  assert.equal(findMatchingFilter(filters, 'harga promo'), null);
});

test('mediaKindFromType memetakan tipe media WhatsApp yang didukung', () => {
  assert.equal(mediaKindFromType('imageMessage'), 'image');
  assert.equal(mediaKindFromType('videoMessage'), 'video');
  assert.equal(mediaKindFromType('ptvMessage'), 'video');
  assert.equal(mediaKindFromType('audioMessage'), 'audio');
  assert.equal(mediaKindFromType('documentMessage'), 'document');
  assert.equal(mediaKindFromType('stickerMessage'), 'sticker');
  assert.equal(mediaKindFromType('conversation'), null);
  assert.equal(mediaKindFromType(undefined), null);
});

test('filterMediaOptions menyusun opsi kirim sesuai jenis media', () => {
  assert.deepEqual(
    filterMediaOptions({
      media_kind: 'document',
      media_mimetype: 'application/pdf',
      media_filename: 'promo.pdf',
    }),
    { mimetype: 'application/pdf', fileName: 'promo.pdf' }
  );
  assert.deepEqual(
    filterMediaOptions({
      media_kind: 'audio',
      media_mimetype: 'audio/ogg',
      media_metadata: { ptt: true, seconds: 7 },
    }),
    { mimetype: 'audio/ogg', ptt: true, seconds: 7 }
  );
  assert.deepEqual(
    filterMediaOptions({
      media_kind: 'sticker',
      media_mimetype: 'image/webp',
      media_metadata: { isAnimated: true },
    }),
    { mimetype: 'image/webp', isAnimated: true }
  );
  assert.deepEqual(filterMediaOptions({ media_kind: null }), {});
});
