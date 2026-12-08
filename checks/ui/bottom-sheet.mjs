const defaultHandle = '[data-ui-sheet-handle], [data-sheet-grabber], .sheet-handle, .sheet-grabber';
const settleTime = 800;
const centerX = ({ left, width }) => left + width / 2;
const rectOf = (locator) => locator.evaluateAll(([node]) => {
  if (!node?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
  const { left, top, right, bottom, width, height } = node.getBoundingClientRect();
  if (!width || !height || bottom <= 0 || top >= innerHeight) return null;
  return { left, top, right, bottom, width, height };
});

const frames = (page) => page.evaluate(() => new Promise((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
}));

async function waitFor(page, read, matches, timeout = settleTime) {
  const deadline = Date.now() + timeout;
  let value = await read();
  while (!matches(value) && Date.now() < deadline) {
    await frames(page);
    value = await read();
  }
  return value;
}

function inspectHandle(handle, { sheet, rect }) {
  const box = handle.getBoundingClientRect();
  const sheetCenter = rect.left + rect.width / 2;
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  if (handle === sheet || !sheet.contains(handle) ||
      !handle.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ||
      !handle.contains(document.elementFromPoint(x, y))) return null;

  const paint = document.createElement('canvas').getContext('2d');
  function color(value) {
    paint.clearRect(0, 0, 1, 1);
    paint.fillStyle = value;
    paint.fillRect(0, 0, 1, 1);
    return Array.from(paint.getImageData(0, 0, 1, 1).data);
  }
  function surfaceColorFor(startNode) {
    let surfaceNode = startNode;
    while (surfaceNode) {
      const surface = color(getComputedStyle(surfaceNode).backgroundColor);
      if (surface[3]) return surface;
      if (surfaceNode === sheet) break;
      surfaceNode = surfaceNode.parentElement;
    }
    return [0, 0, 0, 0];
  }
  function pill(node) {
    if (!node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
    const { left, top, width, height } = node.getBoundingClientRect();
    const background = getComputedStyle(node).backgroundColor;
    const rgba = color(background);
    const surface = surfaceColorFor(node.parentElement);
    if (width < 24 || width > 72 || height < 3 || height > 8 ||
        Math.abs(left + width / 2 - sheetCenter) > 6 ||
        top < rect.top - 2 || top - rect.top > 24 ||
        !rgba[3] || (surface[3] > 0 && rgba.slice(0, 3).every((value, index) => value === surface[index]))) return null;
    return { left, top, width, height, background };
  }

  // Give a generated box a DOM rect using the browser's layout for its computed styles.
  function pseudoPill(side) {
    const computed = getComputedStyle(handle, side);
    if (computed.content === 'none' || computed.content === 'normal' ||
        computed.display === 'none' || !Number.parseFloat(computed.width) ||
        !Number.parseFloat(computed.height)) return null;
    const probe = document.createElement('span');
    for (const property of computed) probe.style.setProperty(property, computed.getPropertyValue(property));
    probe.style.setProperty('content', 'normal');
    probe.style.setProperty('pointer-events', 'none');
    const marker = 'data-onsager-pseudo-probe';
    const prior = handle.getAttribute(marker);
    const style = document.createElement('style');
    style.textContent = `[${marker}]${side} { content: none !important; }`;
    try {
      handle.setAttribute(marker, '');
      const root = handle.getRootNode();
      (root instanceof ShadowRoot ? root : document.head).append(style);
      if (side === '::before') handle.prepend(probe);
      else handle.append(probe);
      return pill(probe);
    } finally {
      probe.remove();
      style.remove();
      if (prior === null) handle.removeAttribute(marker);
      else handle.setAttribute(marker, prior);
    }
  }

  const visual = (box.height <= 10 ? pill(handle) : null) ??
    [...handle.querySelectorAll('*')].map((node) => pill(node)).find(Boolean) ??
    pseudoPill('::before') ?? pseudoPill('::after');
  return { x, y, top: box.top, pill: visual ?? null };
}

function findScrollBody(sheet) {
  return [sheet, ...sheet.querySelectorAll('*')]
    .filter((node) => /^(auto|scroll|overlay)$/u.test(getComputedStyle(node).overflowY) &&
      node.scrollHeight > node.clientHeight + 1 &&
      node.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
    .sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0] ?? sheet;
}

function backgroundState(node, reference) {
  const root = node === document.scrollingElement;
  return {
    y: node.scrollTop,
    x: node.scrollLeft,
    max: Math.max(0, node.scrollHeight - node.clientHeight),
    top: reference?.isConnected ? reference.getBoundingClientRect().top : null,
    fixedBody: root && getComputedStyle(document.body).position === 'fixed',
  };
}

const setScroll = (node, top) => node.evaluate((element, y) => {
  element.scrollTo({ top: y, behavior: 'instant' });
}, top);

async function withMouseDown(page, { x, y }, drag) {
  await page.mouse.move(x, y);
  // A mouse release on the same DOM element can also synthesize a click.
  const suppressClick = await page.evaluateHandle(() => {
    const abort = new AbortController();
    window.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    }, { capture: true, signal: abort.signal });
    return abort;
  });
  try {
    await page.mouse.down();
    return await drag();
  } finally {
    try {
      await page.mouse.up();
    } finally {
      await suppressClick.evaluate((abort) => abort.abort());
      await suppressClick.dispose();
    }
  }
}

