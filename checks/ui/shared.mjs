import assert from 'node:assert/strict';

const slot = (name) => `[data-ui-topbar-slot="${name}"]`;
const label = '[data-ui-label]';
const icon = '[data-ui-icon]';
const tolerance = 1;

async function visibleBox(element, message) {
  assert.equal(await element.count(), 1, message);
  const box = await element.boundingBox();
  assert(box && box.width > 0 && box.height > 0, message);
  assert(await element.evaluate((node) => node.checkVisibility({
    opacityProperty: true,
    visibilityProperty: true,
  })), message);
  return box;
}

async function readableLabel(element, message) {
  const box = await visibleBox(element, message);
  assert(await element.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const text = range.getBoundingClientRect();
    if (!node.textContent.trim() || text.width < 2 || text.height < 2) return false;
    if (text.left < -1 || text.right > document.documentElement.clientWidth + 1) return false;

    for (let ancestor = node; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      if (style.clipPath !== 'none' || style.clip !== 'auto') return false;
      const rect = ancestor.getBoundingClientRect();
      const left = rect.left + ancestor.clientLeft;
      const top = rect.top + ancestor.clientTop;
      if (style.overflowX !== 'visible' &&
          (text.left < left - 1 || text.right > left + ancestor.clientWidth + 1)) return false;
      if (style.overflowY !== 'visible' &&
          (text.top < top - 1 || text.bottom > top + ancestor.clientHeight + 1)) return false;
    }
    return true;
  }), message);
  return box;
}

function ordered(before, after, direction) {
  return direction === 'rtl'
    ? after.x + after.width <= before.x + tolerance
    : before.x + before.width <= after.x + tolerance;
}

async function styleOf(element, properties) {
  return element.evaluate((node, keys) => {
    const style = getComputedStyle(node);
    return keys.map((key) => style.getPropertyValue(key));
  }, properties);
}

export async function assertSharedShell(page, { chromeSelectors = [] } = {}) {
  const rule = 'UI-25';
  const shell = page.locator('[data-ui-shell]');
  await visibleBox(shell, `${rule} expected one shared page shell`);
  const outlet = shell.getByRole('main');
  await visibleBox(outlet, `${rule} expected one visible route outlet in the shell`);
  assert.equal(await page.getByRole('main').count(), 1, `${rule} expected one document main`);
  const appChrome = [
    '[data-ui-shell]', '[data-ui-topbar]', '[data-ui-page-header]', '[data-ui-navigation]',
    '[role="banner"]', ':scope > header', ...chromeSelectors,
  ].join(', ');
  assert.equal(await outlet.locator(appChrome).count(), 0,
    `${rule} route outlet contains app chrome`);
  const topbar = page.locator('[data-ui-topbar]');
  assert.equal(await topbar.count(), 1, `${rule} expected one document topbar`);
  assert.equal(await shell.locator('[data-ui-topbar]').count(), 1,
    `${rule} topbar is outside the shared shell`);
  for (const [selector, name] of [
    ['[data-ui-page-header]:visible', 'page header'],
    ['[data-ui-navigation]:visible', 'app navigation'],
  ]) {
    await visibleBox(page.locator(selector), `${rule} expected one visible shared ${name}`);
    assert.equal(await shell.locator(selector).count(), 1, `${rule} ${name} is outside the shared shell`);
  }
  const banner = page.getByRole('banner');
  await visibleBox(banner, `${rule} expected one document banner`);
  assert.equal(await shell.getByRole('banner').count(), 1, `${rule} banner is outside the shared shell`);
  assert.equal(await banner.and(topbar).count() + await banner.locator('[data-ui-topbar]').count(), 1,
    `${rule} topbar is outside the shared banner`);
}

export function assertRouteCoverage(canonicalRoutes, checkedRoutes) {
  const canonical = new Set(canonicalRoutes);
  const checked = new Set(checkedRoutes);
  assert(canonical.size, 'UI-25/UI-26 canonical route inventory is empty');
  const missing = [...canonical].filter((route) => !checked.has(route)).sort();
  const extra = [...checked].filter((route) => !canonical.has(route)).sort();
  assert.equal(missing.length, 0, `UI-25/UI-26 missing route coverage: ${missing.join(', ')}`);
  assert.equal(extra.length, 0, `UI-25/UI-26 routes outside inventory: ${extra.join(', ')}`);
}

