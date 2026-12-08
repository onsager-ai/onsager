import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, webkit } from 'playwright';
import { assertModalBottomSheet, checkModalBottomSheet } from './bottom-sheet.mjs';

function fixture(options) {
  return `<!doctype html>
  <html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body { margin: 0; font: 16px system-ui; }
    main { min-height: ${options.shortPage ? 80 : 1800}px; }
    #open { position: fixed; top: 12px; left: 12px; }
    #backdrop { position: fixed; inset: 0; background: #0006; }
    #sheet { position: fixed; inset: auto 0 0; height: ${options.tall ? 540 : 310}px;
      background: ${options.transparentWrapper ? 'transparent' : '#fff'}; display: flex; flex-direction: column; }
    .inner-panel { background: #fff; display: flex; flex-direction: column; width: 100%; height: 100%; }
    [hidden] { display: none !important; }
    #sheet.resting { transition: transform 100ms ease-out; }
    @media (prefers-reduced-motion: reduce) { #sheet.resting { transition: none; } }
    .handle { flex: none; display: flex; justify-content: center; align-items: flex-start;
      width: 80px; height: 44px; padding: 10px 0 0; box-sizing: border-box; margin: 0 auto;
      border: 0; background: transparent; touch-action: none; }
    .handle.bare { padding: 0; margin-top: 10px; width: 36px; height: 4px; background: #777; }
    .handle .pill, .handle.pseudo::before { display: block; content: ''; width: 36px; height: 4px;
      border-radius: 999px; background: ${options.pillColor ?? '#777'}; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .content { overflow-y: auto; overscroll-behavior-y: ${options.overscrollLeak ? 'auto' : 'contain'}; }
    .content > div { height: ${options.tall ? 1100 : 210}px; }
    .close { position: absolute; top: 5px; right: 8px; }
    ${options.customBackground ? '#scroller { height: 100dvh; overflow-y: auto; }' : ''}
    ${options.backdropWheelLeak || options.backdropTouchLeak || options.overscrollLeak ? 'html { overflow-y: scroll; }' : ''}
  </style>
  <div id="scroller">
    <main><h1>Background</h1><button id="open">Open sheet</button></main>
    <div id="backdrop" hidden></div>
    <section id="sheet" role="dialog" aria-modal="true" aria-label="Filters" hidden>
      ${options.transparentWrapper ? '<div class="inner-panel">' : ''}
      ${options.missingHandle ? '' : `<button data-ui-sheet-handle class="handle ${options.pill ?? ''}"
        aria-label="Drag to dismiss" ${options.hiddenHandle ? 'hidden' : ''}>
        ${options.labelSpan ? '<span class="sr-only">Drag to dismiss</span>' : ''}
        ${['bare', 'pseudo'].includes(options.pill) ? '' : '<span class="pill"></span>'}</button>`}
      <button class="close">Close</button>
      <div class="content"><div>Sheet content</div></div>
      ${options.transparentWrapper ? '</div>' : ''}
    </section>
  </div>
  <script>
  (() => {
    const options = ${JSON.stringify(options)};
    const root = document.documentElement;
    const body = document.body;
    const scroller = document.querySelector('#scroller');
    const background = options.customBackground ? scroller : document.scrollingElement;
    const backdrop = document.querySelector('#backdrop');
    const sheet = document.querySelector('#sheet');
    const handle = sheet.querySelector('.handle');
    const content = sheet.querySelector('.content');
    let saved;
    let gesture;
    function open() {
      saved = background.scrollTop;
      if (options.fixed) Object.assign(body.style, { position: 'fixed', ...(options.missingFixedTop ? {} : { top: -saved + 'px' }), width: '100%' });
      else if (options.customBackground) scroller.style.overflowY = 'hidden';
      else {
        body.style.overflowY = 'hidden';
        if (!options.backdropWheelLeak && !options.backdropTouchLeak && !options.overscrollLeak) root.style.overflowY = 'hidden';
      }
      backdrop.hidden = false;
      sheet.hidden = false;
    }
    function close() {
      sheet.hidden = !options.remainMounted;
      sheet.style.transform = options.remainMounted ? 'translateY(100%)' : '';
      sheet.classList.remove('resting');
      backdrop.hidden = true;
      if (options.stuck) return;
      body.removeAttribute('style');
      root.style.overflowY = '';
      scroller.style.overflowY = '';
      background.scrollTo(0, options.lostPosition ? 0 : saved);
    }
    document.querySelector('#open').addEventListener('click', open);
    sheet.querySelector('.close').addEventListener('click', close);
    backdrop.addEventListener('click', close);
    document.addEventListener('keydown', ({ key }) => { if (key === 'Escape' && !sheet.hidden) close(); });
    if (!options.backdropWheelLeak) backdrop.addEventListener('wheel', (event) => event.preventDefault(), { passive: false });
    if (!options.backdropTouchLeak) backdrop.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });
    if (!options.overscrollLeak) {
      sheet.addEventListener('wheel', (event) => {
        if (!options.tall || !content.contains(event.target)) event.preventDefault();
      }, { passive: false });
      sheet.addEventListener('touchmove', (event) => {
        if (!options.tall || !content.contains(event.target)) event.preventDefault();
      }, { passive: false });
    }
    function start(event, y) {
      const isHandle = handle?.contains(event.target);
      if (!isHandle && (!content.contains(event.target) || (!options.badPriority && content.scrollTop > 0))) return;
      gesture = { y, distance: 0, isHandle };
      sheet.classList.remove('resting');
      if (event.type === 'pointerdown') sheet.setPointerCapture(event.pointerId);
    }
    function move(event, y) {
      if (!gesture) return;
      gesture.distance = Math.max(0, y - gesture.y);
      if (!options.noTranslation) sheet.style.transform = 'translateY(' + gesture.distance + 'px)';
      if (event.type === 'touchmove') event.preventDefault();
    }
    function end() {
      if (!gesture) return;
      const threshold = options.earlyDismiss && gesture.isHandle ? 20 : 125;
      if (!options.noDismiss && gesture.distance > threshold) close();
      else if (!options.noSnap || !gesture.isHandle) {
        sheet.classList.add('resting');
        sheet.style.transform = '';
      }
      gesture = null;
    }
    if (options.touchEvents) {
      sheet.addEventListener('touchstart', (event) => start(event, event.touches[0].clientY));
      sheet.addEventListener('touchmove', (event) => move(event, event.touches[0].clientY), { passive: false });
      sheet.addEventListener('touchend', end);
    } else {
      sheet.addEventListener('pointerdown', (event) => {
        if (!options.touchPointersOnly || event.pointerType === 'touch') start(event, event.clientY);
      });
      sheet.addEventListener('pointermove', (event) => move(event, event.clientY));
      sheet.addEventListener('pointerup', end);
      sheet.addEventListener('pointercancel', end);
    }
  })();
  </script>`;
}

