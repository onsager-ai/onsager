import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, test, before, after } from 'node:test';
import { chromium, webkit } from 'playwright';
import { checkBlockInformation, runBlockInformation } from './block-information.mjs';
import {
  assertBottomBarClearance, assertIcons, assertMobileTabs, assertRouteCoverage,
  assertOwnerContent, assertRefreshKeepsValue, assertRefreshProgress, assertSharedShell, assertStatusIcon,
  assertTopbar, assertTopbarAlignment, assertTopbarContents, assertTopbarFreshness,
} from './shared.mjs';
import { announcementTitle, ownerFixture, sentinels } from './owner-fixture.mjs';

const brand = 'sample';
const set = 'sample-outline';
const label = (text) => `<span data-ui-label>${text}</span>`;
const glyph = `<svg data-ui-icon="${set}" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
  <path d="M2 8h12M8 2v12" stroke="currentColor"/>
</svg>`;
const menuAction = (name) => `<button data-ui-topbar-choice role="menuitemradio" aria-checked="false">${glyph}${label(name)}</button>`;
const routeTitles = new Map([['/analytics', 'Analytics and delivery history'], ['/pending', 'About']]);

function fixture(title) {
  return `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    html { color-scheme: light dark; }
    body { margin: 0; font: 16px system-ui; }
    header, main, nav { padding: 12px; }
    header, [data-ui-topbar-slot="controls"], .title-group, h1, h2, nav a {
      display: flex; align-items: center; gap: 8px;
    }
    header { align-items: flex-start; border-bottom: 1px solid; }
    [data-ui-topbar-slot="brand"], header h1 { padding-top: 6px; }
    .title-group { min-width: 0; flex: 1; align-items: flex-start; }
    header h1 { min-width: 0; margin: 0; font: 600 24px/1.25 system-ui; }
    svg { flex: none; }
    button, nav a { min-height: 44px; }
    button { color: CanvasText; background: Canvas; border: 1px solid; border-radius: 8px; padding-inline: 12px; font: inherit; }
    nav { display: flex; gap: 12px; }
    nav a { justify-content: center; color: inherit; }
    @media (max-width: 720px) { nav a { flex-direction: column; } }
    #controls-panel { position: absolute; top: 78px; inset-inline-end: 12px; background: Canvas; }
    #controls-panel button { display: flex; align-items: center; gap: 8px; margin: 4px; }
    [data-ui-topbar-slot="info"] { padding-inline: 6px; }
    [hidden], #controls-panel [hidden] { display: none; }
  </style>
  <div data-ui-shell>
  <header data-ui-topbar>
    <span data-ui-topbar-slot="brand" data-ui-brand="${brand}" aria-label="Sample product">◆</span>
    <div class="title-group">
      <h1 data-ui-topbar-slot="title" data-ui-page-header>${glyph}${label(title)}</h1>
      <button data-ui-topbar-slot="info" aria-label="About this page" aria-controls="explanation" aria-expanded="false">${glyph}</button>
    </div>
    <div data-ui-topbar-slot="controls">
      <button id="range" data-ui-topbar-selector data-ui-topbar-filter aria-controls="controls-panel" aria-expanded="false">${label('Today')}</button>
    </div>
  </header>
  <div id="controls-panel" role="menu" hidden>
    ${menuAction('Today')}${menuAction('7 days')}
    <button id="clear" data-ui-filter-clear role="menuitem" aria-label="Clear time range" hidden>${glyph}</button>
  </div>
  <p id="explanation" hidden>How to use this page.</p>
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
    let changed = false;
    const toggle = (trigger, panel) => {
      panel.hidden = !panel.hidden;
      trigger.setAttribute('aria-expanded', String(!panel.hidden));
    };
    const trigger = document.querySelector('#range');
    const panel = document.querySelector('#controls-panel');
    const info = document.querySelector('[data-ui-topbar-slot="info"]');
    info.addEventListener('click', () => toggle(info, document.querySelector('#explanation')));
    const options = [...panel.querySelectorAll('[role="menuitemradio"]')];
    const clear = document.querySelector('#clear');
    const update = (next) => {
      changed = next;
      clear.hidden = !changed;
      options.forEach((option, index) => option.setAttribute('aria-checked', String(Number(changed) === index)));
      trigger.querySelector('[data-ui-label]').textContent = changed ? '7 days' : 'Today';
    };
    update(false);
    trigger.addEventListener('click', () => toggle(trigger, panel));
    options.forEach((option, index) => option.addEventListener('click', () => { update(index === 1); trigger.click(); }));
    clear.addEventListener('click', () => { update(false); trigger.click(); });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !panel.hidden) trigger.click();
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

    const ownerCase = (name, run) => test(name, async () => {
      await onPage(browser, 390, 'light', async (page) => {
        page.setDefaultTimeout(1500);
        await run(page);
      });
    });

    const blockBindings = {
      states: [
        { id: 'queue-empty', selector: '.empty', state: 'empty', maxHeight: 48, fullCard: '.card', required: true },
        { id: 'checks-ok', selector: '.ok', state: 'ok', maxHeight: 48, required: true },
        { id: 'delivery-unavailable', selector: '.unavailable', state: 'unavailable', maxHeight: 48,
          reason: '.reason', required: true },
        { id: 'inline-reason', selector: '.inline-reason', state: 'unavailable', maxHeight: 48,
          reason: /Sync was paused/, required: true },
      ],
      metrics: [
        { key: 'PRs/all/today', selector: '.today-prs', required: true },
        { key: 'PRs/all/7d', selector: '.weekly-prs', required: true },
        { key: 'PRs/mine/today', selector: '.my-prs', required: true },
        { key: 'goals/all/today', selector: '.today-goals', required: true },
      ],
    };

    for (const broken of [false, true]) {
      ownerCase(`block information ${broken ? 'reports each browser regression' : 'accepts compact and distinct blocks'}`,
        async (page) => {
          await page.setContent(`<style>.tall { min-height: 80px } .transparent { opacity: 0 }</style>
            <main>
              <div class="empty ${broken ? 'card' : ''}">No items queued</div>
              <div class="ok ${broken ? 'tall' : ''}">All checks passed</div>
              <div class="unavailable ${broken ? 'tall' : ''}">Spend unavailable
                <span class="reason">Billing sync is late</span></div>
              ${broken ? '<p class="unavailable">Spend unavailable <span class="reason" hidden>hidden explanation</span></p>' : ''}
              <p class="inline-reason">Delivery unavailable. Sync was paused.</p>
              <section class="card tall"><h2>Attention</h2><a href="#decision">Approve the release</a></section>
              <p class="today-prs">3 merged PRs today</p>
              ${broken ? '<p class="today-prs">Today: 3 PRs landed</p>' : ''}
              <p class="today-prs" hidden>Hidden duplicate</p>
              <div class="transparent"><p class="today-prs">Transparent duplicate</p></div>
              <p class="weekly-prs">3 merged PRs this week</p>
              <p class="my-prs">3 of my PRs merged today</p>
              <p class="today-goals">3 goals completed today</p>
            </main>`);
          const result = await checkBlockInformation(page, blockBindings);
          assert.deepEqual(result.findings.map(({ code, id, key }) => [code, id ?? key]), broken ? [
            ['status-needs-compact-row', 'queue-empty'],
            ['status-needs-compact-row', 'checks-ok'],
            ['status-needs-compact-row', 'delivery-unavailable'],
            ['unavailable-needs-visible-reason', 'delivery-unavailable'],
            ['duplicate-metric', 'PRs/all/today'],
          ] : []);
          const metric = result.observations.find(({ key }) => key === 'PRs/all/today');
          assert.equal(metric.blocks.length, broken ? 2 : 1);
          assert.ok(metric.blocks.every((block) => !('fullText' in block)));
          const duplicate = result.findings.find(({ code }) => code === 'duplicate-metric');
          assert.ok(!duplicate || duplicate.blocks.every((block) => !('fullText' in block)));
          if (broken) {
            assert.equal(result.findings[0].card, true);
            assert.equal(result.findings[1].height, 80);
            assert.deepEqual(result.findings.at(-1).blocks.map(({ text }) => text),
              ['3 merged PRs today', 'Today: 3 PRs landed']);
          }
        });
    }

    ownerCase('block information regex reasons require visible alphanumeric text and search the full text', async (page) => {
      await page.setContent(`<style>.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0); clip-path:inset(50%); }
        .transparent { opacity:0 } .long { font: 12px/16px sans-serif }</style><main>
        <p class="missing">Spend unavailable.</p>
        <p class="hidden">Spend unavailable <span class="transparent">Late billing sync</span></p>
        <p class="display-hidden">Spend unavailable <span hidden>Late billing sync</span></p>
        <p class="sr">Spend unavailable <span class="sr-only">Late billing sync</span></p>
        <p class="punctuation">Spend unavailable <span>!!!</span></p>
        <p class="long">Spend unavailable ${'little '.repeat(28)}Late billing sync</p>
      </main>`);
      const run = (selector, reason, required = false) => checkBlockInformation(page, {
        states: [{ id: selector, selector: `.${selector}`, state: 'unavailable', maxHeight: 48, reason, required }],
      });
      for (const selector of ['missing', 'hidden', 'display-hidden', 'sr', 'punctuation']) {
        const { findings } = await run(selector, /(?:Late billing sync|!!!)/);
        assert.deepEqual(findings.map(({ code }) => code), ['unavailable-needs-visible-reason']);
      }
      assert.deepEqual((await run('long', /Late billing sync/)).findings, []);
      const missing = await checkBlockInformation(page, { states: [{ id: 'required', selector: '.absent', state: 'empty', maxHeight: 48, required: true }] });
      assert.deepEqual(missing.findings.map(({ code }) => code), ['required-binding-missing']);
      assert.deepEqual((await checkBlockInformation(page, { states: [{ id: 'required', selector: '.long', state: 'empty', maxHeight: 48, required: true }] })).findings, []);
      await page.locator('main').evaluate((main) => main.insertAdjacentHTML('beforeend',
        '<p class="metric">3 requests</p><p class="metric sr-only">3 requests</p>'));
      const metrics = await checkBlockInformation(page, { metrics: [{ key: 'requests', selector: '.metric', required: true }] });
      assert.deepEqual(metrics.findings, []);
      assert.equal(metrics.observations[0].blocks.length, 1);
      await page.route('https://example.test/**', (route) => route.fulfill({ contentType: 'text/html', body: '<main></main>' }));
      await page.goto('https://example.test/report?range=7d#totals');
      assert.equal((await checkBlockInformation(page, {})).route, '/report?range=7d#totals');
    });

    test('runBlockInformation rejects empty cases and preserves prior nonzero exit codes', async () => {
      await assert.rejects(runBlockInformation({}, []), /At least one block information case/);
      const prior = process.exitCode;
      const fakeBrowser = {
        async launch() {
          return {
            async newPage() {
              return {
                async goto() { return { ok: () => true }; },
                locator() {
                  return { waitFor: async () => {}, and() { return this; }, evaluateAll: async () => [] };
                },
                async close() {},
                url: () => 'https://example.test/ok',
                viewportSize: () => ({ width: 390, height: 800 }),
              };
            },
            async close() {},
          };
        },
      };
      try {
        process.exitCode = 7;
        const results = await runBlockInformation(fakeBrowser, [{ url: 'https://example.test/ok', ready: 'body' }]);
        assert.equal(results.length, 1);
        assert.equal(process.exitCode, 7);

        const failingCase = {
          url: 'https://example.test/ok',
          ready: 'body',
          metrics: [{ key: 'requests', selector: '.absent', required: true }],
        };
        const [failed] = await runBlockInformation(fakeBrowser, [failingCase]);
        assert.deepEqual(failed.findings.map(({ code }) => code), ['required-binding-missing']);
        assert.equal(process.exitCode, 7);

        process.exitCode = 0;
        await runBlockInformation(fakeBrowser, [failingCase]);
        assert.equal(process.exitCode, 1);
      } finally {
        process.exitCode = prior;
      }
    });

    for (const [defect, reason] of [
      ['', null],
      ['flash-blank', /UI-09 expected a retained value.*saw ""/],
      ['flash-unavailable', /UI-09 expected a retained value.*saw "Unavailable"/],
      ['unavailable-with-prior-value', /UI-09 unavailable despite a prior value/],
      ['missing-stale', /#stale/],
      ['stays-stale', /#stale/],
      ['early-unavailable', /UI-09 unavailable appeared before/],
      ['missing-unavailable', /#unavailable/],
      ['initial-failure-stale', /UI-09 initial failure marked nonexistent data stale/],
    ]) {
      ownerCase(`UI-09 refresh retention: ${defect || 'pass'}`, async (page) => {
        const target = await ownerFixture(page, defect, { autoLoad: true });
        const run = assertRefreshKeepsValue(page, target);
        if (reason) await assert.rejects(run, reason);
        else await run;
      });
    }

    for (const [defect, reason] of [
      ['', null],
      ['moved-freshness', /UI-25 page freshness belongs in the topbar/],
      ['duplicate-freshness', /UI-25 standalone freshness row/],
    ]) {
      ownerCase(`UI-25 page freshness: ${defect || 'pass'}`, async (page) => {
        const target = await ownerFixture(page, defect);
        await target.open();
        const run = assertTopbarFreshness(page);
        if (reason) await assert.rejects(run, reason);
        else await run;
      });
    }

    for (const defect of ['', 'second-freshness-row']) {
      ownerCase(`UI-25 page freshness with product selectors: ${defect || 'pass'}`, async (page) => {
        const target = await ownerFixture(page, defect);
        await target.open();
        const run = assertTopbarFreshness(page, {
          titleSelector: '#page-title',
          freshnessSelector: '#page-freshness',
        });
        if (defect) await assert.rejects(run, /UI-25 page freshness must share the title row/);
        else await run;
      });
    }

    for (const reducedMotion of ['reduce', 'no-preference']) {
      for (const [defect, reason] of [
        ['', null],
        ['missing-progress', /UI-14 missing progress line/],
        ['first-response-hides-progress', /UI-14 progress line disappeared/],
        ['moves', reducedMotion === 'reduce' ? /UI-14 refresh progress moves with reduced motion/ : null],
      ]) {
        ownerCase(`UI-14 refresh progress (${reducedMotion}): ${defect || 'pass'}`, async (page) => {
          await page.emulateMedia({ reducedMotion });
          const target = await ownerFixture(page, defect);
          await target.open();
          const run = assertRefreshProgress(page, {
            ...target,
            first: {
              ...target.first,
              start: async () => {
                await target.first.start();
                if (defect) return;
                const animates = await page.locator(target.progress).evaluate((node) =>
                  node.getAnimations().some((animation) => animation.playState === 'running'));
                assert.equal(animates, reducedMotion === 'no-preference');
              },
            },
          });
          if (reason) await assert.rejects(run, reason);
          else await run;
        });
      }
    }

    for (const [progressPosition, edge, completionOrder, defect, reason] of [
      ['topbar-top', 'top', 'older-first'],
      ['topbar-bottom', 'topbar-bottom', 'older-first'],
      ['topbar-bottom', 'topbar-bottom', 'newer-first'],
      ['mid-page', 'top', 'older-first', '', /must be a thin line at the top/],
      ['mid-page', 'topbar-bottom', 'newer-first', '', /must be a thin line at the bottom edge of the topbar/],
      ['topbar-bottom', 'topbar-bottom', 'newer-first', 'newer-response-hides-progress', /progress line disappeared/],
    ]) {
      ownerCase(`UI-14 ${progressPosition} (${edge}, ${completionOrder}): ${defect || (reason ? 'reject' : 'pass')}`, async (page) => {
        const target = await ownerFixture(page, defect, { progressPosition });
        await target.open();
        // With no unrelated route left, premature unroute can resume a held
        // request and hide the assertion failure behind a cleanup error.
        await page.unrouteAll();
        const settledRequests = [];
        const recordSettlement = (refresh) => ({
          ...refresh,
          async settled(request) {
            assert.equal(request.url(), refresh.url);
            await refresh.settled();
            settledRequests.push(refresh.url);
          },
        });
        const run = assertRefreshProgress(page, {
          ...target, edge, completionOrder,
          first: recordSettlement(target.first), second: recordSettlement(target.second),
        });
        if (reason) await assert.rejects(run, reason);
        else {
          await run;
          const expected = [target.first.url, target.second.url];
          if (completionOrder === 'newer-first') expected.reverse();
          assert.deepEqual(settledRequests, expected);
        }
      });
    }

    for (const [defect, reason] of [
      ['', null],
      ['hidden-announcement', null],
      ['hidden-metadata', null],
      ['expanded', /UI-19 expected one plain announcement title/],
      ['markdown', /UI-19 owner content exposes.*fixture detail/],
      ['id', /UI-19 owner content exposes.*ux-fixture-id/],
      ['file', /UI-19 owner content exposes.*ux-fixture-741.md/],
      ['description', /UI-19 owner content exposes.*ux-fixture-741\.md.* in aria-describedby/],
      ['title', /UI-19 owner content exposes.*ux-fixture-id.* in title/],
    ]) {
      ownerCase(`UI-19 owner content: ${defect || 'pass'}`, async (page) => {
        const target = await ownerFixture(page, defect);
        await target.open();
        const run = assertOwnerContent(page, { announcements: page.locator('#announcements'), title: announcementTitle, sentinels });
        if (reason) await assert.rejects(run, reason);
        else await run;
      });
    }

    for (const [defect, reason] of [
      ['', null],
      ['warning-empty', /UI-05 neutral status shows a warning icon/],
      ['missing-warning', /UI-05 attention status needs its matching icon/],
    ]) {
      ownerCase(`UI-05 status icon: ${defect || 'pass'}`, async (page) => {
        const target = await ownerFixture(page, defect);
        await target.open();
        const run = assertStatusIcon(page, {
          status: page.locator('#status'), warning: '[data-icon="warning"]', attentionMessage: 'A decision needs you',
          showAttention: () => page.locator('#attention').click(),
        });
        if (reason) await assert.rejects(run, reason);
        else await run;
      });
    }

    for (const width of [360, 390, 1280]) {
      const phone = width < 720;
      for (const theme of ['light', 'dark']) {
        test(`${width}px ${theme} passes both rules across two routes`, async () => {
          await onPage(browser, width, theme, async (page) => {
            const options = { brand };
            const covered = [];
            let reference;
            for (const route of ['/analytics', '/pending']) {
              await page.setContent(fixture(routeTitles.get(route)));
              await assertSharedShell(page);
              await assertTopbarContents(page);
              const current = await assertTopbar(page, options);
              if (reference) assertTopbarAlignment(reference, current);
              else reference = current;
              await assertIcons(page.getByRole('heading'), { set });
              await assertIcons(page.getByRole('navigation', { name: 'Pages' }).getByRole('link'), { set, tabs: phone });
              if (phone) {
                await page.locator('#range').click();
                await assertIcons(page.locator('#controls-panel').getByRole('menuitemradio'), { set });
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

    test('UI-25 rejects clipped labels, missing brand, and selector drift', async () => {
      await onPage(browser, 390, 'light', async (page) => {
        await page.setContent(fixture('Analytics'));
        const reference = await assertTopbar(page, { brand });
        const clipped = 'display:block;max-width:28px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
        for (const [selector, error] of [
          ['h1 [data-ui-label]', /page title is missing or clipped/],
          ['#range [data-ui-label]', /selector label is missing or clipped/],
        ]) {
          const label = page.locator(selector);
          await label.evaluate((node, style) => node.style.cssText = style, clipped);
          await assert.rejects(assertTopbar(page, { brand }), error);
          await label.evaluate((node) => node.removeAttribute('style'));
        }
        const controls = page.locator('[data-ui-topbar-slot=controls]');
        await controls.evaluate((node) => node.style.marginTop = '3px');
        const shifted = await assertTopbar(page, { brand });
        assert.throws(() => assertTopbarAlignment(reference, shifted), /controls slot position differs/);
        await controls.evaluate((node) => node.removeAttribute('style'));
        await page.locator('#range').evaluate((node) => node.style.backgroundColor = '#1b1b1b');
        const restyled = await assertTopbar(page, { brand });
        assert.throws(() => assertTopbarAlignment(reference, restyled), /selector styling differs/);
        await page.locator('[data-ui-brand]').evaluate((node) => node.remove());
        await assert.rejects(assertTopbar(page, { brand }), /missing a product brand/);
      });
    });

    test('UI-25 permits an About title and accessible info icon, and rejects standalone actions', async () => {
      await onPage(browser, 390, 'light', async (page) => {
        await page.setContent(fixture('About'));
        await assertTopbarContents(page);
        const addition = (html) => page.locator('[data-ui-topbar]').evaluate((node, markup) => {
          node.querySelector('[data-ui-topbar-slot="controls"]').insertAdjacentHTML('beforeend', markup);
        }, html);
        await addition('<button>About</button><span id="clear-label" hidden>清空筛选</span><button aria-labelledby="clear-label">×</button>');
        await assert.rejects(assertTopbarContents(page), /standalone topbar controls.*About.*清空筛选/);
        await page.setContent(fixture('About'));
        await page.getByRole('button', { name: 'About this page' }).evaluate((button) => button.append('About'));
        await assert.rejects(assertTopbarContents(page), /title info must be icon-only/);
      });
    });

    test('UI-25 checks open nested menus and their portaled controls', async () => {
      await onPage(browser, 390, 'light', async (page) => {
        await page.setContent(fixture('Analytics'));
        const range = page.locator('#range');
        const clear = page.getByRole('menuitem', { name: 'Clear time range' });
        await range.click();
        assert.equal(await clear.count(), 0);
        await page.getByRole('menuitemradio', { name: '7 days' }).click();
        await assertTopbarContents(page);
        await range.click();
        await clear.click();
        assert.match(await range.innerText(), /Today/);
        await range.click();
        assert.equal(await clear.count(), 0);
        await page.getByRole('menuitemradio', { name: '7 days' }).click();
        await range.evaluate((node) => node.removeAttribute('data-ui-topbar-filter'));
        await assert.rejects(assertTopbarContents(page), /reset\/clear belongs inside its own filter/);
        await page.setContent(fixture('Analytics'));
        await range.click();
        await page.locator('#controls-panel').evaluate((panel) => {
          panel.insertAdjacentHTML('beforeend', `<button data-ui-topbar-choice role="menuitem" aria-expanded="true" aria-controls="nested">More ranges</button>`);
          document.body.insertAdjacentHTML('beforeend', `<div id="nested" role="menu"><button data-ui-topbar-choice role="menuitem" aria-label="About this tab">i</button></div>`);
        });
        await assert.rejects(assertTopbarContents(page), /page explanation belongs by the title/);
      });
    });

    test('UI-25 rejects route-owned app chrome and missing shared components', async () => {
      await onPage(browser, 390, 'light', async (page) => {
        await page.setContent(fixture('Analytics'));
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
        await page.setContent(fixture('Analytics'));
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

test('released UI-25 VD accepts the filter lifecycle and refuses each regression', async () => {
  const good = fixture('About').replace(
    '    <div data-ui-topbar-slot="controls">', '    <span data-ui-freshness="page">Updated now</span>\n    <div data-ui-topbar-slot="controls">',
  );
  const surfaces = new Map([
    ['/ok', good],
    ['/retired-slot', good.replace('<div data-ui-topbar-slot="controls"', '<div data-ui-topbar-slot="controls" data-ui-action="secondary"')],
    ['/clear-at-default', good.replace('clear.hidden = !changed', 'clear.hidden = false')],
    ['/clear-stays-changed', good.replace('update(false); trigger.click();', 'trigger.click();')],
    ['/clear-outside-menu', good.replace('<button id="clear"', '</div><button id="clear"').replace('</button>\n  </div>\n  <p id="explanation"', '</button>\n  <p id="explanation"')],
  ]);
  const server = createServer((request, response) => {
    response.writeHead(surfaces.has(request.url) ? 200 : 404, { 'Content-Type': 'text/html' });
    response.end(surfaces.get(request.url));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const work = await mkdtemp(join(tmpdir(), 'ui-25-fixture-'));
  try {
    const input = join(work, 'inputs.json');
    const run = promisify(execFile);
    for (const path of surfaces.keys()) {
      const view = { url: `http://127.0.0.1:${server.address().port}${path}`, ready: 'main', width: 390, height: 844 };
      await writeFile(input, JSON.stringify({ pages: [view], filters: [{
        ...view, trigger: '#range', menu: '#controls-panel', clear: '[data-ui-filter-clear]',
        change: '[role=menuitemradio]:has-text("7 days")',
        default_selection: '[aria-checked=true]:has-text("Today")',
        changed_selection: '[aria-checked=true]:has-text("7 days")',
      }] }));
      const result = await run('duhem', ['run', '--file', 'duhem/ui-25.vd.yml', '--no-env-file',
        '--db', join(work, 'runs.db'), '--reporter', 'json', '--capture', 'off', '--inputs', `@${input}`])
        .catch((error) => error);
      assert.equal(result.code ?? 0, path === '/ok' ? 0 : 1, `${path}: ${result.stderr} ${result.stdout}`);
      const report = JSON.parse(result.stdout);
      assert.equal(report.totals.total, 2, path);
      assert.equal(report.totals.passed, path === '/ok' ? 2 : 1, path);
      assert.equal(report.totals.failed, path === '/ok' ? 0 : 1, path);
    }
  } finally {
    server.close();
    await rm(work, { recursive: true });
  }
});

