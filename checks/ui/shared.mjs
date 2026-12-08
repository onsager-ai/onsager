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

export async function assertTopbar(page, { brand, back = false }) {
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
  assert.equal(await bar.locator(`${slot('back')}:visible`).count(), Number(back),
    `${rule} wrong Back slot for this route and viewport`);

  const slots = await bar.locator('[data-ui-topbar-slot]:visible').all();
  const order = ['back', 'brand', 'title', 'info', 'controls'];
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
    // The info icon follows the end of the title, which varies with its text.
    if (name !== 'info') positions.set(name, { x: name === 'controls' ? end : start, y: box.y });
    previousIndex = index;
    previousBox = box;
  }

  let selectorStyle;
  let previousSelector;
  for (const selector of await bar.locator(`${slot('controls')} [data-ui-topbar-selector]:visible`).all()) {
    const box = await visibleBox(selector, `${rule} expected a visible primary selector`);
    assert(!previousSelector || (ordered(previousSelector, box, direction) &&
      Math.abs(previousSelector.y + previousSelector.height / 2 - box.y - box.height / 2) <= tolerance),
    `${rule} primary selectors wrap, overlap, or are visually out of order`);
    previousSelector = box;
    await readableLabel(selector.locator(label), `${rule} selector label is missing or clipped`);
    const style = await styleOf(selector, [
      'background-color', 'color', 'border-top-width', 'border-top-style', 'border-top-color',
      'border-top-left-radius', 'padding-inline-start', 'padding-inline-end', 'font-size', 'font-weight',
    ]);
    if (selectorStyle) assert.deepEqual(style, selectorStyle, `${rule} mismatched selector style`);
    selectorStyle = style;
  }

  return {
    titleInset: direction === 'rtl'
      ? width - titleBox.x - titleBox.width : titleBox.x,
    titleStyle: await styleOf(titleLabel, ['font-family', 'font-size', 'font-weight', 'line-height']),
    brandWidth: brandBox.width,
    brandHeight: brandBox.height,
    selectorStyle,
    positions,
  };
}

