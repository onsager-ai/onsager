// The caller supplies the recorded outcomes. The layouts only summarize and display them.
const verdicts = {
  pass: ['✓', 'Pass'], fail: ['×', 'Fail'], inconclusive: ['?', 'Inconclusive'],
  pending: ['…', 'Pending'],
};
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

const datePart = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric',
});
const timePart = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
const formatDate = (value, withSeconds = true) => {
  if (!value) return '—';
  const date = new Date(value);
  const time = timePart.format(date);
  return `${datePart.format(date)} · ${withSeconds ? time : time.slice(0, 5)} UTC`;
};

function badge(verdict, label) {
  const [icon, name] = Object.hasOwn(verdicts, verdict) ? verdicts[verdict] : verdicts.pending;
  const tone = Object.hasOwn(verdicts, verdict) && verdict !== 'pending' ? verdict : 'not-measured';
  return `<span class="status ${tone}"><b aria-hidden="true">${icon}</b>${escape(label ?? name)}</span>`;
}

function href(view, params = {}) {
  return '#' + new URLSearchParams({ view, ...params });
}

function routeLink(target, content, className = '', current = '') {
  return `<a class="${className}" href="${escape(target)}"${current ? ` aria-current="${current}"` : ''}>${content}</a>`;
}

function facts(items, className = 'fact-list') {
  return `<dl class="${className}">${items.map(([label, value]) =>
    `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`,
  ).join('')}</dl>`;
}

function table(label, columns, rows) {
  if (!rows.length) return '<p class="muted">No records yet.</p>';
  return `<table class="data-table" aria-label="${escape(label)}">
    <thead><tr>${columns.map(col => `<th scope="col">${escape(col)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(({ heading, cells, current }) => `<tr${current ? ' class="selected"' : ''}>
      <th scope="row">${heading}</th>
      ${cells.map((cell, index) => `<td${cell.date ? ' class="table-date"' : ''}>
        <span class="cell-label" aria-hidden="true">${escape(columns[index + 1])}</span>${cell.date ? escape(cell.date) : cell.html ?? escape(cell.text)}
      </td>`).join('')}</tr>`).join('')}</tbody>
    </table>`;
}

function detail(title, content, id = '') {
  return `<details${id ? ` id="${id}"` : ''}><summary>${escape(title)}</summary>
    <div class="stack">${content}</div></details>`;
}

function code(value) {
  return `<pre class="code">${escape(value)}</pre>`;
}

function header(context, title, scope) {
  return `<header class="heading"><p class="eyebrow crumb">${context}</p>
    <h1 tabindex="-1">${escape(title)}</h1><div class="scope-line">${scope}</div></header>`;
}

function recordList(items, ordered = false) {
  const tag = ordered ? 'ol' : 'ul';
  return `<${tag} class="clean records">${items.map(({ heading, verdict, description }) =>
    `<li><div class="record-head">${heading}${badge(verdict)}</div>
    <p class="muted">${escape(description)}</p></li>`,
  ).join('')}</${tag}>`;
}

function counts(items) {
  return {
    pass: items.filter(item => item.verdict === 'pass').length,
    fail: items.filter(item => item.verdict === 'fail').length,
    inconclusive: items.filter(item => item.verdict === 'inconclusive').length,
    pending: items.filter(item => !item.verdict || item.verdict === 'pending').length,
  };
}

function countBadges(totals) {
  return `<div class="mini status-list">${badge('pass', `${totals.pass} passed`)}
    ${badge('fail', `${totals.fail} failed`)}${badge('inconclusive', `${totals.inconclusive} inconclusive`)}
    ${totals.pending ? badge('pending', `${totals.pending} pending`) : ''}</div>`;
}

function quantity(count, singular) {
  return `${count} ${singular}${count === 1 ? '' : 's'}`;
}

const runHref = (run, params = {}) => href('run', { run: run.id, ...params });
const checkHref = (run, criterion, check) => runHref(run, { criterion: criterion.id, check: check.id });
const runName = run => `${run.verificationName} #${run.number}`;
const runLink = run => routeLink(runHref(run), escape(runName(run)));
const verificationRuns = (runs, verification) => runs.filter(run => run.verificationId === verification.id);
const passText = run => `${counts(run.criteria).pass} of ${run.criteria.length} criteria passed`;

function resultSection(tone, heading, content) {
  return `<section class="box result ${tone}"><h2>${escape(heading)}</h2>${content}</section>`;
}

function readModel(model) {
  const { verifications } = model;
  const runs = verifications.flatMap(verification => verification.runs.map(run => ({
    ...run, verificationId: verification.id, verificationName: verification.name,
  })));
  runs.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt) || b.number - a.number);
  return { verifications, runs };
}

