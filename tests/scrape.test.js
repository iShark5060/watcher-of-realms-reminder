import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { scrapePromoCodes } from '../src/scrape.js';

const html = `
<section class="pph-promo-archive">
  <div class="pph-promo-filter-foot"><span><strong>3</strong> codes</span></div>
  <article class="pph-promo-card pph-promo-card--active">
    <div class="pph-promo-card__code"><strong>tya1226livebonus</strong></div>
    <button data-pph-copy-code="tya1226livebonus">Copy Code</button>
    <div class="pph-promo-card__meta"><span class="pph-promo-status">Active</span><span>Dec 26, 2026 \u2013 Dec 31, 2026</span></div>
  </article>
  <article class="pph-promo-card pph-promo-card--active">
    <div class="pph-promo-card__code"><strong>tya1226livebonus</strong></div>
    <button data-pph-copy-code="tya1226livebonus">Copy Code</button>
    <div class="pph-promo-card__meta"><span class="pph-promo-status">Active</span><span>Dec 26, 2026 \u2013 Dec 31, 2026</span></div>
  </article>
  <article class="pph-promo-card pph-promo-card--active">
    <div class="pph-promo-card__code"><strong>wor2emerald</strong></div>
    <button data-pph-copy-code="wor2emerald">Copy Code</button>
    <div class="pph-promo-card__meta"><span class="pph-promo-status">Active</span><span>Dec 25, 2026 \u2013 Dec 31, 2026</span></div>
  </article>
</section>
`;

describe('scrapePromoCodes', () => {
  const originalFetch = globalThis.fetch;
  const originalWarn = console.warn;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    console.warn = originalWarn;
  });

  it('keeps unique codes when the page lists the same code twice', async () => {
    const warnings = [];
    console.warn = (...args) => warnings.push(args.join(' '));
    globalThis.fetch = async () => ({
      ok: true,
      text: async () => html,
    });

    const codes = await scrapePromoCodes('https://example.test/promo-codes/');

    assert.deepEqual(
      codes.map((promo) => promo.code),
      ['tya1226livebonus', 'wor2emerald'],
    );
    assert.equal(
      warnings.some((line) => line.includes('but the page listed')),
      false,
    );
  });
});
