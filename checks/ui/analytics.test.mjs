import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, webkit } from 'playwright';
import { assertAnalyticsBreakdowns } from './analytics.mjs';

const origin = 'https://analytics.example.test';
const inventory = {
  analytics: {
    requests: { dimensions: ['Model', 'Route'], comparisons: ['day'] },
    duration: { dimensions: ['Host'], comparisons: [] },
  },
  stats: {
    jobs: { dimensions: ['Lane'], comparisons: [] },
  },
};

function fixtureChart(id, total, segments, badge = '') {
  return `<section class="chart" id="${id}">
    <h2>${id}</h2><span class="total">${total}</span>${badge}
    <button class="breakdown">Add breakdown</button>
    <div class="choices" hidden>${segments.map(([dimension]) =>
      `<button class="choice">${dimension}</button>`).join('')}</div>
    ${segments.map(([dimension, name, value]) => `<section data-group="${dimension}" hidden>
      <h3>${dimension}</h3><button class="segment">${name}</button><span class="value">${value}</span>
    </section>`).join('')}
  </section>`;
}

function fixture(path, defect) {
  const delta = { 'badge-with-period': '+12% vs same time yesterday', unsigned: '12%' }[defect] ?? '+12%';
  const badge = defect === 'missing-badge' ? '' :
    `<span class="delta">${delta}</span><button class="info">Comparison info</button>`;
  const requests = fixtureChart('requests', defect === 'empty-chart' ? '' : 42,
    [['Model', 'Orchid', defect === 'empty-segment' ? '' : 7], ['Route', 'Web', 12]], badge);
  const duration = fixtureChart('duration', 98, [['Host', 'East', 28]]);
  const jobs = fixtureChart('jobs', 20, [['Lane', 'Intake', 3]]);
  const views = {
    '/analytics': requests + duration +
      (defect === 'extra-chart' ? fixtureChart('errors', 3, [['Route', 'Web', 2]]) : ''),
    '/stats': jobs,
  };
  const main = (route) => `<main id="${route.slice(1)}">
    <div class="filters"><span class="key">Range</span> <span class="selected">Today</span></div>
    ${views[route]}
  </main>`;

  return `<!doctype html>
  <style>.total, .value { display: inline-block; min-width: 1ch; min-height: 1em; }</style>
  ${path === '/app' ? Object.keys(views).map(main).join('') : main(path)}
  <aside id="comparison" hidden><p>${defect === 'missing-period' ? 'More info' : 'vs same time yesterday'}</p></aside>
  <section id="detail" hidden>
    <h2></h2>
    <span class="key">${defect === 'wrong-filter-key' ? 'Window' : 'Range'}</span>
    <span class="selected">${defect === 'lost-filter' ? 'All time' : 'Today'}</span>
    <span class="detail-value"></span>
  </section>
  <script>
    const defect = ${JSON.stringify(defect)};
    const detailValues = {
      Today: { Orchid: 3, Web: 5, East: 11, Intake: 2 },
      'All time': { Orchid: 21, Web: 36, East: 84, Intake: 9 },
    };
    if (location.pathname === '/app') {
      for (const view of document.querySelectorAll('main')) {
        if ('#' + view.id !== location.hash) view.remove();
      }
    }
    document.addEventListener('click', ({ target }) => {
      const chart = target.closest('.chart');
      if (target.matches('.breakdown')) chart.querySelector('.choices').hidden = false;
      if (target.matches('.choice') && defect !== 'no-add') {
        chart.querySelector('[data-group="' + target.textContent + '"]').hidden = false;
        chart.querySelector('.choices').hidden = true;
        if (defect === 'filter-lost-on-add') document.querySelector('main .selected').textContent = 'All time';
      }
      if (target.matches('.info')) document.querySelector('#comparison').hidden = false;
      if (target.matches('.segment')) {
        const detail = document.querySelector('#detail');
        const segment = target.textContent;
        const activeRange = chart.closest('main').querySelector('.selected').textContent;
        const range = defect === 'unfiltered-detail-data' ? 'All time' : activeRange;
        detail.querySelector('h2').textContent = defect === 'wrong-detail' ? 'Other' : segment;
        detail.querySelector('.detail-value').textContent = detailValues[range][segment];
        detail.hidden = false;
      }
    });
  </script>`;
}

function dimension(name, segmentLabel, expectedValue, expectedDetailValue) {
  return {
    add: async (_page, chart) => {
      await chart.getByRole('button', { name: 'Add breakdown' }).click();
      await chart.getByRole('button', { name, exact: true }).click();
    },
    added: `[data-group="${name}"]`,
    dimension: 'h3',
    dimensionLabel: name,
    segment: '.segment',
    segmentLabel,
    segmentValue: '.value',
    expectedValue,
    detail: '#detail',
    detailLabel: 'h2',
    detailValue: '.detail-value',
    expectedDetailValue,
    filter: {
      key: 'Range', value: 'Today',
      before: { key: 'main .key', value: 'main .selected' },
      after: { key: '.key', value: '.selected' },
    },
  };
}

function chart(id, expectedValue, dimensions, comparisons = {}) {
  return { selector: `#${id}`, populated: '.total', expectedValue, badges: '.delta', dimensions, comparisons };
}