function dashboardHeader(view, reference) {
  const nav = [['overview', 'Overview'], ['runs', 'Runs'], ['verifications', 'Verifications']]
    .map(([target, label]) => routeLink(href(target), label, '', view === target ? 'page' : '')).join('');
  return `<header class="desktop-top"><div class="desktop-top-inner">
    <a class="brand" href="${href('overview')}"><svg aria-hidden="true" viewBox="0 0 32 32" width="32" height="32">
      <g fill="currentColor">
        <rect x="2" y="2" width="28" height="4"/>
        <rect x="2" y="26" width="28" height="4"/>
        <rect x="2" y="6" width="4" height="20"/>
        <rect x="26" y="6" width="4" height="20"/>
        <rect x="11" y="11" width="10" height="10"/>
      </g>
    </svg> Duhem</a><nav class="app-nav" aria-label="Dashboard">${nav}</nav>
    ${reference ? routeLink(reference.sheet, 'Token sheet', 'review-link') : ''}
  </div></header>`;
}

function runTable(runs, heading) {
  return table(heading, ['Run', 'Verdict', 'State', 'Started'], runs.map(run => ({
    heading: runLink(run),
    cells: [{ html: badge(run.verdict) }, { text: run.state }, { date: formatDate(run.startedAt) }],
  })));
}

function overview({ runs, verifications }) {
  const totals = counts(runs);
  const decided = totals.pass + totals.fail;
  const latestDate = runs[0]?.startedAt?.slice(0, 10);
  const latestRuns = latestDate ? runs.filter(run => run.startedAt?.slice(0, 10) === latestDate) : [];
  const trend = counts(latestRuns);
  const failing = verifications.filter(verification => verificationRuns(runs, verification)[0]?.verdict === 'fail').length;

  return `${header('Dashboard', 'Overview', '<p class="muted">Verification health across all recorded runs</p>')}
    <section class="box"><h2>Recorded health</h2>${facts([
      ['Pass rate', decided ? `${Math.round(100 * totals.pass / decided)}% · ${totals.pass} / ${decided} decided` : 'No decided runs'],
      ['Failing verifications', `${failing} / ${verifications.length}`],
      ['Running runs', runs.filter(run => run.state === 'Running').length],
      ['Recorded runs', `${runs.length} · ${quantity(verifications.length, 'verification')}`],
    ], 'fact-grid')}</section>
    <div class="detail-layout wide-sidebar">
      <section class="box"><h2>Recent runs</h2>${runTable(runs.slice(0, 10), 'Recent runs')}</section>
      <section class="box"><h2>Recent trend</h2>
        ${latestDate ? `<p>${datePart.format(new Date(latestDate))} · ${quantity(latestRuns.length, 'recorded run')}</p>
          <div class="trend-line" aria-hidden="true">${['pass', 'fail', 'inconclusive', 'pending'].map(verdict =>
            trend[verdict] ? `<span class="trend-${verdict}" style="flex: ${trend[verdict]}"></span>` : '',
          ).join('')}</div>${countBadges(trend)}` : '<p class="muted">No run trend yet.</p>'}
      </section>
    </div>`;
}