const passes = [
  ['short sheet with an inner pill and temporary background spacer', { shortPage: true }],
  ['tall sheet prioritizes native internal scroll', { tall: true, pill: 'bare' }],
  ['fixed-body lock preserves the prior position', { fixed: true, pill: 'pseudo' }],
  ['transparent dialog wrapper accepts a translucent pill', { transparentWrapper: true, pillColor: 'rgba(0, 0, 0, 0.2)' }],
  ['handle with a screen-reader label before the visual pill', { labelSpan: true }],
  ['Touch Events gesture handling', { touchEvents: true, tall: true }],
  ['touch-only Pointer Events with pointer capture', { touchPointersOnly: true }],
];

const failures = [
  ['backdrop wheel leaks', { backdropWheelLeak: true }, 'background-scroll-backdrop-wheel'],
  ['backdrop touch drag leaks despite the wheel guard', { backdropTouchLeak: true }, 'background-scroll-backdrop-drag'],
  ['internal overscroll leaks', { tall: true, overscrollLeak: true }, 'background-scroll-sheet-overscroll'],
  ['scroll stays locked after close', { stuck: true }, 'background-scroll-still-locked'],
  ['background position is lost after close', { fixed: true, lostPosition: true }, 'background-scroll-not-restored'],
  ['fixed-body lock without its saved top shifts the background', { fixed: true, missingFixedTop: true }, 'background-shift-on-open'],
  ['missing handle', { missingHandle: true }, 'missing-grab-handle'],
  ['hidden handle', { hiddenHandle: true }, 'missing-grab-handle'],
  ['transparent pill', { pillColor: 'transparent' }, 'grab-handle-pill'],
  ['pill matches the opaque sheet', { pillColor: '#fff' }, 'grab-handle-pill'],
  ['pill matches the opaque inner panel', { transparentWrapper: true, pillColor: '#fff' }, 'grab-handle-pill'],
  ['sheet never tracks the drag', { noTranslation: true }, 'no-live-drag-translation'],
  ['short drag closes the sheet', { earlyDismiss: true }, 'short-drag-dismissed-sheet'],
  ['short drag stays displaced', { noSnap: true }, 'drag-did-not-snap-back'],
  ['full drag never dismisses', { noDismiss: true }, 'drag-did-not-dismiss'],
  ['body moves the sheet while scrolled', { tall: true, badPriority: true }, 'internal-scroll-translated-sheet'],
];

