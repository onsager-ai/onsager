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

async function assertIcon(entry, { set, tabs, name, textBox }) {
  const rule = 'UI-26';
  const glyph = entry.locator(icon);
  const omission = await entry.getAttribute('data-ui-icon-omit');
  if (omission?.trim() && !tabs) {
    assert.equal(await glyph.count(), 0, `${rule} ${name} has a redundant icon`);
    return;
  }

  const glyphBox = await visibleBox(glyph, `${rule} ${name} needs one visible icon`);
  assert.equal(await glyph.getAttribute('data-ui-icon'), set, `${rule} ${name} mixes icon sets`);
  assert.equal(await glyph.getAttribute('aria-hidden'), 'true',
    `${rule} ${name} icon must be decorative beside its label`);
  assert(!await glyph.evaluate((node) =>
    node.matches('[tabindex]:not([tabindex="-1"]), [focusable="true"], a[href], button') ||
    node.querySelector('[tabindex]:not([tabindex="-1"]), [focusable="true"], a[href], button')),
  `${rule} ${name} icon introduces a tab stop`);

  if (textBox) {
    const [direction] = await styleOf(entry, ['direction']);
    const above = tabs && glyphBox.y + glyphBox.height <= textBox.y + tolerance &&
      glyphBox.x < textBox.x + textBox.width && textBox.x < glyphBox.x + glyphBox.width;
    assert(above || ordered(glyphBox, textBox, direction), `${rule} ${name} icon does not lead its label`);
  }
  return glyphBox;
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
    await assertIcon(entry, { set, tabs, name, textBox });
  }
}

async function assertTabLabel(text, tab) {
  await readableLabel(text, 'UI-26 expected a readable visible tab label');
  const { x, y, width, height } = tab;
  return text.evaluate((node, bounds) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    const fragments = [...range.getClientRects()].filter((rect) => rect.width && rect.height);
    return {
      x: box.x, y: box.y, width: box.width, height: box.height,
      fits: box.left >= bounds.x - 1 && box.right <= bounds.x + bounds.width + 1 &&
        box.top >= bounds.y - 1 && box.bottom <= bounds.y + bounds.height + 1 &&
        Math.max(...fragments.map((rect) => rect.top)) < Math.min(...fragments.map((rect) => rect.bottom)),
    };
  }, { x, y, width, height });
}

export async function assertMobileTabs(tabs, { set, overflow } = {}) {
  const rule = 'UI-26';
  assert(set, `${rule} choose one icon set for the product`);
  const entries = await tabs.all();
  assert(!overflow || overflow.name?.trim(), `${rule} More needs an accessible name`);
  const primaryCount = entries.length - Number(Boolean(overflow));
  assert(primaryCount >= (overflow ? 3 : 1) && primaryCount <= 4,
    `${rule} expected up to four primary tabs, with More only after three or four primary tabs`);

  const width = await tabs.first().evaluate(() => document.documentElement.clientWidth);
  const [direction] = await styleOf(tabs.first(), ['direction']);
  let previous;
  for (const [index, entry] of entries.entries()) {
    const box = await visibleBox(entry, `${rule} expected a visible mobile tab`);
    assert(box.x >= -tolerance && box.x + box.width <= width + tolerance &&
      (!previous || (ordered(previous, box, direction) &&
        Math.abs(previous.y + previous.height / 2 - box.y - box.height / 2) <= tolerance)),
    `${rule} mobile tabs leave the viewport, wrap, or overlap`);
    previous = box;
    const isOverflow = overflow && index === primaryCount;
    if (isOverflow) {
      assert.equal(await entry.and(overflow.trigger)
        .and(entry.page().getByRole('button', { name: overflow.name, exact: true })).count(), 1,
      `${rule} the last tab must be the named More button`);
    }

    const text = entry.locator(isOverflow ? `${label}:visible` : label);
    const textBox = !isOverflow || await text.count() ? await assertTabLabel(text, box) : undefined;
    const name = textBox ? (await text.textContent()).trim() : overflow.name;
    assert(!textBox || textBox.fits, `${rule} ${name} label must fit its tab on one line`);
    const glyph = await assertIcon(entry, { set, tabs: true, name, textBox });
    assert(glyph.x >= box.x - tolerance && glyph.x + glyph.width <= box.x + box.width + tolerance &&
      glyph.y >= box.y - tolerance && glyph.y + glyph.height <= box.y + box.height + tolerance,
    `${rule} ${name} icon leaves its tab`);
  }

  if (overflow) {
    const { trigger, panel } = overflow;
    const id = await panel.getAttribute('id');
    assert(id && await trigger.getAttribute('aria-controls') === id,
      `${rule} More must reference its overflow panel`);
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false', `${rule} More starts expanded`);
    assert(!await panel.isVisible(), `${rule} More panel starts visible`);

    const primaryLinks = await tabs.evaluateAll((nodes) =>
      nodes.filter((node) => node.matches('a[href]')).map((node) => node.href));
    await trigger.click({ timeout: 2000 });
    await panel.waitFor({ state: 'visible', timeout: 2000 });
    const secondaryLinks = panel.locator('a[href]:visible')
      .and(panel.getByRole('link', { name: /\S/ }).or(panel.getByRole('menuitem', { name: /\S/ })));
    assert(await secondaryLinks.evaluateAll((links, primary) =>
      links.some((link) => link.getAttribute('href').trim() && !primary.includes(link.href)), primaryLinks),
    `${rule} More must reveal a secondary destination`);
    assert.equal(await trigger.getAttribute('aria-expanded'), 'true', `${rule} More did not expand`);
    await trigger.page().keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden', timeout: 2000 });
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false', `${rule} More did not close`);
  }
}