function verificationsView({ verifications, runs }, params) {
  const selected = verifications.find(item => item.id === params.get('verification')) ?? verifications[0];
  const selectedRuns = selected ? verificationRuns(runs, selected).slice(0, 10) : [];
  return `${header('Dashboard', 'Verifications', `<p class="muted">${quantity(verifications.length, 'verification')} · latest verdict and run history</p>`)}
    <div class="detail-layout wide-sidebar">
      <section class="box"><h2>Recorded verifications</h2>
        ${table('Verifications', ['Verification', 'Latest verdict', 'State', 'Runs', 'Latest run'], verifications.map(item => {
          const all = verificationRuns(runs, item);
          const latest = all[0];
          const current = item === selected;
          return {
            current,
            heading: routeLink(href('verifications', { verification: item.id }), escape(item.name), '', current ? 'location' : ''),
            cells: [
              { html: latest ? badge(latest.verdict) : '—' }, { text: latest?.state ?? '—' },
              { text: all.length }, { date: formatDate(latest?.startedAt) },
            ],
          };
        }))}
      </section>
      ${selected ? `<section class="box" id="recent-runs"><h2>${escape(selected.name)} · Recent runs</h2>
        ${selectedRuns.length ? recordList(selectedRuns.map(run => ({
          heading: runLink(run), verdict: run.verdict, description: `${run.state} · ${passText(run)}`,
        }))) : '<p class="muted">No runs recorded.</p>'}</section>` : ''}
    </div>`;
}

function runTabs(run, active, resultsHref) {
  return `<nav class="tabs" aria-label="Run report">${[
    ['Summary', runHref(run)], ['Results', resultsHref], ['Definition', runHref(run, { section: 'definition' })],
  ].map(([label, target]) => active === label
    ? `<strong aria-current="page">${label}</strong>`
    : label === 'Definition' && !run.definition
      ? '<span>Definition</span>'
      : routeLink(target, label)).join('')}</nav>`;
}

function criteriaTree(run, current, linkFor) {
  return `<nav class="box tree" aria-labelledby="tree-title" id="criteria">
    <h2 id="tree-title">Criteria and checks</h2>
    ${run.criteria.length ? `<ul class="tree-list">${run.criteria.map(criterion => `
      <li><div class="tree-row"><strong>${escape(criterion.id)}</strong>${badge(criterion.verdict)}</div>
        <p class="muted tree-description">${escape(criterion.description)}</p>
        ${criterion.checks.length ? `<ul>${criterion.checks.map(check => `<li>${routeLink(
          linkFor(criterion, check), `<strong>${escape(check.id)}</strong>${badge(check.verdict)}`,
          'tree-row', current?.check === check ? 'location' : '',
        )}</li>`).join('')}</ul>` : ''}
      </li>`).join('')}</ul>` : '<p class="muted">No criteria recorded.</p>'}
  </nav>`;
}

function runEvidence(run) {
  return `<section class="box"><h2>Run evidence</h2>
    ${facts([['Run ID', run.id], ['Started', formatDate(run.startedAt)]])}
    ${run.definition ? detail('Definition excerpt', code(run.definition), 'definition') : ''}
  </section>`;
}

function assertionRecords(check) {
  return check.assertions.length ? recordList(check.assertions.map(assertion => ({
    heading: `<strong>${escape(assertion.name)}</strong>`,
    verdict: assertion.verdict,
    description: assertion.description,
  })), true) : '<p class="muted">No assertions recorded.</p>';
}

function evidenceValue(value) {
  return typeof value === 'string' ? value : JSON.stringify(value) ?? '—';
}

function valuePair(failure) {
  return failure && (Object.hasOwn(failure, 'expected') || Object.hasOwn(failure, 'observed')) ? `
    <div class="grid numbers">
      <div class="metric">Expected<strong>${escape(evidenceValue(failure.expected))}</strong></div>
      <div class="metric observed">Observed<strong>${escape(evidenceValue(failure.observed))}</strong></div>
    </div>` : '';
}

function recordedSteps(run, check) {
  return `<section class="box" id="steps">
    <h2>${check.steps.length === 1 ? 'Recorded step' : 'Recorded steps'}</h2>
    ${check.steps.length ? recordList(check.steps.map(step => ({
      heading: `<b>${escape(step.id)}</b>`, verdict: step.verdict, description: step.description,
    }))) : '<p class="muted">No steps recorded.</p>'}
    ${check.steps.map(step => Object.hasOwn(step, 'output')
      ? detail(step.outputLabel ?? `Recorded output · ${step.id}`, code(evidenceValue(step.output))) : '').join('')}
    ${detail('Check metadata', facts([
      ['Check ID', check.id], ['Delivery-web layer', check.layer ?? '—'],
      ['Check duration', check.durationMs == null ? '—' : `${check.durationMs} ms`], ['Run ID', run.id],
    ]))}
  </section>`;
}