for (const engine of [chromium, webkit]) {
  describe(engine.name(), { concurrency: 3 }, () => {
    let browser;
    before(async () => { browser = await engine.launch(); });
    after(async () => { await browser?.close(); });

    async function withFixture(viewport, hasTouch, config, verify) {
      const page = await browser.newPage({ viewport, hasTouch, isMobile: hasTouch, reducedMotion: hasTouch ? 'reduce' : 'no-preference' });
      try {
        await page.setContent(fixture(config));
        const binding = {
          name: 'Filters',
          sheet: page.getByRole('dialog', { includeHidden: true }),
          open: () => page.getByRole('button', { name: 'Open sheet' }).click(),
          close: () => page.getByRole('button', { name: 'Close', exact: true }).click(),
        };
        await verify(page, binding);
      } finally {
        await page.close();
      }
    }

    for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 800 }]) {
      for (const hasTouch of [true, false]) {
        const label = `${viewport.width}×${viewport.height}, hasTouch=${hasTouch}`;
        for (const [description, config] of passes) {
          test(`${label}: ${description}`, async () => {
            await withFixture(viewport, hasTouch, config, async (page, binding) => {
              const { metrics } = await assertModalBottomSheet(page, binding);
              assert.equal(metrics.backgroundSpacerInjected, Boolean(config.shortPage));
              assert.equal(metrics.fixedBodyLock, Boolean(config.fixed));
              assert.equal(metrics.backgroundRestoredY, metrics.backgroundStartY);
              assert.equal(await page.evaluate(() => document.body.lastElementChild.localName), 'script');
              assert.equal(await page.evaluate(() => window.scrollY), 0);
            });
          });
        }
      }
    }

    for (const [description, config, expected] of failures) {
      test(description, async () => {
        await withFixture({ width: 390, height: 844 }, true, config, async (page, binding) => {
          const { pass, findings } = await checkModalBottomSheet(page, binding);
          assert.equal(pass, false);
          assert.deepEqual([...new Set(findings.map(({ code }) => code))], [expected], JSON.stringify(findings));
          assert.equal(await page.locator('#sheet').isVisible(), false);
        });
      });
    }

    test('custom scroll target, handle, scroll body and distances', async () => {
      await withFixture({ width: 360, height: 800 }, false, { customBackground: true, tall: true }, async (page, binding) => {
        const { metrics } = await assertModalBottomSheet(page, {
          ...binding, sheet: '#sheet', handle: page.locator('.handle'), scrollBody: '.content',
          backgroundScrollTarget: '#scroller', ensureScrollableBackground: false,
          snapBackDistancePx: 24, dismissDistancePx: 150, checkInternalScroll: false,
        });
        assert.equal(metrics.snapBack.distance, 24);
        assert.equal(metrics.dismiss.distance, 154);
        assert.equal(metrics.backgroundSpacerInjected, false);
      });
    });

    test('a dismissed sheet can remain mounted offscreen', async () => {
      await withFixture({ width: 390, height: 844 }, true, { remainMounted: true }, async (page, binding) => {
        await assertModalBottomSheet(page, {
          ...binding, close: async () => { throw new Error('dismissed sheet was closed again'); },
        });
        assert.equal(await page.locator('#sheet').count(), 1);
        assert.equal(await page.locator('#sheet').evaluate((sheet) => sheet.getBoundingClientRect().top), 844);
      });
    });

    test('cleans up the spacer when the opener throws', async () => {
      await withFixture({ width: 390, height: 844 }, true, { shortPage: true }, async (page, binding) => {
        await assert.rejects(assertModalBottomSheet(page, {
          ...binding, open: async () => { throw new Error('fixture opener failed'); },
        }), /fixture opener failed/);
        assert.equal(await page.evaluate(() => document.body.lastElementChild.localName), 'script');
        assert.equal(await page.evaluate(() => window.scrollY), 0);
      });
    });

    test('the assertion reports the rule, name and finding', async () => {
      await withFixture({ width: 360, height: 800 }, false, { missingHandle: true }, async (page, binding) => {
        await assert.rejects(assertModalBottomSheet(page, binding), /UI-28 Filters: missing-grab-handle/);
      });
    });
  });
}