function mouseDrag(page, point, distance, during) {
  return withMouseDown(page, point, async () => {
    const steps = [];
    for (let step = 1; step <= 6; step++) {
      await page.mouse.move(point.x, point.y + distance * step / 6);
      await frames(page);
      steps.push(await during());
    }
    return { ...(steps.at(-1) ?? {}), steps };
  });
}

function dispatchInputProbe(element, { point, distance, phase, step, background, pointerId, wheelDelta }) {
  if (!element) return false;
  const { x, y } = point;
  const wheel = wheelDelta !== undefined;
  const clientY = wheel ? y : y + distance * step / 6;
  const init = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY };
  if (pointerId != null) {
    const type = { start: 'pointerdown', move: 'pointermove', end: 'pointerup' }[phase];
    element.dispatchEvent(new PointerEvent(type, {
      ...init, pointerType: 'touch', pointerId, isPrimary: true, buttons: phase === 'end' ? 0 : 1,
    }));
    return false;
  }

  let event;
  if (wheel) {
    event = new WheelEvent('wheel', { ...init, deltaY: wheelDelta });
  } else {
    // WebKit exposes Touch but constructs it through the document's factory.
    const touch = document.createTouch
      ? document.createTouch(window, element, 1, x + scrollX, clientY + scrollY, x, clientY)
      : new Touch({ identifier: 1, target: element, clientX: x, clientY, pageX: x + scrollX, pageY: clientY + scrollY });
    const changed = document.createTouchList ? document.createTouchList(touch) : [touch];
    const empty = document.createTouchList ? document.createTouchList() : [];
    const active = phase === 'end' ? empty : changed;
    event = new TouchEvent('touch' + phase, { ...init, touches: active, targetTouches: active, changedTouches: changed });
  }

  const uncanceled = element.dispatchEvent(event);
  if (phase === 'start') return !uncanceled;
  if (!uncanceled || !background || phase === 'end') return false;

  // Script-dispatched events have no browser scroll default. Inspect the
  // eligible scroll chain and, for the mobile WebKit wheel probe, exercise it.
  const delta = wheel ? wheelDelta : -distance;
  const root = document.scrollingElement;
  const canMove = (node) => delta > 0
    ? node.scrollHeight - node.clientHeight - node.scrollTop > 1 : node.scrollTop > 1;
  function reachesBackground() {
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (!wheel && !style.touchAction.split(' ').some((action) =>
        ['auto', 'manipulation', 'pan-y', delta > 0 ? 'pan-down' : 'pan-up'].includes(action))) return false;
      if (node === root) break;
      if (!/^(auto|scroll|overlay)$/u.test(style.overflowY)) continue;
      if (node === background) return canMove(node);
      if (canMove(node) || style.overscrollBehaviorY !== 'auto') return false;
    }
    if (background !== root || getComputedStyle(document.body).position === 'fixed') return false;
    let overflow = getComputedStyle(root).overflowY;
    if (overflow === 'visible') overflow = getComputedStyle(document.body).overflowY;
    return !['hidden', 'clip'].includes(overflow) && canMove(root);
  }

  if (!reachesBackground()) return false;
  if (wheel) background.scrollBy({ top: delta, behavior: 'instant' });
  return true;
}