function checkView(run, { criterion, check }) {
  const current = { criterion, check };
  const jump = section => runHref(run, { criterion: criterion.id, check: check.id, section });
  const failed = check.assertions.find(assertion => assertion.verdict === 'fail');
  const tone = check.verdict === 'fail' ? 'fail' : 'neutral';
  const when = run.finishedAt ? `${run.state} ${formatDate(run.finishedAt, false)}` : run.state;
  const runVerdict = run.verdict === 'fail' ? 'Run failed'
    : run.verdict === 'pass' ? 'Run passed' : `Run ${run.verdict ?? 'pending'}`;
  const title = [check.operation, check.name].filter(Boolean).join(' · ');
  return `${header(
    routeLink(runHref(run), escape(`${runName(run)} / Results / ${criterion.id} / ${check.id}`)),
    title,
    `<p class="muted">${escape([when, runVerdict, passText(run)].join(' · '))}</p>`,
  )}
    ${runTabs(run, 'Results', checkHref(run, criterion, check))}
    <div class="detail-layout tree-layout">
      <div class="detail-stack">
        <section class="box result ${tone}"><div>${badge(check.verdict)}</div>
          ${check.headline ? `<h2>${escape(check.headline)}</h2>` : ''}
          ${check.summary ? `<p>${escape(check.summary)}</p>` : ''}
          ${routeLink(jump('steps'), 'Inspect the recorded step →', 'action')}
        </section>
        <div class="evidence-grid">
          ${failed ? `<section class="box fail"><h2>${escape(failed.name)}</h2>${valuePair(failed)}
            ${failed.expression ? detail('Exact assertion', code(failed.expression)) : ''}
          </section>` : ''}
          <section class="box"><h2>Assertions</h2>${assertionRecords(check)}</section>
        </div>
        ${recordedSteps(run, check)}
      </div>
      ${criteriaTree(run, current, (group, item) => checkHref(run, group, item))}
    </div>`;
}

function verifiedScope(run, checks, pendingFacts = false) {
  const criteriaTotals = counts(run.criteria);
  const checkTotals = counts(checks.map(item => item.check));
  return `<section class="box" id="scope"><h2>Verified scope</h2>
    <p>${run.criteria.length - criteriaTotals.pending} of ${run.criteria.length} criteria and
       ${checks.length - checkTotals.pending} of ${checks.length} checks have recorded outcomes.</p>
    ${countBadges(checkTotals)}
    ${pendingFacts ? facts([['Pending checks', checkTotals.pending], ['Pending criteria', criteriaTotals.pending]]) : ''}
    ${externalEvidence(run.artifactUrl)}
  </section>`;
}

function externalEvidence(url) {
  if (!url) return '';
  const link = URL.parse(url);
  return link && ['https:', 'http:'].includes(link.protocol)
    ? routeLink(link.href, 'Open original CI evidence artifact') : '';
}

function summaryHeader(run, showCriteria = false) {
  const when = run.finishedAt ? `${run.state} ${formatDate(run.finishedAt, false)}` : run.state;
  const details = [when, run.durationMs == null ? '' : `${run.durationMs} ms`, showCriteria ? passText(run) : ''];
  return header(escape(runName(run)), 'Run summary',
    `${badge(run.verdict)}<p class="muted">${escape(details.filter(Boolean).join(' · '))}</p>`);
}

