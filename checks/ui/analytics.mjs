import assert from 'node:assert/strict';

const timeout = 5000;
const normalize = (text) => text.replace(/\s+/gu, ' ').trim();
const visible = (scope, selector) => scope.locator(selector).and(scope.locator(':visible'));

function requireText(value, label) {
  assert(typeof value === 'string' && normalize(value), `UI-29 ${label} must be nonempty text`);
  return normalize(value);
}

function requireKeys(expected, bindings, label, { allowEmpty = false } = {}) {
  assert(Array.isArray(expected) && (allowEmpty || expected.length), `UI-29 ${label} inventory is empty`);
  for (const id of expected) requireText(id, label);
  assert.equal(new Set(expected).size, expected.length, `UI-29 duplicate ${label} in inventory`);
  assert.deepEqual(Object.keys(bindings ?? {}).sort(), [...expected].sort(), `UI-29 ${label} bindings must match inventory`);
}

async function observe(locator, label, attribute) {
  await locator.waitFor({ state: 'visible', timeout });
  const value = attribute
    ? await locator.getAttribute(attribute, { timeout })
    : await locator.innerText({ timeout });
  return requireText(value, label);
}

async function expectText(locator, expected, label, attribute) {
  const value = await observe(locator, label, attribute);
  assert.equal(value, requireText(expected, label), `UI-29 ${label}`);
  return value;
}

async function expectAbsent(locator, label) {
  assert.equal(await locator.count(), 0, `UI-29 ${label} is already visible`);
}

async function renderedBindings(scope, selector, ids, bindings, label) {
  const all = visible(scope, requireText(selector, `${label} discovery selector`));
  const matched = new Map();
  for (const id of ids) {
    const locator = all.and(scope.locator(requireText(bindings[id].selector, `${label} ${id} selector`)));
    await locator.waitFor({ state: 'visible', timeout });
    matched.set(id, locator);
  }

  assert.equal(await all.count(), ids.length, `UI-29 ${label} rendered count differs from inventory`);
  if (ids.length) {
    const union = [...matched.values()].reduce((left, right) => left.or(right));
    assert.equal(await union.count(), ids.length, `UI-29 ${label} bindings overlap`);
  }
  return matched;
}