function bindings() {
  return {
    inventory: structuredClone(inventory),
    routes: {
      analytics: {
        url: `${origin}/analytics`, ready: '#analytics', charts: '.chart',
        bindings: {
          requests: chart('requests', '42', {
            Model: dimension('Model', 'Orchid', '7', '3'),
            Route: dimension('Route', 'Web', '12', '5'),
          }, {
            day: {
              selector: '.delta', delta: '+12%',
              openInfo: (_page, requests) => requests.getByRole('button', { name: 'Comparison info' }).click(),
              info: '#comparison', periodSelector: 'p', period: 'vs same time yesterday',
            },
          }),
          duration: chart('duration', '98', { Host: dimension('Host', 'East', '28', '11') }),
        },
      },
      stats: {
        url: `${origin}/stats`, ready: '#stats', charts: '.chart',
        bindings: { jobs: chart('jobs', '20', { Lane: dimension('Lane', 'Intake', '3', '2') }) },
      },
    },
  };
}

for (const engine of [chromium, webkit]) {
  describe(`UI-29 analytics fixtures in ${engine.name()}`, () => {
    let browser;
    before(async () => { browser = await engine.launch(); });
    after(async () => { await browser?.close(); });

    async function run(defect, options = bindings()) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      let loads = 0;
      try {
        await page.route(`${origin}/**`, (route) => {
          const request = route.request();
          if (request.isNavigationRequest()) loads += 1;
          return route.fulfill({
            status: defect === 'reset-http-error' && loads === 2 ? 503 : 200,
            contentType: 'text/html',
            body: fixture(new URL(request.url()).pathname, defect),
          });
        });
        return await assertAnalyticsBreakdowns(page, options);
      } finally {
        await page.close();
      }
    }

    test('observes populated charts, dimension journeys, and comparison info', async () => {
      const observations = await run();
      assert.deepEqual(observations.map(({ route, chart }) => [route, chart]), [
        ['analytics', 'requests'], ['analytics', 'duration'], ['stats', 'jobs'],
      ]);
      const [requests] = observations;
      assert.deepEqual(requests.comparisons, [{ id: 'day', delta: '+12%', period: 'vs same time yesterday' }]);
      assert.deepEqual(requests.dimensions.map(({ id, segment, value, detailValue }) => [id, segment, value, detailValue]), [
        ['Model', 'Orchid', '7', '3'], ['Route', 'Web', '12', '5'],
      ]);
      for (const observation of observations) {
        for (const { before, after } of observation.dimensions) {
          assert.deepEqual(before, { key: 'Range', value: 'Today' });
          assert.deepEqual(after, before);
        }
      }
    });

    test('reopens hash routes with fresh comparison and breakdown state', async () => {
      const options = bindings();
      options.routes.analytics.url = `${origin}/app#analytics`;
      options.routes.stats.url = `${origin}/app#stats`;
      for (const route of Object.values(options.routes)) {
        route.prepare = async (page) => {
          const openInteractions = page.locator('#comparison:visible, #detail:visible, [data-group]:visible');
          assert.equal(await openInteractions.count(), 0, 'route reopened with visible interaction state');
        };
      }
      assert.deepEqual(await run('', options), await run());
      await assert.rejects(run('reset-http-error', options), /did not serve .* \(503\)/);
    });

    for (const [defect, message] of [
      ['extra-chart', /rendered count differs from inventory/],
      ['empty-chart', /populated value must be nonempty/],
      ['missing-badge', /waiting for/],
      ['badge-with-period', /must show a signed delta only/],
      ['unsigned', /must show a signed delta only/],
      ['missing-period', /information period/],
      ['no-add', /waiting for/],
      ['empty-segment', /segment value must be nonempty/],
      ['wrong-detail', /opened the wrong segment/],
      ['wrong-filter-key', /detail filter key/],
      ['lost-filter', /detail filter value/],
      ['unfiltered-detail-data', /UI-29 analytics\/requests\/Model detail value/],
      ['filter-lost-on-add', /before drill filter value/],
    ]) {
      test(`rejects ${defect}`, async () => {
        await assert.rejects(run(defect), message);
      });
    }

    test('rejects empty or incomplete bindings', async () => {
      await assert.rejects(run('', { inventory: {}, routes: {} }), /routes inventory is empty/);
      const missingRoute = bindings();
      delete missingRoute.routes.stats;
      await assert.rejects(run('', missingRoute), /routes bindings must match inventory/);
      const emptyCharts = bindings();
      emptyCharts.inventory.analytics = {};
      emptyCharts.routes.analytics.bindings = {};
      await assert.rejects(run('', emptyCharts), /charts inventory is empty/);
      const missingDimension = bindings();
      delete missingDimension.routes.analytics.bindings.requests.dimensions.Route;
      await assert.rejects(run('', missingDimension), /dimensions bindings must match inventory/);
      const missingDetailSelector = bindings();
      delete missingDetailSelector.routes.analytics.bindings.requests.dimensions.Model.detailValue;
      await assert.rejects(run('', missingDetailSelector), /detail value selector must be nonempty text/);
      const missingDetailExpectation = bindings();
      delete missingDetailExpectation.routes.analytics.bindings.requests.dimensions.Model.expectedDetailValue;
      await assert.rejects(run('', missingDetailExpectation), /expected detail value must be nonempty text/);
      const aliasedCharts = bindings();
      aliasedCharts.routes.analytics.bindings.duration.selector = '#requests';
      await assert.rejects(run('', aliasedCharts), /chart.*bindings overlap/);
    });
  });
}