function passingSummary(run, checks, selected) {
  const pick = (criterion, check) => runHref(run, {
    selectedCriterion: criterion.id, selectedCheck: check.id, section: 'selected-check',
  });
  const totals = counts(checks.map(item => item.check));
  const operations = checks.map(item => item.check.operation).filter(Boolean);
  const visible = selected?.check;
  const title = totals.pass === 2 && checks.length === 2 ? 'Both checks passed' : `${quantity(totals.pass, 'check')} passed`;
  const summaryParams = selected ? { selectedCriterion: selected.criterion.id, selectedCheck: visible.id } : {};
  const jump = section => runHref(run, { ...summaryParams, section });
  return `${summaryHeader(run)}${runTabs(run, 'Summary', jump('criteria'))}
    <div class="detail-layout tree-layout">
      <div class="detail-stack">
        <section class="box"><h2>${title}</h2>
          ${operations.length ? `<p>The recorded run verified ${escape(new Intl.ListFormat('en').format(operations))}.</p>` : ''}
          ${routeLink(jump('scope'), 'Review verified scope →', 'action')}
        </section>
        <div class="evidence-grid">
          <section class="box" id="scope"><h2>Verified scope</h2>
            ${facts([
              ['Criteria passed', `${counts(run.criteria).pass} / ${run.criteria.length}`],
              ['Checks passed', `${totals.pass} / ${checks.length}`],
            ], 'fact-grid')}
            ${totals.pass === checks.length
              ? '<p class="muted">No checks failed or remained inconclusive or pending.</p>'
              : countBadges(totals)}
          </section>
          ${visible ? `<section class="box" id="selected-check"><h2>${escape(visible.id)} · ${escape(visible.name)}</h2>
            ${visible.operation ? `<p>${escape(visible.operation)}</p>` : ''}
            ${assertionRecords(visible)}
          </section>` : ''}
        </div>
        ${runEvidence(run)}
      </div>
      ${criteriaTree(run, selected, pick)}
    </div>`;
}

function inconclusiveSummary(run, checks, selected) {
  const observation = selected?.check.observation;
  const select = (criterion, check) => runHref(run, {
    selectedCriterion: criterion.id, selectedCheck: check.id, section: 'missing-evidence',
  });
  return `${summaryHeader(run)}${runTabs(run, 'Summary', runHref(run, { section: 'missing-evidence' }))}
    <div class="detail-layout tree-layout"><div class="detail-stack">
      ${resultSection('inconclusive', observation?.headline ?? 'The run was inconclusive', `
        ${observation?.reason ? `<p>Recorded reason <code>${escape(observation.reason)}</code></p>` : ''}
        ${routeLink(runHref(run, { section: 'missing-evidence' }), 'Inspect recorded evidence →', 'action')}
      `)}
      <div class="evidence-grid">
        <section class="box" id="missing-evidence">
          <h2>${escape(observation?.title ?? 'Recorded evidence')}${selected ? ` · ${escape(selected.check.id)}` : ''}</h2>
          ${observation?.description ? `<p>${observation.step ? `Step <code>${escape(observation.step)}</code> ` : ''}${escape(observation.description)}</p>` : ''}
          ${observation?.error ? code(observation.error) : ''}
          ${observation?.diagnostic ? detail(`Diagnostic step · ${observation.diagnostic.step}`,
            `<p>${escape(observation.diagnostic.description)}</p>`) : ''}
          ${!observation && selected ? assertionRecords(selected.check) : ''}
        </section>
        ${verifiedScope(run, checks)}
      </div>
      ${runEvidence(run)}
    </div>${criteriaTree(run, selected, select)}</div>`;
}

function runOverview(run, checks) {
  const byVerdict = ['fail', 'inconclusive', 'pending', 'pass'];
  const ordered = checks.toSorted((a, b) => byVerdict.indexOf(a.check.verdict ?? 'pending') -
    byVerdict.indexOf(b.check.verdict ?? 'pending'));
  const failure = checks.find(item => item.check.verdict === 'fail');
  const assertion = failure?.check.assertions.find(item => item.verdict === 'fail');
  const results = failure ?? ordered[0];
  const resultsHref = results ? checkHref(run, results.criterion, results.check) : runHref(run, { section: 'criteria' });
  const outcomes = [...ordered, ...run.criteria.filter(criterion => !criterion.checks.length)
    .map(criterion => ({ criterion }))];

  return `${summaryHeader(run, true)}${runTabs(run, 'Summary', resultsHref)}
    <div class="detail-layout wide-sidebar"><div class="detail-stack">
      ${failure ? resultSection('fail', `First failure · ${failure.check.id}`, `
        ${failure.check.summary ? `<p>${escape(failure.check.summary)}</p>` : ''}
        ${valuePair(assertion)}
        ${routeLink(resultsHref, `Inspect ${escape(failure.check.id)} →`, 'action')}
      `) : ''}
      <section class="box" id="criteria"><h2>Recorded outcomes</h2>
        ${table('Criterion and check verdicts', ['ID', 'Criterion', 'Check', 'Verdict'], outcomes.map(({ criterion, check }) => ({
          heading: escape(criterion.id),
          cells: [
            { text: criterion.description },
            { html: check ? routeLink(checkHref(run, criterion, check), escape(check.id)) : '—' },
            { html: badge(check ? check.verdict : criterion.verdict) },
          ],
        })))}
      </section>
    </div><div class="detail-stack">${verifiedScope(run, checks, true)}${runEvidence(run)}</div></div>`;
}