// Runs in the page and can also be called from Safari Web Inspector.
export function measureBottomBar(bar, controlSelector) {
  const visible = (node) => node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    node.getClientRects().length > 0;
  const controls = [...bar.querySelectorAll(controlSelector)].filter(visible);
  const content = controls.flatMap((control) =>
    [...control.querySelectorAll('[data-ui-icon], [data-ui-label]')].filter(visible).map((node) => {
      if (!node.matches('[data-ui-label]')) return node.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect();
    })).filter((rect) => rect.width > 0 && rect.height > 0);

  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-bottom:env(safe-area-inset-bottom, 0px)';
  document.body.append(probe);
  const browserInset = parseFloat(getComputedStyle(probe).paddingBottom);
  probe.remove();

  const barBottom = bar.getBoundingClientRect().bottom;
  return {
    browserInset,
    padding: parseFloat(getComputedStyle(bar).paddingBottom),
    viewportGap: document.documentElement.clientHeight - barBottom,
    controlGap: controls.length
      ? barBottom - Math.max(...controls.map((node) => node.getBoundingClientRect().bottom)) : null,
    contentGap: content.length ? barBottom - Math.max(...content.map((rect) => rect.bottom)) : null,
  };
}

export async function assertBottomBarClearance(bar, {
  controlSelector, normalPadding, controlPadding, simulatedInset,
}) {
  const rule = 'UI-12';
  const gapTolerance = 2; // Layout positions and text ranges can round differently across engines.
  for (const [name, value] of Object.entries({ normalPadding, controlPadding, simulatedInset: simulatedInset === undefined ? 0 : simulatedInset })) {
    assert(Number.isFinite(value) && value >= 0, `${rule} ${name} needs a nonnegative CSS px value`);
  }
  assert(controlSelector, `${rule} expected a selector for the bar's controls`);
  await visibleBox(bar, `${rule} expected one visible bottom bar`);
  const metrics = await bar.evaluate(measureBottomBar, controlSelector);
  const inset = simulatedInset ?? metrics.browserInset;
  const source = simulatedInset === undefined ? 'browser-env' : 'simulated';
  const expected = {
    viewportGap: 0,
    padding: inset + normalPadding,
    controlGap: inset + normalPadding,
    contentGap: inset + normalPadding + controlPadding,
  };
  const failures = Object.entries(expected).filter(([key, target]) =>
    !Number.isFinite(metrics[key]) || Math.abs(metrics[key] - target) > gapTolerance);
  assert.equal(failures.length, 0, `${rule} ${source} inset ${inset} CSS px. ` +
    failures.map(([key, target]) =>
      `${key} measured ${metrics[key] ?? 'missing'}, expected ${target} ± ${gapTolerance} CSS px`).join('; '));
  return { ...metrics, source, inset, expected };
}
