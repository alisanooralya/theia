import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFilterMatcher,
  findMatchingFilter,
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