function runView({ runs }, params) {
  const run = runs.find(item => item.id === params.get('run'));
  if (!run) return `${header('Runs', 'Run unavailable', routeLink(href('runs'), 'Browse recorded runs'))}`;
  const checks = run.criteria.flatMap(criterion => criterion.checks.map(check => ({ criterion, check })));
  const current = checks.find(({ criterion, check }) =>
    criterion.id === params.get('criterion') && check.id === params.get('check'));
  const selected = checks.find(({ criterion, check }) =>
    criterion.id === params.get('selectedCriterion') && check.id === params.get('selectedCheck'));
  if (current) return checkView(run, current);

  switch (run.verdict) {
    case 'pass': return passingSummary(run, checks, selected ?? checks[0]);
    case 'inconclusive': return inconclusiveSummary(run, checks,
      selected ?? checks.find(item => item.check.verdict === 'inconclusive') ?? checks[0]);
    default: return runOverview(run, checks);
  }
}

function renderView(model, view, params) {
  switch (view) {
    case 'run': return runView(model, params);
    case 'runs': return `${header('Dashboard', 'Runs', '<p class="muted">Recorded verification runs in chronological order.</p>')}
      <section class="box"><h2>Recorded runs</h2>${runTable(model.runs, 'Recorded runs')}</section>`;
    case 'verifications': return verificationsView(model, params);
    default: return overview(model);
  }
}

/** Mount the read-only reference dashboard. Uses the document hash for navigation. */
export function mountDashboard(root, input, { reference } = {}) {
  const model = readModel(input);
  root.classList.add('desktop-app');
  let lastRoute;

  function render() {
    const params = new URLSearchParams(location.hash.slice(1));
    const section = params.get('section');
    params.delete('section');
    const route = params.toString();
    const view = params.get('view') ?? 'overview';
    if (route !== lastRoute) {
      root.innerHTML = `${dashboardHeader(view === 'run' ? 'runs' : view, reference)}<main>
        ${renderView(model, view, params)}
        ${reference ? `<footer class="example-footer"><span>Dashboard layout example</span>
          ${routeLink(reference.tokens, 'Shared UI tokens')}</footer>` : ''}
      </main>`;
      if (lastRoute !== undefined && !section) {
        root.querySelector('h1').focus({ preventScroll: true });
        window.scrollTo(0, 0);
      }
      lastRoute = route;
    }
    if (section) {
      const target = root.ownerDocument.getElementById(section);
      if (!target || !root.contains(target)) return;
      if (target instanceof HTMLDetailsElement) target.open = true;
      target.scrollIntoView();
      const focus = target.matches('details') ? target.querySelector('summary') : target;
      if (!focus.matches('summary')) focus.tabIndex = -1;
      focus.focus({ preventScroll: true });
    }
  }

  // Clicking an in-page link again should still open or refocus its disclosure.
  function onClick(event) {
    const link = event.target.closest('a');
    if (link?.getAttribute('href') === location.hash && new URLSearchParams(location.hash.slice(1)).has('section')) {
      event.preventDefault();
      render();
    }
  }

  render();
  window.addEventListener('hashchange', render);
  root.addEventListener('click', onClick);
  return () => {
    window.removeEventListener('hashchange', render);
    root.removeEventListener('click', onClick);
  };
}