const hitTarget = (page, point) => page.evaluateHandle(({ x, y }) => document.elementFromPoint(x, y), point);

async function touchDrag(page, point, distance, during, background = null, pointerId = null) {
  const target = await hitTarget(page, point);
  const dispatch = (phase, step) => target.evaluate(dispatchInputProbe, { point, distance, phase, step, background, pointerId });
  let nativePan = false;
  const steps = [];
  try {
    const start = await dispatch('start', 0);
    for (let step = 1; step <= 6; step++) {
      const pan = await dispatch('move', step);
      nativePan ||= pan;
      await frames(page);
      steps.push(await during());
    }
    return { sample: { ...(steps.at(-1) ?? {}), steps }, nativePan: !start && nativePan };
  } finally {
    try {
      await dispatch('end', 6);
    } finally {
      await target.dispose();
    }
  }
}

export async function checkModalBottomSheet(page, {
  name = 'modal bottom sheet',
  sheet,
  handle,
  scrollBody,
  open,
  close,
  backgroundScrollTarget,
  ensureScrollableBackground = true,
  snapBackDistancePx = 28,
  dismissDistancePx,
  checkInternalScroll = true,
}) {
  const locator = (value, scope = page) => typeof value === 'string' ? scope.locator(value) : value;
  const panel = locator(sheet);
  const findings = [];
  const metrics = { backgroundSpacerInjected: false, simulatedWheel: false };
  const result = () => ({ pass: findings.length === 0, findings, metrics });
  const fail = (code, details = {}) => findings.push({ code, name, ...details });
  const background = backgroundScrollTarget
    ? await locator(backgroundScrollTarget).elementHandle()
    : await page.evaluateHandle(() => document.scrollingElement);
  let reference;
  let original;
  let spacer;
  let opened = false;

  try {
    reference = await background.evaluateHandle((node) => {
      const parent = node === document.scrollingElement ? document.body : node;
      return [...parent.children].find((child) => {
        const { width, height } = child.getBoundingClientRect();
        return width > 0 && height > 0 && !['fixed', 'sticky', 'absolute'].includes(getComputedStyle(child).position);
      }) ?? null;
    });
    const readBackground = () => background.evaluate(backgroundState, reference);
    original = await readBackground();
    const readPanel = () => rectOf(panel);
    if (ensureScrollableBackground && original.max < 160) {
      spacer = await background.evaluateHandle((node) => {
        const spacer = document.createElement('div');
        spacer.setAttribute('aria-hidden', 'true');
        const height = node.clientHeight + 320;
        spacer.style.cssText = `display:block; height:${height}px; min-height:${height}px; flex:none; pointer-events:none`;
        (node === document.scrollingElement ? document.body : node).append(spacer);
        return spacer;
      });
      metrics.backgroundSpacerInjected = true;
    }
    const { max } = await readBackground();
    await setScroll(background, Math.min(140, Math.floor(max / 2)));
    const before = await readBackground();
    metrics.backgroundStartY = before.y;
    if (before.y < 40) fail('background-scroll-unavailable', { max, y: before.y });

    opened = true;
    await open();
    let rect = await waitFor(page, readPanel, Boolean);
    if (!rect) {
      fail('sheet-not-visible');
      return result();
    }
    // Wait for the opening transition to stop moving before taking a rest position.
    let priorTop = rect.top;
    let stableFrames = 0;
    rect = await waitFor(page, readPanel, (value) => {
      if (!value) return true;
      stableFrames = Math.abs(value.top - priorTop) <= 0.25 ? stableFrames + 1 : 0;
      priorTop = value.top;
      return stableFrames >= 3;
    });
    if (!rect) {
      fail('sheet-not-visible');
      return result();
    }
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    metrics.sheet = rect;
    metrics.viewport = viewport;
    if (Math.abs(rect.bottom - viewport.height) > 4 || rect.width < viewport.width * 0.9) {
      fail('sheet-geometry', { rect, viewport });
    }

    const locked = await readBackground();
    metrics.backgroundLockedY = locked.y;
    metrics.fixedBodyLock = locked.fixedBody;
    if ((!locked.fixedBody && Math.abs(locked.y - before.y) > 1) || (before.top !== null && locked.top !== null && Math.abs(locked.top - before.top) > 2)) {
      fail('background-shift-on-open', { before, locked });
    }
    const compareLock = (code, gesture, sample, nativePan = false) => {
      if (nativePan || Math.abs(sample.y - locked.y) > 1 ||
          (sample.top !== null && locked.top !== null && Math.abs(sample.top - locked.top) > 1)) {
        fail(code, { gesture, lockedY: locked.y, observedY: sample.y, nativePan });
      }
    };
    async function wheel(point, delta) {
      await page.mouse.move(point.x, point.y);
      if (!metrics.simulatedWheel) {
        try {
          await page.mouse.wheel(0, delta);
        } catch (error) {
          if (!error.message.includes('Mouse wheel is not supported in mobile WebKit')) throw error;
          metrics.simulatedWheel = true;
        }
      }
      if (metrics.simulatedWheel) {
        const target = await hitTarget(page, point);
        try {
          await target.evaluate(dispatchInputProbe, { point, wheelDelta: delta, background });
        } finally {
          await target.dispose();
        }
      }
      await frames(page);
    }
    const waitForRest = () => waitFor(page, readPanel, (value) => !value || Math.abs(value.top - rect.top) <= 3);
    async function finishLockProbe(code, gesture, sample, nativePan) {
      const after = await readBackground();
      compareLock(code, gesture, Math.abs(after.y - locked.y) > Math.abs(sample.y - locked.y) ? after : sample, nativePan);
      if (Math.abs(after.y - locked.y) > 1) await setScroll(background, locked.y);
    }
    async function checkDrag(point, distance, code, gesture) {
      const mouse = await mouseDrag(page, point, distance, readBackground);
      await frames(page);
      await finishLockProbe(code, gesture + ' pointer', mouse);
      if (!await waitForRest()) return;
      const touch = await touchDrag(page, point, distance, readBackground, background);
      await frames(page);
      await finishLockProbe(code, gesture + ' touch', touch.sample, touch.nativePan);
      await waitForRest();
    }
    async function wheelAgainstLock(point, delta, code, gesture) {
      await wheel(point, delta);
      await finishLockProbe(code, gesture, await readBackground());
    }

    const backdrop = { x: viewport.width / 2, y: rect.top / 2 };
    if (rect.top >= 2) {
      await wheelAgainstLock(backdrop, 96, 'background-scroll-backdrop-wheel', 'down');
      await wheelAgainstLock(backdrop, -96, 'background-scroll-backdrop-wheel', 'up');
    }
    if (rect.top >= 20) {
      const distance = Math.min(64, Math.floor(rect.top / 2) - 1);
      await checkDrag(backdrop, -distance, 'background-scroll-backdrop-drag', 'up');
      await checkDrag(backdrop, distance, 'background-scroll-backdrop-drag', 'down');
    }
    if (!await readPanel()) {
      fail('sheet-closed-during-scroll-lock-probe');
      return result();
    }

    let panelNode;
    let body;
    try {
      panelNode = await panel.elementHandle();
      body = scrollBody ? await locator(scrollBody, panel).elementHandle() : await panel.evaluateHandle(findScrollBody);
      const bodyInfo = await body.evaluate((node, panelNode) => {
        if (!panelNode.contains(node)) throw new Error('scrollBody must belong to the modal bottom sheet');
        return { max: node.scrollHeight - node.clientHeight };
      }, panelNode);
      metrics.internalScrollMax = bodyInfo.max;
      async function bodyPoint() {
        return body.evaluate((node) => {
          const { left, right, top, bottom } = node.getBoundingClientRect();
          const low = Math.max(1, top + 2);
          const high = Math.min(innerHeight - 2, bottom - 2);
          return { x: (left + right) / 2, y: low + (high - low) / 3 };
        });
      }
      const dragLimit = Math.min(24, Math.floor(rect.height * 0.15));
      for (const [edge, top, delta] of [['top', 0, -96], ['bottom', bodyInfo.max, 96]]) {
        await setScroll(body, top);
        const point = await bodyPoint();
        await wheelAgainstLock(point, delta, 'background-scroll-sheet-overscroll', edge + ' wheel');
        await checkDrag(point, -Math.sign(delta) * dragLimit, 'background-scroll-sheet-overscroll', edge);
        if (!await readPanel()) {
          fail('sheet-closed-during-scroll-lock-probe', { edge });
          return result();
        }
      }

      const handles = locator(handle ?? defaultHandle, panel);
      let grab;
      for (const candidate of await handles.all()) {
        grab = await candidate.evaluate(inspectHandle, { sheet: panelNode, rect });
        if (grab) break;
      }
      if (!grab) fail('missing-grab-handle');
      else {
        metrics.handle = grab;
        if (Math.abs(grab.x - centerX(rect)) > 6 || grab.top < rect.top - 2 || grab.top > rect.top + 28) {
          fail('grab-handle-position', { x: grab.x, top: grab.top });
        }
        if (!grab.pill) fail('grab-handle-pill');
      }

      if (checkInternalScroll && bodyInfo.max > 24) {
        const start = Math.min(120, bodyInfo.max);
        const point = await bodyPoint();
        const distance = Math.min(80, viewport.height - point.y - 1);
        for (const mode of ['mouse', 'touch', 'touch-pointer']) {
          await setScroll(body, start);
          let mid;
          if (mode === 'mouse') mid = await mouseDrag(page, point, distance, readPanel);
          else if (mode === 'touch') mid = (await touchDrag(page, point, distance, readPanel)).sample;
          else {
            const captured = await page.evaluateHandle(() => {
              const state = { id: null, abort: new AbortController() };
              window.addEventListener('pointerdown', (event) => { state.id = event.pointerId; }, {
                capture: true, once: true, signal: state.abort.signal,
              });
              return state;
            });
            try {
              mid = await withMouseDown(page, point, async () => {
                const id = await captured.evaluate((state) => state.id);
                return (await touchDrag(page, point, distance, readPanel, null, id)).sample;
              });
            } finally {
              await captured.evaluate((state) => state.abort.abort());
              await captured.dispose();
            }
          }
          await frames(page);
          if (!await readPanel()) {
            fail('internal-scroll-dismissed-sheet', { mode, start });
            return result();
          }
          if ((mid?.top ?? rect.top) - rect.top > 3) {
            fail('internal-scroll-translated-sheet', { mode, start, top: mid.top });
            await waitForRest();
            return result();
          }
          const after = await body.evaluate((node) => node.scrollTop);
          metrics.internalScrollAfterDrag = after;
          if (after > start + 1) fail('internal-scroll-wrong-direction', { mode, start, after });
        }
      }
      await setScroll(body, 0);
      if (!grab) return result();

      const short = Math.min(snapBackDistancePx, Math.floor(rect.height * 0.2 - 1), viewport.height - grab.y - 1);
      let activeMode;
      async function drag(mode, distance) {
        if (mode === 'mouse') return mouseDrag(page, grab, distance, readPanel);
        if (mode === 'touch') return (await touchDrag(page, grab, distance, readPanel)).sample;
        // Keep a trusted pointer active so a touch-only Pointer Events handler
        // can request pointer capture even when the engine cannot send a swipe.
        const captured = await page.evaluateHandle(() => {
          const state = { id: null, abort: new AbortController() };
          window.addEventListener('pointerdown', (event) => { state.id = event.pointerId; }, {
            capture: true, once: true, signal: state.abort.signal,
          });
          return state;
        });
        try {
          return await withMouseDown(page, grab, async () => {
            const id = await captured.evaluate((state) => state.id);
            return (await touchDrag(page, grab, distance, readPanel, null, id)).sample;
          });
        } finally {
          await captured.evaluate((state) => state.abort.abort());
          await captured.dispose();
        }
      }
      for (const mode of ['touch', 'mouse', 'touch-pointer']) {
        const mid = await drag(mode, short);
        const after = await waitForRest();
        if (!after) {
          fail('short-drag-dismissed-sheet', { mode, distance: short });
          return result();
        }
        const translation = (mid?.top ?? rect.top) - rect.top;
        metrics.snapBack = { mode, distance: short, translation, afterTop: after.top };
        if (Math.abs(after.top - rect.top) > 3) {
          fail('drag-did-not-snap-back', metrics.snapBack);
          return result();
        }
        if (short > 0 && translation >= Math.min(12, Math.floor(short * 0.4))) {
          activeMode = mode;
          break;
        }
      }
      if (!activeMode) {
        fail('no-live-drag-translation', metrics.snapBack);
        return result();
      }

      const distance = Math.min((dismissDistancePx ?? Math.max(140, Math.round(rect.height * 0.48))) + 4,
        viewport.height - grab.y - 1);
      const mid = await drag(activeMode, distance);
      let translation = (mid?.top ?? rect.top) - rect.top;
      for (const step of mid?.steps ?? []) {
        if (step?.top !== null && step?.top !== undefined) translation = Math.max(translation, step.top - rect.top);
      }
      metrics.dismiss = { mode: activeMode, distance, translation };
      if (translation < 40) fail('no-live-dismiss-translation', metrics.dismiss);
      if (await waitFor(page, readPanel, (value) => !value)) {
        fail('drag-did-not-dismiss', metrics.dismiss);
        return result();
      }

      const restored = await waitFor(page, readBackground, ({ y }) => Math.abs(y - before.y) <= 2);
      metrics.backgroundRestoredY = restored.y;
      if (Math.abs(restored.y - before.y) > 2) fail('background-scroll-not-restored', { expected: before.y, actual: restored.y });
      const wheelPoint = backgroundScrollTarget ? await background.evaluate((node) => {
        const { left, right, top, bottom } = node.getBoundingClientRect();
        return { x: (Math.max(0, left) + Math.min(innerWidth, right)) / 2,
          y: (Math.max(0, top) + Math.min(innerHeight, bottom)) / 2 };
      }) : { x: viewport.width / 2, y: viewport.height / 2 };
      await wheel(wheelPoint, restored.y + 30 <= restored.max ? 96 : -96);
      const unlocked = await waitFor(page, readBackground, ({ y }) => Math.abs(y - restored.y) >= 20, 500);
      metrics.backgroundAfterWheelY = unlocked.y;
      if (Math.abs(unlocked.y - restored.y) < 20) fail('background-scroll-still-locked', { restoredY: restored.y, afterWheelY: unlocked.y });
      return result();
    } finally {
      await body?.dispose();
      await panelNode?.dispose();
    }
  } finally {
    try {
      if (opened && await rectOf(panel)) {
        if (close) await close();
        else await page.keyboard.press('Escape');
        await waitFor(page, () => rectOf(panel), (value) => !value);
      }
    } finally {
      try {
        if (spacer) {
          await spacer.evaluate((node) => node.remove());
          await spacer.dispose();
        }
        if (original) {
          await background.evaluate((node, { x, y }) => {
            node.scrollTo({ left: x, top: y, behavior: 'instant' });
          }, original);
        }
      } finally {
        await reference?.dispose();
        await background.dispose();
      }
    }
  }
}

export async function assertModalBottomSheet(page, options) {
  const { findings, metrics } = await checkModalBottomSheet(page, options);
  if (findings.length) {
    throw new Error(`UI-28 ${options.name ?? 'modal bottom sheet'}: ${findings.map(({ code }) => code).join(', ')}\n${JSON.stringify(findings)}`);
  }
  return { metrics };
}
