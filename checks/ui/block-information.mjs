const visible = (scope, selector) => scope.locator(selector).and(scope.locator(':visible'));

function snapshot(elements) {
  return elements.flatMap((element) => {
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
      if (Number(getComputedStyle(ancestor).opacity) === 0) return [];
    }
    const { height } = element.getBoundingClientRect();
    return [{
      text: element.innerText.replace(/\s+/gu, ' ').trim().slice(0, 180),
      element: element.localName + (element.id ? '#' + element.id : '') +
        [...element.classList].slice(0, 4).map((name) => '.' + name).join(''),
      height: Math.round(height * 10) / 10,
    }];
  });
}

// Bind only known status presentations and semantically equivalent metric locations.
export async function checkBlockInformation(page, { states = [], metrics = [] }) {
  const findings = [];
  const observations = [];
  for (const { id, selector, state, maxHeight, fullCard, reason, required } of states) {
    if (!['empty', 'ok', 'unavailable'].includes(state) || !Number.isFinite(maxHeight) || maxHeight <= 0) {
      throw new Error(`Invalid state or compact height for ${id}`);
    }
    const blocks = visible(page, selector);
    const captured = [];
    for (const block of await blocks.all()) {
      const [evidence] = await block.evaluateAll(snapshot);
      if (!evidence) continue;

      const card = fullCard ? await block.evaluate((el, css) => el.matches(css), fullCard) : false;
      const explanation = reason instanceof RegExp
        ? evidence.text.match(reason)?.[0] ?? ''
        : reason ? (await visible(block, reason).evaluateAll(snapshot))
          .map(({ text }) => text).filter((text) => /[\p{L}\p{N}]/u.test(text)).join(' ') : '';
      captured.push({ ...evidence, card, ...(state === 'unavailable' && { reason: explanation }) });
      if (card || evidence.height > maxHeight) {
        findings.push({ code: 'status-needs-compact-row', id, selector, state, maxHeight, card, ...evidence });
      }
      if (state === 'unavailable' && !explanation) {
        findings.push({ code: 'unavailable-needs-visible-reason', id, selector, ...evidence });
      }
    }
    observations.push({ id, selector, state, blocks: captured });
    if (required && captured.length === 0) findings.push({ code: 'required-binding-missing', id, selector });
  }
  for (const { key, selector, required } of metrics) {
    const blocks = (await visible(page, selector).evaluateAll(snapshot))
      .filter(({ text }) => text.length > 0);
    observations.push({ key, selector, blocks });
    if (required && blocks.length === 0) {
      findings.push({ code: 'required-binding-missing', key, selector });
    }
    if (blocks.length > 1) findings.push({ code: 'duplicate-metric', key, selector, blocks });
  }
  const { pathname, hash } = new URL(page.url());
  return { route: pathname + hash, viewport: page.viewportSize(), observations, findings };
}

// The product supplies its installed browser and candidate URL. This driver is
// also usable as a cli/invoke command, with its JSON recorded on stdout.
export async function runBlockInformation(browserType, cases) {
  const browser = await browserType.launch();
  try {
    const results = [];
    for (const { url, ready, viewport, colorScheme, ...bindings } of cases) {
      const page = await browser.newPage({ viewport, colorScheme, serviceWorkers: 'block' });
      try {
        const response = await page.goto(url);
        if (!response?.ok()) throw new Error(`Candidate did not serve ${url} (${response?.status()})`);
        await page.locator(ready).waitFor({ state: 'visible', timeout: 10_000 });
        results.push({ colorScheme, ...await checkBlockInformation(page, bindings) });
      } finally {
        await page.close();
      }
    }
    console.log(JSON.stringify(results));
    process.exitCode = Number(results.some(({ findings }) => findings.length > 0));
  } finally {
    await browser.close();
  }
}