export async function assertTopbar(page, { brand, back = false, folded = [] }) {
  const rule = 'UI-25';
  const bar = page.locator('[data-ui-topbar]');
  const row = await visibleBox(bar, `${rule} expected one visible topbar row`);
  const title = bar.locator(slot('title'));
  const titleLabel = title.locator(label);
  const titleBox = await readableLabel(titleLabel, `${rule} page title is missing or clipped`);
  const brandElement = bar.locator(slot('brand'));
  const brandBox = await visibleBox(brandElement, `${rule} missing a product brand`);
  assert.equal(await brandElement.getAttribute('data-ui-brand'),
    brand, `${rule} wrong product brand`);

  const { width, scrollWidth, direction } = await bar.evaluate((node) => ({
    width: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    direction: getComputedStyle(node).direction,
  }));
  assert(scrollWidth <= width + tolerance, `${rule} horizontal page overflow`);
  assert.equal(await bar.locator('[data-ui-freshness]').count(), 0,
    `${rule} freshness belongs with page content`);
  assert.equal(await bar.locator(`${slot('back')}:visible`).count(), Number(back),
    `${rule} wrong Back slot for this route and viewport`);

  const slots = await bar.locator('[data-ui-topbar-slot]:visible').all();
  const order = ['back', 'brand', 'title', 'controls', 'overflow'];
  const positions = new Map();
  let previousIndex = -1;
  let previousBox;
  for (const element of slots) {
    const name = await element.getAttribute('data-ui-topbar-slot');
    const index = order.indexOf(name);
    assert(index > previousIndex, `${rule} unexpected, duplicate, or out-of-order ${name} slot`);
    const box = await visibleBox(element, `${rule} hidden ${name} slot`);
    assert(box.x >= row.x - tolerance && box.x + box.width <= row.x + row.width + tolerance &&
      box.y >= row.y - tolerance && box.y + box.height <= row.y + row.height + tolerance,
    `${rule} ${name} leaves the title row`);
    assert(!previousBox || ordered(previousBox, box, direction),
      `${rule} ${name} overlaps or is visually out of order`);
    const start = direction === 'rtl' ? width - box.x - box.width : box.x;
    const end = start + box.width;
    positions.set(name, { x: ['controls', 'overflow'].includes(name) ? end : start, y: box.y });
    previousIndex = index;
    previousBox = box;
  }

  const actions = new Map();
  let previousAction;
  let primary = 0;
  for (const action of await bar.locator(
    `${slot('controls')} :is(button, a[href], [role=button]):visible`,
  ).all()) {
    const variant = await action.getAttribute('data-ui-action');
    assert(['primary', 'secondary'].includes(variant), `${rule} action needs a shared variant`);
    if (variant === 'primary') primary++;
    const box = await visibleBox(action, `${rule} expected a visible inline action`);
    assert(!previousAction || (ordered(previousAction, box, direction) &&
      Math.abs(previousAction.y + previousAction.height / 2 - box.y - box.height / 2) <= tolerance),
    `${rule} inline actions wrap, overlap, or are visually out of order`);
    previousAction = box;
    await readableLabel(action.locator(label), `${rule} inline control label is missing or clipped`);
    const style = await styleOf(action, [
      'background-color', 'color', 'border-top-width', 'border-top-style', 'border-top-color',
      'border-top-left-radius', 'padding-inline-start', 'padding-inline-end', 'font-size', 'font-weight',
    ]);
    if (actions.has(variant)) {
      assert.deepEqual(style, actions.get(variant), `${rule} mismatched ${variant} action style`);
    }
    actions.set(variant, style);
  }
  assert(primary <= 1, `${rule} more than one primary topbar action`);

  if (folded.length) {
    const trigger = bar.locator(slot('overflow')).and(bar.getByRole('button', { name: /\S/ }));
    await visibleBox(trigger, `${rule} folded controls need a named overflow button`);
    const panel = page.locator('[data-ui-topbar-overflow]');
    assert.equal(await panel.count(), 1, `${rule} missing overflow panel`);
    const panelId = await panel.getAttribute('id');
    assert(panelId && await trigger.getAttribute('aria-controls') === panelId,
      `${rule} overflow button must reference the panel`);
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false', `${rule} overflow starts open`);
    assert(!await panel.isVisible(), `${rule} folded panel starts visible`);
    for (const {role, name} of folded) {
      assert.equal(await bar.getByRole(role, { name, exact: true }).count(), 0,
        `${rule} ${name} should be folded`);
    }
    await trigger.click({ timeout: 2000 });
    for (const {role, name} of folded) {
      const entry = panel.getByRole(role, { name, exact: true });
      await readableLabel(entry.locator(label), `${rule} cannot read ${name} in overflow`);
      assert(await entry.isEnabled(), `${rule} ${name} is disabled in overflow`);
    }
    assert.equal(await trigger.getAttribute('aria-expanded'), 'true', `${rule} overflow did not open`);
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden', timeout: 2000 });
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false', `${rule} overflow did not close`);
  }

  return {
    titleInset: direction === 'rtl'
      ? width - titleBox.x - titleBox.width : titleBox.x,
    titleStyle: await styleOf(titleLabel, ['font-family', 'font-size', 'font-weight', 'line-height']),
    brandWidth: brandBox.width,
    brandHeight: brandBox.height,
    actions,
    positions,
  };
}

