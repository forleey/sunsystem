import assert from 'node:assert/strict';

const { pixelRatioForBudget } = await import('../js/render_budget.js').catch(() => ({}));
assert.equal(typeof pixelRatioForBudget, 'function', 'pixel budget helper is available');
assert.equal(pixelRatioForBudget(1920, 1080, 2), 1);
assert.equal(pixelRatioForBudget(960, 540, 2), 2);
assert.equal(pixelRatioForBudget(640, 360, 1), 1);
for (const [w, h] of [[6720, 2836], [3456, 2234], [1280, 937], [1920, 1080]]) {
  const ratio = pixelRatioForBudget(w, h, 2);
  assert.ok(Math.floor(w * ratio) * Math.floor(h * ratio) <= 1920 * 1080);
  assert.ok(ratio > 0 && ratio <= 2);
}
assert.equal(pixelRatioForBudget(0, 0, 2), 1);
assert.equal(pixelRatioForBudget(NaN, 100, 2), 1);
assert.equal(pixelRatioForBudget(100, 100, NaN), 1);
console.log('RENDER_BUDGET PASS: retina, ultrawide, small viewports, invalid input');
