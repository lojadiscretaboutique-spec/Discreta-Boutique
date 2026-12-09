/** Regression tests for variant promotional prices. Run: node scripts/test-variant-promo-inheritance.cjs */
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'discreta-variant-promo-'));
try {
  execFileSync('tsc', [
    'src/lib/variantPromotionPrice.ts', '--module', 'commonjs', '--target', 'ES2020',
    '--outDir', dir, '--skipLibCheck'
  ], { cwd: path.join(__dirname, '..'), stdio: 'pipe' });
  const { resolveVariantCatalogPromoPrice: promo } = require(path.join(dir, 'variantPromotionPrice.js'));
  const checks = [
    ['inherits product promo when variant has no promo', [49.9, undefined, 89.9], 49.9],
    ['inherits when the variant has promoPrice zero', [49.9, 0, 89.9], 49.9],
    ['inherits when variant promo is null', [49.9, null, 89.9], 49.9],
    ['keeps a valid variant-specific promo', [49.9, 39.9, 89.9], 39.9],
    ['ignores invalid variant promo and inherits from parent', [49.9, 100, 89.9], 49.9],
    ['no promotion when neither is set', [undefined, undefined, 89.9], undefined],
    ['no promotion when product promo equals list price', [89.9, undefined, 89.9], undefined],
    ['no promotion when product promo exceeds list price', [99.9, undefined, 89.9], undefined],
    ['no promotion when variant has a lower regular price than parent promo', [49.9, undefined, 39.9], undefined],
    ['rejects zero and negative promo', [-10, 0, 89.9], undefined],
    ['rejects NaN and infinity', [NaN, Infinity, 89.9], undefined],
    ['no promo when variant list price is invalid', [30, 20, 0], undefined],
  ];
  for (const [name, args, expected] of checks) {
    assert.equal(promo(...args), expected, name);
    console.log('✓', name);
  }
  const page = fs.readFileSync(path.join(__dirname, '../src/pages/store/ProductPage.tsx'), 'utf8');
  assert.match(page, /getVariantPrice=\{v => getVariantPricing\(product, v\)\.price\}/);
  assert.match(page, /const variantPricing = getVariantPricing\(product, variant\)/);
  assert.match(page, /const vPricing = getVariantPricing\(product, v\)/);
  assert.match(page, /selectedVariant\s*\? getVariantPricing\(product, selectedVariant\)/);
  assert.doesNotMatch(page, /promoPrice:\s*(?:selectedVariant\s*\?\s*selectedVariant\.promoPrice|variant\.promoPrice|v\.promoPrice)/);
  console.log('✓ ProductPage price call sites share variant pricing');
  console.log(`\n${checks.length + 1} variant-promotion regression checks passed.`);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