const controlRoles = [
  'button', 'link', 'combobox', 'listbox', 'tab', 'checkbox', 'radio', 'switch',
  'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'textbox', 'searchbox', 'spinbutton', 'slider',
];
const optionRoles = ['menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'radio', 'checkbox'];
const explanationName = /^(?:about(?: this (?:page|tab))?|page (?:help|info)|关于(?:此页|本页)?|页面说明)$/iu;
const resetName = /^(?:reset|clear|restore defaults?)(?:\b|$)|^(?:重置|清除|清空|恢复默认)/iu;

// ARIA name matching includes aria-labelledby, icon-only actions, and native
// semantics. Limiting the search to controls leaves a page named About valid.
function roles(scope, names, name) {
  return names.map((role) => scope.getByRole(role, name ? { name } : {}))
    .reduce((combined, locator) => combined.or(locator));
}

export async function assertTopbarContents(page, {
  bar = page.locator('[data-ui-topbar]'), resetAliases = resetName, shellNavigation = [],
} = {}) {
  const rule = 'UI-25';
  await visibleBox(bar, `${rule} expected one visible topbar row`);
  const selector = bar.locator(`${slot('controls')} [data-ui-topbar-selector]:visible`);
  const info = bar.locator(`${slot('info')}:visible`);
  const chromeSelectors = [slot('back'), slot('brand'), ...shellNavigation];
  const chrome = bar.locator(chromeSelectors.join(', '));
  const controls = roles(bar, controlRoles).and(bar.locator(':visible'));
  const reset = roles(page, controlRoles, resetAliases);
  const explanation = roles(page, controlRoles, explanationName);
  const named = roles(page, controlRoles, /\S/);
  const disclosed = new Set();
  const panels = [];

  async function inspectMenu(trigger, filter, topLevel = false) {
    const expanded = await trigger.getAttribute('aria-expanded');
    const refs = await trigger.getAttribute('aria-controls');
    if (expanded === null && refs === null) {
      assert(!topLevel || await trigger.evaluate((node) => node.matches('select, input[list]')),
        `${rule} primary selector needs a native selection control or disclosure`);
      return;
    }
    assert(['true', 'false'].includes(expanded) && refs && /^\S+$/.test(refs),
      `${rule} selector disclosure needs aria-expanded and one controlled panel`);
    assert(!disclosed.has(refs), `${rule} repeated selector panel ${refs}`);
    disclosed.add(refs);
    const panel = page.locator(`[id=${JSON.stringify(refs)}]`);
    assert.equal(await panel.count(), 1, `${rule} missing selector panel ${refs}`);
    if (topLevel) panels.push(panel);
    if (expanded === 'false') {
      assert(!await panel.isVisible(), `${rule} closed selector panel ${refs} is visible`);
      await trigger.click({ timeout: 2000 });
    }
    try {
      await panel.waitFor({ state: 'visible', timeout: 2000 });
      assert.equal(await trigger.getAttribute('aria-expanded'), 'true', `${rule} selector ${refs} did not open`);
      for (const entry of await roles(panel, controlRoles).and(panel.locator(':visible')).all()) {
        // Descendants of an open nested panel are checked with that panel's owner.
        if (await entry.evaluate((node, id) => {
          const parentMenu = node.parentElement.closest('[role="menu"], [role="listbox"]');
          return Boolean(parentMenu && parentMenu.id !== id && parentMenu.closest(`[id=${CSS.escape(id)}]`));
        }, refs)) continue;
        const clearsFilter = await entry.and(reset).count() > 0;
        const markedClear = await entry.getAttribute('data-ui-filter-clear') !== null;
        if (clearsFilter || markedClear) {
          assert(filter, `${rule} reset/clear belongs inside its own filter`);
          assert(clearsFilter && markedClear, `${rule} filter clear needs its accessible action name and marker`);
          continue;
        }
        assert(!await entry.and(explanation).count(), `${rule} page explanation belongs by the title or with page content`);
        assert(await entry.and(roles(panel, optionRoles)).and(panel.locator('[data-ui-topbar-choice]')).count(),
          `${rule} selector panel ${refs} contains a secondary control: ${await entry.ariaSnapshot()}`);
        assert(await entry.and(named).count(), `${rule} selector ${refs} contains an unnamed choice`);
        await inspectMenu(entry, filter);
      }
    } finally {
      if (expanded === 'false') {
        // Return the page to the state it had before the audit.
        await page.keyboard.press('Escape');
        await panel.waitFor({ state: 'hidden', timeout: 2000 });
        assert.equal(await trigger.getAttribute('aria-expanded'), 'false', `${rule} selector ${refs} did not close`);
      }
    }
  }

  const standalone = [];
  for (const entry of await controls.all()) {
    if (await entry.and(chrome.or(chrome.locator('*'))).count()) continue;
    if (!await entry.evaluate((node) => node.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) continue;
    if (await entry.and(selector).count()) {
      assert(await entry.and(named).count(), `${rule} primary selector needs an accessible name`);
      assert(!await entry.and(reset).count(), `${rule} reset/clear cannot itself be a primary selector`);
      assert(!await entry.and(explanation).count(), `${rule} page explanation cannot be a primary selector`);
      await inspectMenu(entry, await entry.getAttribute('data-ui-topbar-filter') !== null, true);
    } else if (!await entry.and(info).count()) {
      standalone.push(entry);
    }
  }

  const unexpected = [];
  for (const entry of standalone) {
    let inMenu = false;
    for (const panel of panels) {
      if (await entry.and(panel.locator('*')).count()) inMenu = true;
    }
    if (!inMenu) unexpected.push((await entry.ariaSnapshot()).trim());
  }
  assert(!unexpected.length, `${rule} standalone topbar controls: ${unexpected.join('; ')}`);

  const strayText = await bar.evaluate((row, allowedSlots) => {
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode;
      const parent = text.parentElement;
      if (!text.textContent.trim() || parent.closest(allowedSlots) ||
          !parent.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const box = range.getBoundingClientRect();
      if (box.width > 1 && box.height > 1) return text.textContent.trim();
    }
    return null;
  }, [...chromeSelectors, slot('title'), slot('info'), '[data-ui-topbar-selector]', '[data-ui-freshness="page"]', '[role="menu"]', '[role="listbox"]', 'svg'].join(', '));
  assert(!strayText, `${rule} text outside the page title and primary selectors: ${strayText}`);

  if (await info.count()) {
    const trigger = info.and(bar.getByRole('button', { name: /\S/ }));
    const button = await visibleBox(trigger, `${rule} title info needs an accessible button`);
    assert(!await trigger.and(reset).count(), `${rule} reset/clear cannot be the title info button`);
    const icon = await visibleBox(trigger.locator('svg, [data-ui-info-icon]:not(svg)'), `${rule} title info needs one icon`);
    assert(icon.width <= 24 && icon.height <= 24, `${rule} title info icon exceeds 24 CSS px`);
    const title = await visibleBox(bar.locator(slot('title')), `${rule} title info needs the page title`);
    const gap = Math.max(button.x - (title.x + title.width), title.x - (button.x + button.width));
    assert(gap >= -tolerance && gap <= 12 &&
      button.y < title.y + title.height && title.y < button.y + button.height,
    `${rule} info button must sit beside the page title`);
    assert(!await trigger.evaluate((node) => {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = walker.currentNode;
        if (!text.textContent.trim() || text.parentElement.closest('svg')) continue;
        const range = document.createRange();
        range.selectNodeContents(text);
        const { width, height } = range.getBoundingClientRect();
        if (width > 1 && height > 1) return true;
      }
      return false;
    }), `${rule} title info must be icon-only`);
  }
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
  if (reference.selectorStyle && current.selectorStyle) {
    assert.deepEqual(current.selectorStyle, reference.selectorStyle, `${rule} selector styling differs between routes`);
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

// Each fixture binds the request made by the app's ordinary load or refresh.
// Keep it pending until the assertion has observed the actual browser state.
async function withHeldRefreshes(page, run) {
  const routes = [];
  try {
    await run(async ({ url, start }) => {
      const captured = Promise.withResolvers();
      let held;
      let released = false;
      const capture = (route) => {
        if (held) return route.fallback();
        held = route;
        captured.resolve();
      };
      // Playwright can continue requests in flight when it removes the last
      // route. Keep the handlers installed even after their first match.
      await page.route(url, capture);
      routes.push({
        abort: async () => { if (held && !released) await held.abort(); },
        unroute: () => page.unroute(url, capture),
      });
      const timer = setTimeout(() => captured.reject(new Error(`No refresh request matched ${url}`)), 5000);
      try {
        await Promise.all([captured.promise, start()]);
      } finally {
        clearTimeout(timer);
      }
      return async (reply) => {
        released = true;
        await held.fulfill(reply);
        return held.request();
      };
    });
  } finally {
    try {
      await Promise.all(routes.map(({ abort }) => abort()));
    } finally {
      await Promise.all(routes.map(({ unroute }) => unroute()));
    }
  }
}

// Read after DOM changes and at paint boundaries so a value that disappears
// and returns before the next Playwright assertion can still fail the journey.
function startRefreshObservation({ selector, kind, allowed = [], unavailable }) {
  let violation;
  let frame;
  const visible = (css) => [...document.querySelectorAll(css)].filter((node) =>
    node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0);
  const read = () => {
    const elements = visible(selector);
    if (kind === 'progress' && elements.length !== 1) {
      violation ??= 'progress line disappeared with requests pending';
    }
    if (kind === 'value') {
      const text = elements.map((node) => node.innerText.trim()).join(' ');
      if (elements.length !== 1 || !allowed.includes(text) || visible(unavailable).length > 0) {
        violation ??= `expected a retained value and no unavailable state, saw ${JSON.stringify(text)}`;
      }
    }
    if (kind === 'initial' && elements.length) {
      violation ??= 'unavailable appeared before the first request failed';
    }
  };
  const tick = () => {
    read();
    frame = requestAnimationFrame(tick);
  };
  const observer = new MutationObserver(read);
  observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  tick();
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    return violation;
  };
}

async function observeRefresh(page, options) {
  const stop = await page.evaluateHandle(startRefreshObservation, options);
  return async () => {
    try {
      return await stop.evaluate((read) => read());
    } finally {
      await stop.dispose();
    }
  };
}

async function observePaints(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function requireText(locator, expected, message) {
  await visibleBox(locator, message);
  assert.equal((await locator.innerText()).trim(), expected, message);
}

export async function assertRefreshKeepsValue(page, {
  value, stale, unavailable, firstValue, recoveredValue, load, refresh, initialReply, recoveryReply,
}) {
  const rule = 'UI-09';
  const failure = { status: 503 };
  const valueLabel = page.locator(value);
  const staleLabel = page.locator(stale).and(page.locator(':visible'));
  const unavailableLabel = page.locator(unavailable).and(page.locator(':visible'));
  const displayedValue = (expected) => valueLabel.filter({
    hasText: new RegExp(`^\\s*${RegExp.escape(expected)}\\s*$`),
  });
  await withHeldRefreshes(page, async (hold) => {
    let release = await hold(load);
    await release(initialReply);
    await displayedValue(firstValue).waitFor({ state: 'visible' });
    await requireText(valueLabel, firstValue, `${rule} expected the seeded value`);
    assert.equal(await unavailableLabel.count() + await staleLabel.count(), 0,
      `${rule} unexpected stale or unavailable state after initial success`);

    let stop = await observeRefresh(page, { selector: value, kind: 'value', allowed: [firstValue], unavailable });
    let violation;
    try {
      release = await hold(refresh);
      await observePaints(page);
      await requireText(valueLabel, firstValue, `${rule} pending refresh lost the last good value`);
      assert.equal(await unavailableLabel.count(), 0, `${rule} unavailable during pending refresh`);
      await release(failure);
      await staleLabel.waitFor({ state: 'visible' });
      await requireText(valueLabel, firstValue, `${rule} failed refresh lost the last good value`);
      assert.equal(await unavailableLabel.count(), 0, `${rule} unavailable despite a prior value`);
    } finally {
      violation = await stop();
    }
    assert(!violation, `${rule} ${violation}`);

    stop = await observeRefresh(page, {
      selector: value, kind: 'value', allowed: [firstValue, recoveredValue], unavailable,
    });
    try {
      release = await hold(refresh);
      await observePaints(page);
      await requireText(valueLabel, firstValue, `${rule} pending recovery lost the last good value`);
      await release(recoveryReply);
      await displayedValue(recoveredValue).waitFor({ state: 'visible' });
      await staleLabel.waitFor({ state: 'hidden' });
      assert.equal(await unavailableLabel.count(), 0, `${rule} unavailable after recovery`);
    } finally {
      const violation = await stop();
      assert(!violation, `${rule} ${violation}`);
    }

    await page.addInitScript(`window.__onsagerStopInitialObservation =
      (${startRefreshObservation})(${JSON.stringify({ selector: unavailable, kind: 'initial' })});`);
    release = await hold(load);
    try {
      await observePaints(page);
      assert.equal(await unavailableLabel.count(), 0, `${rule} unavailable during first load`);
      assert.equal(await staleLabel.count(), 0, `${rule} stale state without a prior value`);
    } finally {
      const violation = await page.evaluate(() => window.__onsagerStopInitialObservation());
      assert(!violation, `${rule} ${violation}`);
    }
    await release(failure);
    await unavailableLabel.waitFor({ state: 'visible' });
    assert.equal(await staleLabel.count(), 0, `${rule} initial failure marked nonexistent data stale`);
  });
}

export async function assertTopbarFreshness(page, {
  bar = page.locator('[data-ui-topbar]'),
  content = page.getByRole('main'),
  titleSelector = slot('title'),
  freshnessSelector = '[data-ui-freshness="page"]',
  updatedText = /^Updated(?:\s|…)/iu,
} = {}) {
  const rule = 'UI-25';
  const row = await visibleBox(bar, `${rule} expected one visible topbar`);
  const title = await visibleBox(bar.locator(titleSelector), `${rule} expected the page title`);
  const main = await visibleBox(content, `${rule} expected substantive content`);
  const freshness = bar.locator(freshnessSelector).and(bar.getByText(updatedText));
  const update = await readableLabel(freshness, `${rule} page freshness belongs in the topbar`);
  assert(update.x >= row.x - tolerance && update.x + update.width <= row.x + row.width + tolerance &&
    update.y >= row.y - tolerance && update.y + update.height <= row.y + row.height + tolerance &&
    update.y < title.y + title.height && title.y < update.y + update.height,
  `${rule} page freshness must share the title row`);

  for (const candidate of await page.getByText(updatedText).all()) {
    if (await candidate.and(bar.locator('*')).count()) continue;
    const aboveContent = await candidate.evaluate((node, top) => {
      const box = node.getBoundingClientRect();
      return node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        !node.closest('[role="tooltip"]') && box.top < top && box.height > 0;
    }, main.y);
    assert(!aboveContent, `${rule} standalone freshness row above content`);
  }
  assert.equal(await page.locator(freshnessSelector).and(page.locator(':visible')).count(), 1,
    `${rule} expected one page freshness label`);
}

export async function assertRefreshProgress(page, {
  progress, bar = page.locator('[data-ui-topbar]'), first, second,
  edge = 'top', completionOrder = 'older-first',
}) {
  const rule = 'UI-14';
  assert(['top', 'topbar-bottom'].includes(edge), `${rule} unknown progress edge ${edge}`);
  assert(['older-first', 'newer-first'].includes(completionOrder), `${rule} unknown completion order ${completionOrder}`);
  const line = page.locator(progress);
  async function checkLine() {
    const box = await visibleBox(line, `${rule} missing progress line with requests pending`);
    const topbar = await visibleBox(bar, `${rule} expected one visible topbar`);
    const painted = await line.evaluate((node) => {
      const style = getComputedStyle(node);
      return style.backgroundImage !== 'none' ||
        (style.backgroundColor !== 'transparent' && style.backgroundColor !== 'rgba(0, 0, 0, 0)') ||
        (node.matches('progress') && style.appearance !== 'none');
    });
    assert(painted, `${rule} refresh progress line has no visible paint`);
    const aligned = edge === 'topbar-bottom'
      ? Math.abs(box.y + box.height - topbar.y - topbar.height) <= tolerance &&
        box.x >= topbar.x - tolerance && box.x + box.width <= topbar.x + topbar.width + tolerance
      : Math.min(Math.abs(box.y), Math.abs(box.y - topbar.y)) <= tolerance;
    const placement = edge === 'topbar-bottom' ? 'at the bottom edge of the topbar' : 'at the top';
    assert(box.height <= 4 && box.width > box.height && aligned,
      `${rule} refresh progress must be a thin line ${placement}`);
    const moves = await line.evaluate((node) => matchMedia('(prefers-reduced-motion: reduce)').matches &&
      node.getAnimations({ subtree: true }).some((animation) => animation.playState === 'running'));
    assert(!moves, `${rule} refresh progress moves with reduced motion enabled`);
  }
  await withHeldRefreshes(page, async (hold) => {
    assert(!await line.isVisible(), `${rule} progress is visible while idle`);
    const releaseFirst = await hold(first);
    await observePaints(page);
    await checkLine();
    const stop = await observeRefresh(page, { selector: progress, kind: 'progress' });
    let remaining;
    try {
      const releaseSecond = await hold(second);
      await checkLine();
      const requests = [[first, releaseFirst], [second, releaseSecond]];
      if (completionOrder === 'newer-first') requests.reverse();
      const [[completed, releaseCompleted], pending] = requests;
      remaining = pending;
      await completed.settled(await releaseCompleted(completed.reply));
      await observePaints(page);
      await checkLine();
    } finally {
      const violation = await stop();
      assert(!violation, `${rule} ${violation}`);
    }
    const [pending, releasePending] = remaining;
    await pending.settled(await releasePending(pending.reply));
    await line.waitFor({ state: 'hidden' });
  });
}

export async function assertOwnerContent(page, { announcements, title, sentinels }) {
  const rule = 'UI-19';
  const accessible = await page.locator('body').ariaSnapshot();
  // Playwright's snapshot does not serialize accessible descriptions or every tooltip.
  const metadata = await page.locator('[aria-describedby], [title]').evaluateAll((nodes) =>
    nodes.flatMap((node) => {
      const disclosure = node.closest('details:not([open])');
      if (disclosure && node !== disclosure && !disclosure.querySelector(':scope > summary')?.contains(node)) return [];
      if (!node.checkVisibility({ visibilityProperty: true })) return [];

      const title = node.getAttribute('title') ?? '';
      const descriptionIds = node.closest('[aria-hidden="true"], [inert]')
        ? [] : (node.getAttribute('aria-describedby') ?? '').match(/\S+/g) ?? [];
      const description = descriptionIds.map((id) => node.getRootNode().getElementById(id)?.textContent ?? '')
        .join(' ').replace(/\s+/g, ' ').trim();
      return [['title', title], ['aria-describedby', description]];
    }));
  for (const sentinel of sentinels) {
    for (const [source, text] of metadata) {
      assert(!text.includes(sentinel), `${rule} owner content exposes ${JSON.stringify(sentinel)} in ${source}`);
    }
    const matches = await page.getByText(sentinel, { exact: false }).all();
    const visible = await Promise.all(matches.map((match) => match.evaluate((node) => {
      const disclosure = node.closest('details:not([open])');
      if (disclosure && node !== disclosure && !disclosure.querySelector(':scope > summary')?.contains(node)) return false;
      return node.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
    })));
    assert(!visible.includes(true) && !accessible.includes(sentinel),
      `${rule} owner content exposes ${JSON.stringify(sentinel)}`);
  }

  const summaries = announcements.and(page.locator(':visible'));
  if (!await summaries.count()) return;
  await requireText(summaries, title, `${rule} expected one plain announcement title`);
  const expanded = await summaries.evaluate((node) => Boolean(
    node.matches('details[open], [aria-expanded="true"]') ||
      node.querySelector('details[open], [aria-expanded="true"]'),
  ));
  assert(!expanded, `${rule} owner announcement is expanded`);
}

export async function assertStatusIcon(page, {
  status, warning, neutralMessage = 'Nothing needs you', attentionMessage, showAttention,
}) {
  const rule = 'UI-05';
  const warnings = status.locator(warning);
  const message = (text) => page.getByText(text, { exact: true }).and(status.or(status.locator('*')));
  await visibleBox(message(neutralMessage), `${rule} expected the neutral message`);
  assert.equal(await warnings.and(page.locator(':visible')).count(), 0,
    `${rule} neutral status shows a warning icon`);

  await showAttention();
  await message(attentionMessage).waitFor({ state: 'visible' });
  await visibleBox(warnings, `${rule} attention status needs its matching icon`);
  assert.equal(await message(neutralMessage).and(page.locator(':visible')).count(), 0,
    `${rule} neutral message remains alongside attention`);
}