export function assertTopbarAlignment(reference, current) {
  const rule = 'UI-25';
  for (const metric of ['titleInset', 'brandWidth', 'brandHeight']) {
    assert(Math.abs(reference[metric] - current[metric]) <= tolerance,
      `${rule} ${metric} differs between routes`);
  }
  for (const [slotName, point] of current.positions) {
    const anchor = reference.positions.get(slotName);
    if (anchor) {
      assert(Math.abs(anchor.x - point.x) <= tolerance && Math.abs(anchor.y - point.y) <= tolerance,
        `${rule} ${slotName} slot position differs between routes`);
    }
  }
  assert.deepEqual(current.titleStyle, reference.titleStyle, `${rule} title styling differs between routes`);
  for (const [variant, style] of current.actions) {
    if (reference.actions.has(variant)) {
      assert.deepEqual(style, reference.actions.get(variant),
        `${rule} ${variant} action styling differs between routes`);
    }
  }
}

export async function assertIcons(items, { set, tabs = false } = {}) {
  const rule = 'UI-26';
  assert(set, `${rule} choose one icon set for the product`);
  const entries = await items.all();
  assert(entries.length, `${rule} expected at least one item to check`);
  for (const entry of entries) {
    const text = entry.locator(label);
    const textBox = await readableLabel(text, `${rule} expected a readable visible label`);
    const name = (await text.textContent()).trim();
    const glyph = entry.locator(icon);
    const omission = await entry.getAttribute('data-ui-icon-omit');
    if (omission?.trim() && !tabs) {
      assert.equal(await glyph.count(), 0, `${rule} ${name} has a redundant icon`);
      continue;
    }

    const glyphBox = await visibleBox(glyph, `${rule} ${name} needs one visible icon`);
    assert.equal(await glyph.getAttribute('data-ui-icon'), set, `${rule} ${name} mixes icon sets`);
    assert.equal(await glyph.getAttribute('aria-hidden'), 'true',
      `${rule} ${name} icon must be decorative beside its label`);
    assert(!await glyph.evaluate((node) =>
      node.matches('[tabindex]:not([tabindex="-1"]), [focusable="true"], a[href], button') ||
      node.querySelector('[tabindex]:not([tabindex="-1"]), [focusable="true"], a[href], button')),
    `${rule} ${name} icon introduces a tab stop`);

    const [direction] = await styleOf(entry, ['direction']);
    const above = tabs && glyphBox.y + glyphBox.height <= textBox.y + tolerance &&
      glyphBox.x < textBox.x + textBox.width && textBox.x < glyphBox.x + glyphBox.width;
    assert(above || ordered(glyphBox, textBox, direction), `${rule} ${name} icon does not lead its label`);
  }
}