if (process.env.DUHEM_UI_CANDIDATE) {
  test('candidate VDs distinguish rendered browser fixtures from independent defects', async (t) => {
    const title = fixture('About');
    const bar = bottomBar();
    const barStyle = (css) => bar.replace('</style>', `${css}</style>`);
    const surfaces = {
      title,
      'title-clipped': title.replace('</style>', '[data-ui-label] { display: block; width: 3px; overflow: hidden; white-space: nowrap }</style>'),
      'title-unmarked': title.replace('data-ui-topbar-slot="title"', ''),
      bar,
      'bar-extra-padding': barStyle('nav { padding-bottom: calc(12px + var(--bottom-inset)) }'),
      'bar-capped-inset': barStyle('nav { padding-bottom: calc(4px + min(14px, var(--bottom-inset))) }'),
      'bar-control-gap': barStyle('.tabs { margin-bottom: 9px }'),
      'bar-label-gap': barStyle('.tab { padding-bottom: 12px }'),
      'bar-edge': barStyle('nav { bottom: 9px }'),
      'tab-unlabeled': bar.replace(label('Home'), ''),
      'tab-wrapped': barStyle('.tab [data-ui-label] { width: 0.8em; overflow-wrap: anywhere }'),
      'tab-no-icon': bar.replace(glyph, ''),
      'more-unnamed': bar.replace('aria-label="More"', ''),
      'more-repeated': bar.replace('href="#settings"', 'href="#home"'),
    };
    const server = createServer((request, response) => {
      const markup = surfaces[request.url.slice(1)];
      response.writeHead(markup ? 200 : 404, { 'Content-Type': 'text/html' });
      response.end(markup);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const work = await mkdtemp(join(tmpdir(), 'ui-candidate-fixture-'));
    const run = promisify(execFile);
    try {
      for (const engine of ['chromium', 'webkit']) {
        const browser = ['--browser-engine', engine];
        if (engine === 'webkit') browser.push('--browser-device', 'iPhone 13');
        for (const [leaf, cases] of [
          ['ui-25-title-geometry', ['title', 'title-clipped', 'title-unmarked']],
          ['ui-12-bottom-bar', ['bar', 'bar-extra-padding', 'bar-capped-inset', 'bar-control-gap', 'bar-label-gap', 'bar-edge']],
          ['ui-26-mobile-tabs', ['bar', 'tab-unlabeled', 'tab-wrapped', 'tab-no-icon', 'more-unnamed', 'more-repeated']],
        ]) {
          for (const name of cases) {
            await t.test(`${engine} ${leaf} ${name}`, async () => {
              const page = {
                url: `http://127.0.0.1:${server.address().port}/${name}`,
                ready: name.startsWith('title') ? 'main' : 'nav',
                width: 390, height: 844, theme: 'light',
              };
              const ui = {
                topbars: [page],
                primary_tabs: [{ ...page, control: 'nav a[href="#home"]' }],
                icon_family: set,
                more_menus: [{
                  ...page, name: 'More', bar: 'nav', panel: '#extra', destination: '#extra a:visible',
                }],
                secondary_href: name === 'more-repeated' ? '#home' : '#settings',
                bottom_bars: [{
                  ...page, bar: 'nav', control: 'nav a[href="#home"]', label: 'nav a[href="#home"] [data-ui-label]',
                  inset_scope: ':root', inset_property: '--bottom-inset',
                }],
                native_inset: 0, native_control_gap: 4, native_content_gap: 8,
                synthetic_inset: 34, synthetic_control_gap: 38, synthetic_content_gap: 42,
              };
              const input = join(work, 'inputs.json');
              await writeFile(input, JSON.stringify({ ui }));
              const result = await run(process.env.DUHEM_UI_CANDIDATE, [
                'run', '--file', `duhem/${leaf}.vd.yml`, '--no-env-file', '--capture', 'off',
                '--db', join(work, 'runs.db'), '--reporter', 'json', '--inputs', `@${input}`, ...browser,
              ]).catch((error) => error);
              const positive = name === 'title' || name === 'bar';
              assert.equal(result.code ?? 0, positive ? 0 : 1, `${result.stderr} ${result.stdout}`);
              assert.equal(JSON.parse(result.stdout).verdict, positive ? 'pass' : 'fail', result.stdout);
            });
          }
        }
      }
    } finally {
      server.close();
      await rm(work, { recursive: true, force: true });
    }
  });
}
