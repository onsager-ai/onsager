import assert from 'node:assert/strict';
import { describe, test, before, after } from 'node:test';
import { chromium, webkit } from 'playwright';
import {
  assertBottomBarClearance, assertIcons, assertMobileTabs, assertRouteCoverage,
  assertSharedShell, assertTopbar, assertTopbarAlignment,
} from './shared.mjs';

const brand = 'sample';
const set = 'sample-outline';
const folded = ['Quality', '24h', 'About', 'Reset'].map((name) => ({ role: 'button', name }));
const label = (text) => `<span data-ui-label>${text}</span>`;
const glyph = `<svg data-ui-icon="${set}" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
  <path d="M2 8h12M8 2v12" stroke="currentColor"/>
</svg>`;
const action = (name) => `<button data-ui-action="secondary">${label(name)}</button>`;
const menuAction = (name) => `<button>${glyph}${label(name)}</button>`;
const routeTitles = new Map([['/analytics', 'Analytics and delivery history'], ['/pending', 'Pending']]);

function fixture(title, phone) {
  return `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    html { color-scheme: light dark; }
    body { margin: 0; font: 16px system-ui; }
    header, main, nav { padding: 12px; }
    header, [data-ui-topbar-slot="controls"], h1, h2, nav a {
      display: flex; align-items: center; gap: 8px;
    }
    header { align-items: flex-start; border-bottom: 1px solid; }
    [data-ui-topbar-slot="brand"], header h1 { padding-top: 6px; }
    header h1 { min-width: 0; flex: 1; margin: 0; font: 600 24px/1.25 system-ui; }
    svg { flex: none; }
    button, nav a { min-height: 44px; }
    button { color: CanvasText; background: Canvas; border: 1px solid; border-radius: 8px; padding-inline: 12px; font: inherit; }
    nav { display: flex; gap: 12px; }
    nav a { justify-content: center; color: inherit; }
    @media (max-width: 720px) { nav a { flex-direction: column; } }
    #controls-panel { position: absolute; top: 78px; inset-inline-end: 12px; background: Canvas; }
    #controls-panel button { display: flex; align-items: center; gap: 8px; margin: 4px; }
  </style>
  <div data-ui-shell>
  <header data-ui-topbar>
    <span data-ui-topbar-slot="brand" data-ui-brand="${brand}" aria-label="Sample product">◆</span>
    <h1 data-ui-topbar-slot="title" data-ui-page-header>${glyph}${label(title)}</h1>
    ${phone
      ? '<button data-ui-topbar-slot="overflow" aria-controls="controls-panel" aria-expanded="false">More controls</button>'
      : `<div data-ui-topbar-slot="controls">${folded.map(({name}) => action(name)).join('')}</div>`}
  </header>
  ${phone ? `<div data-ui-topbar-overflow id="controls-panel" hidden>
    ${folded.map(({name}) => menuAction(name)).join('')}
  </div>` : ''}
  <main>
    <p data-ui-freshness>Updated just now</p>
    <h2>${glyph}${label('Overview')}</h2>
    <section aria-label="Publication list">
      <header class="publication-head">
        <h2 data-ui-icon-omit="The adjacent heading already identifies the context">${label('Details')}</h2>
      </header>
      <nav aria-label="Publication filters"><a href="#posts">${glyph}${label('Posts')}</a></nav>
    </section>
  </main>
  <nav data-ui-navigation aria-label="Pages">
    <a href="/lanes">${glyph}${label('Lanes')}</a>
    <a href="/more">${glyph}${label('More')}</a>
  </nav>
  </div>
  <script>
  (() => {
    const trigger = document.querySelector('[aria-controls]');
    const panel = document.querySelector('#controls-panel');
    trigger?.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      trigger.setAttribute('aria-expanded', String(!panel.hidden));
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && panel && !panel.hidden) trigger.click();
    });
  })();
  </script></html>`;
}

const bottomOptions = { controlSelector: '.tab', normalPadding: 4, controlPadding: 4 };

