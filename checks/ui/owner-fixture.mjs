const origin = 'https://owner.example.test';
const valueURL = `${origin}/api/value`;
const extraURL = `${origin}/api/extra`;
export const reply = (value) => ({ json: { value } });
export const announcementTitle = 'Service note';
export const sentinels = ['**Owner fixture detail**', 'ux-fixture-id-741', 'ops/ux-fixture-741.md'];
const warning = '<svg data-icon="warning" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1 15 14H1Z M8 5v4m0 2v1" fill="none" stroke="currentColor"/></svg>';

function fixture(defect, autoLoad, progressPosition) {
  const freshness = '<span id="page-freshness" data-ui-freshness="page">Updated just now</span>';
  const position = {
    'viewport-top': 'position: fixed; top: 0;',
    'topbar-top': 'position: absolute; top: 0;',
    'topbar-bottom': 'position: absolute; bottom: 0;',
    'mid-page': 'position: fixed; top: 45vh;',
  }[progressPosition];
  return `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body { margin: 0; font: 16px system-ui; }
    header { position: relative; margin-top: 12px; display: flex; align-items: center; justify-content: space-between; padding: 4px 12px; }
    main { padding: 12px; }
    h1 { margin: 0; font-size: 24px; }
    #progress { ${position} inset-inline: 0; height: 2px; background: currentColor; }
    @keyframes pulse { to { opacity: 0.5; } }
    @media (prefers-reduced-motion: no-preference) {
      #progress { animation: pulse 1s ease-in-out infinite alternate; }
    }
    ${defect === 'moves' ? '#progress { animation: pulse 1s ease-in-out infinite alternate; }' : ''}
    ${defect === 'second-freshness-row' ? 'header { flex-direction: column; }' : ''}
    [hidden] { display: none; }
  </style>
  <header data-ui-topbar>
    <div id="progress" hidden></div>
    <h1 id="page-title" data-ui-topbar-slot="title">Overview</h1>
    ${defect === 'moved-freshness' ? '' : freshness}
  </header>
  ${defect === 'moved-freshness' ? freshness : ''}
  ${defect === 'duplicate-freshness' ? '<p>Updated 4 minutes ago</p>' : ''}
  <main>
    <p>Updated 5 minutes ago</p>
    <time title="Updated 2026-12-08T04:00:00Z">04:00</time>
    <p id="value"></p><p id="stale" hidden>Stale · the source did not respond</p>
    <p id="unavailable" hidden>Unavailable</p><p id="extra"></p>
    <button id="refresh">Refresh</button><button id="refresh-extra">Refresh extra</button>
    <details id="announcements" ${defect === 'expanded' ? 'open' : ''} ${defect === 'hidden-announcement' ? 'hidden' : ''}>
      <summary>${announcementTitle}</summary>
      <p title="${defect === 'expanded' ? '' : sentinels[1]}">${defect === 'expanded' ? 'More details' : sentinels.join(' ')}</p>
    </details>
    ${defect === 'markdown' ? `<p>${sentinels[0]}</p>` : ''}
    ${defect === 'id' ? `<button aria-label="${sentinels[1]}">Open</button>` : ''}
    ${defect === 'file' ? `<p>${sentinels[2]}</p>` : ''}
    <button aria-describedby="report-help report-detail" ${defect === 'hidden-metadata' ? 'hidden' : ''}
      title="${['title', 'hidden-metadata'].includes(defect) ? sentinels[1] : 'Open the report'}">Report</button>
    <span id="report-help" hidden>View the latest report.</span>
    <span id="report-detail" hidden>${['description', 'hidden-metadata'].includes(defect) ? sentinels[2] : 'Opens in this window.'}</span>
    <section id="status">
      ${defect === 'warning-empty' ? warning : ''}<span>Nothing needs you</span>
    </section>
    <button id="attention">Load attention state</button>
  </main>
  <script>
    const defect = ${JSON.stringify(defect)};
    const value = document.querySelector('#value');
    const stale = document.querySelector('#stale');
    const unavailable = document.querySelector('#unavailable');
    const progress = document.querySelector('#progress');
    let lastGood;
    let pending = 0;

    async function refresh(extra = false) {
      pending++;
      progress.hidden = defect === 'missing-progress';
      if (!extra && lastGood !== undefined && ['flash-blank', 'flash-unavailable'].includes(defect)) {
        value.textContent = defect === 'flash-blank' ? '' : 'Unavailable';
        await Promise.resolve();
        value.textContent = lastGood;
      }
      if (lastGood === undefined && defect === 'early-unavailable') {
        unavailable.hidden = false;
        await Promise.resolve();
        unavailable.hidden = true;
      }

      try {
        const response = await fetch(extra ? '/api/extra' : '/api/value');
        if (!response.ok) throw new Error('Source did not respond');
        const data = await response.json();
        if (extra) {
          document.querySelector('#extra').textContent = data.value;
        } else {
          lastGood = data.value;
          value.textContent = lastGood;
          if (defect !== 'stays-stale') stale.hidden = true;
          unavailable.hidden = true;
        }
      } catch {
        if (lastGood === undefined) {
          unavailable.hidden = defect === 'missing-unavailable';
          stale.hidden = defect !== 'initial-failure-stale';
        } else {
          stale.hidden = defect === 'missing-stale';
          unavailable.hidden = defect !== 'unavailable-with-prior-value';
        }
      } finally {
        pending--;
        progress.hidden = pending === 0 || defect === 'first-response-hides-progress' ||
          (extra && defect === 'newer-response-hides-progress');
      }
    }

    document.querySelector('#refresh').onclick = () => refresh();
    document.querySelector('#refresh-extra').onclick = () => refresh(true);
    document.querySelector('#attention').onclick = () => {
      document.querySelector('#status').innerHTML =
        (defect === 'missing-warning' ? '' : ${JSON.stringify(warning)}) + '<span>A decision needs you</span>';
    };
    if (${autoLoad}) refresh();
  </script>`;
}

export async function ownerFixture(page, defect = '', { autoLoad = false, progressPosition = 'viewport-top' } = {}) {
  const url = `${origin}/overview`;
  await page.route(url, (route) => route.fulfill({
    contentType: 'text/html',
    body: fixture(defect, autoLoad, progressPosition),
  }));
  return {
    open: () => page.goto(url),
    value, stale, unavailable, progress,
    firstValue: '42',
    recoveredValue: '51',
    initialReply: reply('42'),
    recoveryReply: reply('51'),
    load: { url: valueURL, start: () => page.goto(url) },
    refresh: { url: valueURL, start: () => page.locator('#refresh').click() },
    first: {
      url: valueURL,
      start: () => page.locator('#refresh').click(),
      reply: reply('42'),
      settled: () => page.getByText('42', { exact: true }).waitFor({ state: 'visible' }),
    },
    second: {
      url: extraURL,
      start: () => page.locator('#refresh-extra').click(),
      reply: reply('Extra result'),
      settled: () => page.getByText('Extra result', { exact: true }).waitFor({ state: 'visible' }),
    },
  };
}

const value = '#value';
const stale = '#stale';
const unavailable = '#unavailable';
const progress = '#progress';