function assertSignedDelta(delta, unit, label) {
  // Permit localized digits, grouping, decimal separators and currency/percent signs.
  // A textual metric unit (e.g. pp or ms) is bound separately from the period.
  const amount = unit ? delta.slice(0, -unit.length).trimEnd() : delta;
  if (unit) {
    assert.match(unit, /^\p{L}+$/u, `UI-29 ${label} delta unit must be a single unit symbol`);
    assert(delta.endsWith(unit), `UI-29 ${label} missing delta unit`);
  }
  assert.match(amount, /^[+−-]\s*\p{Sc}?\s*\p{Nd}(?:[\p{Nd}.,'’\s\u066B\u066C]*\p{Nd})?\s*[%‰٪\p{Sc}]?$/u,
    `UI-29 ${label} must show a signed delta only`);
}

async function checkComparison(page, chart, badge, binding, label) {
  const delta = await observe(badge, `${label} badge`);
  assertSignedDelta(delta, binding.unit, label);
  assert.equal(delta, requireText(binding.delta, `${label} expected delta`), `UI-29 ${label} wrong delta`);

  const info = visible(page, binding.info);
  await expectAbsent(info, `${label} information panel`);
  await binding.openInfo(page, chart);
  const period = visible(info, binding.periodSelector);
  return { delta, period: await expectText(period, binding.period, `${label} information period`) };
}

async function observeFilter(scope, binding, expected, label) {
  // Both locators identify the same selected filter in this view.
  const key = await expectText(visible(scope, binding.key), expected.key, `${label} filter key`, binding.keyAttribute);
  const value = await expectText(visible(scope, binding.value), expected.value, `${label} filter value`, binding.valueAttribute);
  return { key, value };
}

async function checkDimension(page, chart, binding, label) {
  const detailValueSelector = requireText(binding.detailValue, `${label} detail value selector`);
  const expectedDetailValue = requireText(binding.expectedDetailValue, `${label} expected detail value`);
  const added = visible(chart, binding.added);
  const segment = visible(added, binding.segment);
  const detail = visible(page, binding.detail);
  await observeFilter(page, binding.filter.before, binding.filter, `${label} initial`);
  await expectAbsent(added, `${label} dimension`);
  await binding.add(page, chart);
  const dimension = await expectText(visible(added, binding.dimension), binding.dimensionLabel, `${label} added dimension`);
  const segmentLabel = await expectText(segment, binding.segmentLabel, `${label} segment`, binding.segmentLabelAttribute);
  const segmentValue = await expectText(visible(added, binding.segmentValue), binding.expectedValue, `${label} segment value`);

  const before = await observeFilter(page, binding.filter.before, binding.filter, `${label} before drill`);
  await expectAbsent(detail, `${label} segment detail`);
  await segment.click({ timeout });
  await expectText(visible(detail, binding.detailLabel), segmentLabel, `${label} opened the wrong segment`);
  const after = await observeFilter(detail, binding.filter.after, before, `${label} detail`);
  const detailValue = await expectText(visible(detail, detailValueSelector), expectedDetailValue, `${label} detail value`);
  return { dimension, segment: segmentLabel, value: segmentValue, detailValue, before, after };
}

export async function assertAnalyticsBreakdowns(page, { inventory, routes }) {
  const routeIds = Object.keys(inventory ?? {});
  requireKeys(routeIds, routes, 'routes');
  const observations = [];
  for (const routeId of routeIds) {
    const route = routes[routeId];
    const chartInventory = inventory[routeId];
    const chartIds = Object.keys(chartInventory ?? {});
    requireKeys(chartIds, route.bindings, `${routeId} charts`);

    const open = async () => {
      const url = new URL(route.url).href;
      const current = page.url();
      // Fragment navigation can retain the previous interaction state and return no response.
      if ((current.includes('#') || url.includes('#')) && current.split('#')[0] === url.split('#')[0]) {
        await page.goto('about:blank', { timeout });
      }
      const response = await page.goto(url, { timeout });
      assert(response?.ok(), `UI-29 ${routeId} did not serve ${url} (${response?.status()})`);
      if (route.prepare) await route.prepare(page);
      await visible(page, requireText(route.ready, `${routeId} ready selector`)).waitFor({ state: 'visible', timeout });
      assert.equal(page.url(), url, `UI-29 ${routeId} settled on an unexpected URL`);
      return renderedBindings(page, route.charts, chartIds, route.bindings, `${routeId} charts`);
    };
    let charts = await open();
    for (const chartId of chartIds) {
      const label = `${routeId}/${chartId}`;
      const { dimensions, comparisons } = chartInventory[chartId];
      const binding = route.bindings[chartId];
      requireKeys(dimensions, binding.dimensions, `${label} dimensions`);
      requireKeys(comparisons, binding.comparisons, `${label} comparisons`, { allowEmpty: true });

      const chart = charts.get(chartId);
      const populated = await expectText(visible(chart, binding.populated), binding.expectedValue, `${label} populated value`);
      const badges = await renderedBindings(chart, binding.badges, comparisons, binding.comparisons, `${label} badges`);
      const observation = { route: routeId, chart: chartId, populated, comparisons: [], dimensions: [] };
      for (const id of comparisons) {
        observation.comparisons.push({ id, ...await checkComparison(page, chart, badges.get(id), binding.comparisons[id], `${label}/${id}`) });
        charts = await open();
      }
      for (const id of dimensions) {
        observation.dimensions.push({ id, ...await checkDimension(page, charts.get(chartId), binding.dimensions[id], `${label}/${id}`) });
        charts = await open();
      }
      observations.push(observation);
    }
  }
  return observations;
}