function bottomBar(primaryCount = 3, more = true) {
  const destinations = ['Home', 'Inbox', 'Analytics', 'Lanes'];
  return `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <style>
    html { color-scheme: light dark; --bottom-inset: env(safe-area-inset-bottom, 0px); }
    body { margin: 0; font: 15px/18px system-ui; }
    nav { position: fixed; inset: auto 0 0; padding: 4px 8px calc(4px + var(--bottom-inset)); background: Canvas; }
    .tabs { display: flex; gap: 4px; }
    .tab {
      display: flex; flex-direction: column; align-items: center; justify-content: end; gap: 2px;
      box-sizing: border-box; flex: 1; min-width: 0; height: 48px; padding: 0 0 4px;
      border: 0; background: Canvas; color: CanvasText; font: inherit; text-decoration: none;
    }
    .tab svg { flex: none; }
    #extra { position: fixed; right: 8px; bottom: calc(65px + var(--bottom-inset)); background: Canvas; }
  </style>
  <nav aria-label="Pages">
    <div class="tabs">
      ${destinations.slice(0, primaryCount).map((name) =>
        `<a class="tab" href="#${name.toLowerCase()}" aria-label="${name}">${glyph}${label(name)}</a>`).join('')}
      ${more ? `<button class="tab" aria-label="More" aria-controls="extra" aria-expanded="false">${glyph}</button>` : ''}
    </div>
  </nav>
  <div id="extra" role="menu" hidden><a href="#settings" role="menuitem">Settings</a></div>
  <script>
    (() => {
      const trigger = document.querySelector('button');
      const panel = document.querySelector('#extra');
      trigger?.addEventListener('click', () => {
        panel.hidden = !panel.hidden;
        trigger.setAttribute('aria-expanded', String(!panel.hidden));
      });
      document.addEventListener('keydown', ({ key }) => {
        if (key === 'Escape' && !panel.hidden) trigger.click();
      });
    })();
  </script></html>`;
}

function tabOptions(page) {
  return {
    set,
    overflow: { trigger: page.locator('nav button'), panel: page.getByRole('menu', { includeHidden: true }), name: 'More' },
  };
}

async function onPage(browser, width, colorScheme, run) {
  const page = await browser.newPage({ viewport: { width, height: 800 }, colorScheme });
  try {
    await run(page);
  } finally {
    await page.close();
  }
}

for (const engine of [chromium, webkit]) {
  describe(engine.name(), () => {
    let browser;
    before(async () => { browser = await engine.launch(); });
    after(async () => { await browser?.close(); });

    for (const width of [360, 390, 1280]) {
      const phone = width < 720;
      for (const theme of ['light', 'dark']) {
        test(`${width}px ${theme} passes both rules across two routes`, async () => {
          await onPage(browser, width, theme, async (page) => {
            const options = { brand, folded: phone ? folded : [] };
            const covered = [];
            let reference;
            for (const route of ['/analytics', '/pending']) {
              await page.setContent(fixture(routeTitles.get(route), phone));
              await assertSharedShell(page);
              const current = await assertTopbar(page, options);
              if (reference) assertTopbarAlignment(reference, current);
              else reference = current;
              await assertIcons(page.getByRole('heading'), { set });
              await assertIcons(page.getByRole('navigation', { name: 'Pages' }).getByRole('link'), { set, tabs: phone });
              if (phone) {
                await page.getByRole('button', { name: 'More controls' }).click();
                await assertIcons(page.locator('[data-ui-topbar-overflow]').getByRole('button'), { set });
              }
              covered.push(route);
            }
            assertRouteCoverage(routeTitles.keys(), covered);
          });
        });
      }
    }

    for (const theme of ['light', 'dark']) {
      test(`UI-12 accepts native zero and rejects wrong clearance with simulated insets in ${theme}`, async () => {
        await onPage(browser, 390, theme, async (page) => {
          await page.setContent(bottomBar());
          const bar = page.getByRole('navigation');
          const native = await assertBottomBarClearance(bar, bottomOptions);
          assert.equal(native.source, 'browser-env');
          assert.equal(native.inset, 0);

          for (const simulatedInset of [0, 34]) {
            const injection = await page.addStyleTag({ content: `:root { --bottom-inset: ${simulatedInset}px }` });
            const options = { ...bottomOptions, simulatedInset };
            const metrics = await assertBottomBarClearance(bar, options);
            assert.equal(metrics.source, 'simulated');
            assert.equal(metrics.inset, simulatedInset);
            assert.equal(metrics.browserInset, 0);
            assert.equal(metrics.padding, 4 + simulatedInset);
            assert.equal(metrics.controlGap, metrics.padding);

            for (const [style, failure] of [
              ['nav { padding-bottom: calc(12px + var(--bottom-inset)) }', /padding measured/],
              ['nav { padding-bottom: calc(var(--bottom-inset) - 4px) }', /padding measured/],
              ['.tabs { margin-bottom: 9px }', /controlGap measured/],
              ['.tab { padding-bottom: 12px }', /contentGap measured/],
              ['.tab { position: relative; top: 8px }', /controlGap measured/],
              ['.tab { padding-bottom: 0 }', /contentGap measured/],
              ['nav { bottom: 9px }', /viewportGap measured/],
            ]) {
              const defect = await page.addStyleTag({ content: style });
              await assert.rejects(assertBottomBarClearance(bar, options), failure);
              await defect.evaluate((node) => node.remove());
            }
            if (simulatedInset) {
              for (const style of [
                'nav { padding-bottom: calc(4px + 2 * var(--bottom-inset)) }',
                'nav { padding-bottom: 4px }',
                'nav { padding-bottom: calc(4px + min(14px, var(--bottom-inset))) }',
              ]) {
                const defect = await page.addStyleTag({ content: style });
                await assert.rejects(assertBottomBarClearance(bar, options), /padding measured/);
                await defect.evaluate((node) => node.remove());
              }
            }
            await injection.evaluate((node) => node.remove());
          }
        });
      });

      test(`UI-26 requires a fitting label on each primary tab and verifies More in ${theme}`, async () => {
        await onPage(browser, 390, theme, async (page) => {
          const tabs = page.locator('.tab');
          for (const primaryCount of [3, 4]) {
            await page.setContent(bottomBar(primaryCount));
            await assertMobileTabs(tabs, tabOptions(page));

            for (let i = 0; i < primaryCount; i++) {
              const text = tabs.nth(i).locator('[data-ui-label]');
              await text.evaluate((node) => node.style.display = 'none');
              await assert.rejects(assertMobileTabs(tabs, tabOptions(page)), /readable visible tab label/);
              await text.evaluate((node) => node.removeAttribute('style'));
            }
          }

          await page.setContent(bottomBar(4, false));
          await assertMobileTabs(tabs, { set });
          await tabs.last().locator('[data-ui-label]').evaluate((node) => node.textContent = 'A label much too long');
          await assert.rejects(assertMobileTabs(tabs, { set }), /label must fit its tab on one line/);
          await page.setContent(bottomBar());
          await tabs.last().evaluate((node) => node.removeAttribute('aria-label'));
          await assert.rejects(assertMobileTabs(tabs, tabOptions(page)), /last tab must be the named More button/);
          await page.setContent(bottomBar());
          await page.locator('#extra a').evaluate((node) => node.setAttribute('href', '#home'));
          await assert.rejects(assertMobileTabs(tabs, tabOptions(page)), /More must reveal a secondary destination/);
        });
      });
    }

    test('UI-25 rejects crowded titles and filters, missing brand, and misplaced freshness', async () => {
      await onPage(browser, 390, 'light', async (page) => {
        await page.setContent(fixture('Analytics', true));
        const clipped = 'max-width:52px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
        await page.locator('h1 [data-ui-label]').evaluate((node, style) => node.style.cssText = style, clipped);
        await assert.rejects(assertTopbar(page, { brand, folded }), /UI-25 page title is missing or clipped/);
        await page.locator('h1 [data-ui-label]').evaluate((node) => node.removeAttribute('style'));
        await page.locator('[data-ui-topbar]').evaluate((node, html) => {
          node.querySelector('[aria-controls]').insertAdjacentHTML('beforebegin', html);
        }, `<div data-ui-topbar-slot="controls">
          <button data-ui-action="secondary"><span data-ui-label style="display:block;${clipped}">Quality picker</span></button>
        </div>`);
        await assert.rejects(assertTopbar(page, { brand, folded }), /UI-25 inline control label is missing or clipped/);
        await page.setContent(fixture('Settings', true));
        await page.locator('[data-ui-topbar]').evaluate((node) => node.append(document.querySelector('[data-ui-freshness]')));
        await assert.rejects(assertTopbar(page, { brand, folded }), /UI-25 freshness belongs with page content/);
        await page.locator('main').evaluate((node) => node.append(document.querySelector('[data-ui-freshness]')));
        await page.locator('[data-ui-brand]').evaluate((node) => node.remove());
        await assert.rejects(assertTopbar(page, { brand, folded }), /UI-25 (wrong product brand|missing a product brand)/);
      });
    });

    test('UI-25 rejects route alignment drift, mismatched actions, and missing overflow entries', async () => {
      await onPage(browser, 390, 'light', async (page) => {
        await page.setContent(fixture('Analytics', true));
        const reference = await assertTopbar(page, { brand, folded });
        await page.setContent(fixture('Pending', true));
        await page.locator('[data-ui-topbar]').evaluate((node) => node.style.paddingInlineStart = '25px');
        const shifted = await assertTopbar(page, { brand, folded });
        assert.throws(() => assertTopbarAlignment(reference, shifted), /UI-25 titleInset differs/);
        await page.locator('[data-ui-topbar]').evaluate((node) => node.removeAttribute('style'));
        await page.locator('[data-ui-topbar-slot="overflow"]').evaluate((node) => node.style.marginTop = '2px');
        const shiftedSlot = await assertTopbar(page, { brand, folded });
        assert.throws(() => assertTopbarAlignment(reference, shiftedSlot), /UI-25 overflow slot position differs/);
        await page.getByText('Quality', { exact: true }).evaluate((node) => node.remove());
        await assert.rejects(assertTopbar(page, { brand, folded }), /UI-25 cannot read Quality in overflow/);

        await page.setViewportSize({ width: 1280, height: 800 });
        await page.setContent(fixture('Analytics', false));
        await page.getByRole('button', { name: 'Reset' }).evaluate((node) => node.style.backgroundColor = '#1b1b1b');
        await assert.rejects(assertTopbar(page, { brand }), /UI-25 mismatched secondary action style/);
      });
    });

    test('UI-25 rejects route-owned app chrome and missing shared components', async () => {
      await onPage(browser, 390, 'light', async (page) => {
        await page.setContent(fixture('Analytics', true));
        const outlet = page.getByRole('main');
        const options = { chromeSelectors: ['.sample-primary-nav'] };
        await assertSharedShell(page, options);
        for (const duplicate of [
          '<header>Page toolbar</header>',
          '<div data-ui-page-header>Route title</div>',
          '<div data-ui-topbar>Route toolbar</div>',
          '<nav data-ui-navigation>Route nav</nav>',
          '<div><nav class="sample-primary-nav">Nested app nav</nav></div>',
        ]) {
          await outlet.evaluate((node, html) => node.insertAdjacentHTML('afterbegin', html), duplicate);
          await assert.rejects(assertSharedShell(page, options), /UI-25 route outlet contains app chrome/);
          await outlet.evaluate((node) => node.firstElementChild.remove());
        }
        await outlet.evaluate((node) => node.insertAdjacentHTML('afterbegin', '<div data-ui-shell></div>'));
        await assert.rejects(assertSharedShell(page, options), /UI-25 expected one shared page shell/);
        await outlet.evaluate((node) => node.firstElementChild.remove());
        await page.locator('[data-ui-navigation]').evaluate((node) => node.removeAttribute('data-ui-navigation'));
        await assert.rejects(assertSharedShell(page, options), /UI-25 expected one visible shared app navigation/);
        await page.locator('[data-ui-shell]').evaluate((node) => node.removeAttribute('data-ui-shell'));
        await assert.rejects(assertSharedShell(page, options), /UI-25 expected one shared page shell/);
      });
    });

    test('UI-26 rejects unlabeled tabs and missing, trailing, or accessible duplicate icons', async () => {
      await onPage(browser, 390, 'dark', async (page) => {
        await page.setContent(fixture('Analytics', true));
        const tabs = page.getByRole('navigation', { name: 'Pages' }).getByRole('link');
        await tabs.first().locator('[data-ui-label]').evaluate((node) => node.style.display = 'none');
        await assert.rejects(assertIcons(tabs, { set, tabs: true }), /UI-26 expected a readable visible label/);
        const heading = page.getByRole('heading', { name: 'Analytics' });
        await heading.locator('svg').evaluate((node) => node.remove());
        await assert.rejects(assertIcons(heading, { set }), /UI-26 Analytics needs one visible icon/);
        await heading.evaluate((node, html) => node.insertAdjacentHTML('beforeend', html), glyph);
        await assert.rejects(assertIcons(heading, { set }), /UI-26 Analytics icon does not lead its label/);
        await heading.evaluate((node) => node.prepend(node.querySelector('svg')));
        await heading.locator('svg').evaluate((node) => node.removeAttribute('aria-hidden'));
        await assert.rejects(assertIcons(heading, { set }), /UI-26 Analytics icon must be decorative/);
        await heading.locator('svg').evaluate((node) => node.setAttribute('data-ui-icon', 'other'));
        await assert.rejects(assertIcons(heading, { set }), /UI-26 Analytics mixes icon sets/);
      });
    });
  });
}

test('UI-25/UI-26 reject a new route without a matching journey', () => {
  const addedRoute = new Map(routeTitles);
  addedRoute.set('/notifications', 'Notifications');
  assert.throws(() => assertRouteCoverage(addedRoute.keys(), ['/analytics', '/pending']),
    /UI-25\/UI-26 missing route coverage: \/notifications/);
});
