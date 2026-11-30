import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.SYNAPSE_URL || 'http://localhost:5173/';
const STORAGE_V2 = 'synapse_veridia_save_v2';

async function setRangeValue(locator, targetVal) {
  await locator.evaluate((el, val) => {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value'
    ).set;
    setter.call(el, String(val));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, targetVal);
}

async function tabUntil(page, predicateSource, arg = null, maxTabs = 80, reverse = false) {
  for (let i = 0; i < maxTabs; i++) {
    const matched = await page.evaluate(
      ({ fnStr, argVal }) => {
        const active = document.activeElement;
        const openDialog = Array.from(document.querySelectorAll('[role="dialog"]')).some(
          (d) => !d.closest('[hidden]')
        );
        if (openDialog && active && active.closest('[data-world-layer]')) {
          throw new Error(
            `Focus leaked into obscured [data-world-layer] while dialog open: ${active.tagName}#${active.id}`
          );
        }
        const check = new Function('el', 'arg', `return (${fnStr})(el, arg);`);
        return Boolean(active && check(active, argVal));
      },
      { fnStr: predicateSource, argVal: arg }
    );
    if (matched) return true;
    await page.keyboard.press(reverse ? 'Shift+Tab' : 'Tab');
  }
  const activeDesc = await page.evaluate(() => {
    const a = document.activeElement;
    return a ? `${a.tagName}#${a.id} "${a.textContent?.trim()?.slice(0, 60)}"` : 'null';
  });
  throw new Error(`tabUntil failed after ${maxTabs} steps (last active: ${activeDesc})`);
}

async function seedB06SaveAndReload(page) {
  await page.evaluate((key) => {
    localStorage.clear();
    const seeded = {
      completedModules: ['B06'],
      coreCompletedModules: [],
      completedSyntheses: [],
      discoveredLandmarks: [],
      activeDistrict: 'kitchen',
      timeOfDay: 'day',
      educatorUnlockAll: false,
      muted: false,
      xp: 120,
      hasStarted: true,
      rewardLedger: { 'module:B06': 120 },
      resetEpoch: 0,
      commitSeq: 1,
      lineageId: 'lin_test_round2',
      crisisEvidenceDrafts: {},
      acceptedCrisisEvidence: {},
    };
    window.localStorage.setItem(key, JSON.stringify(seeded));
  }, STORAGE_V2);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#hud-open-codex').waitFor({ timeout: 10000 });
}

async function launchSynC3Phase2ViaConservatory(page) {
  await page.getByRole('button', { name: /Fast travel to Veridia Conservatory/i }).click();
  await page.getByRole('button', { name: /Conservatory Desalination & Heat-Recovery Trade-Off/i }).click();
  const dlg = page.getByRole('dialog', { name: /Conservatory Desalination & Heat-Recovery Trade-Off/i });
  await dlg.waitFor({ timeout: 5000 });
  const engageBtn = dlg.getByRole('button', { name: /Engage Coupled 3-Science Synthesis Simulator/i });
  if (await engageBtn.isVisible().catch(() => false)) {
    for (const code of ['B06', 'C10', 'P05']) {
      await dlg.getByRole('button', { name: new RegExp(`^${code}\\b`) }).click();
    }
    await engageBtn.click();
  }
  await page.locator('#sync3-capture-a').waitFor({ timeout: 5000 });
  return dlg;
}

async function fillRowCitations(page, slot, opts) {
  await page.locator(`#sync3-cite-${slot}-plant-trial`).selectOption(opts.plantTrial ?? slot);
  await page.locator(`#sync3-cite-${slot}-plant-metric`).selectOption(opts.plantMetric ?? 'photosynthesisRate');
  await page.locator(`#sync3-cite-${slot}-plant-value`).fill(opts.plantVal);
  await page.locator(`#sync3-cite-${slot}-plant-unit`).selectOption(opts.plantUnit ?? '/min');

  await page.locator(`#sync3-cite-${slot}-power-trial`).selectOption(opts.powerTrial ?? slot);
  await page.locator(`#sync3-cite-${slot}-power-metric`).selectOption(opts.powerMetric ?? 'extDesalKw');
  await page.locator(`#sync3-cite-${slot}-power-value`).fill(opts.powerVal);
  await page.locator(`#sync3-cite-${slot}-power-unit`).selectOption(opts.powerUnit ?? 'kW');
}

async function runTests() {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-webgl'],
  });

  const pageErrors = [];
  const attachErrorTracking = (page, tag) => {
    page.on('pageerror', (err) => pageErrors.push(`[${tag}] pageerror: ${err.message}`));
  };

  try {
    const results = {};

    // =========================================================================
    // 1. Live salinity scaling (4, 12, 24 g/L), Nexus 13 crises, Educator Mode 0 XP,
    // Fix 1 wrong-row / missing / wrong-metric / wrong-unit / reused citations,
    // Fix 3 thermal balance, and v1.0 legacy draft recovery
    // =========================================================================
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageA = await ctx.newPage();
    attachErrorTracking(pageA, 'round2-A');
    await pageA.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await seedB06SaveAndReload(pageA);

    await pageA.locator('#hud-open-nexus').click();
    await pageA.getByText(/13 Synapse Synthesis Town Crises/i).waitFor({ timeout: 5000 });
    await pageA.getByRole('button', { name: /Conservatory Desalination & Heat-Recovery Trade-Off/i }).waitFor({ timeout: 3000 });
    await pageA.keyboard.press('Escape');

    // Educator Mode preview awards 0 assessed XP and keeps learner draft/progress intact
    await pageA.getByRole('button', { name: /Enable Educator Mode/i }).click();
    let dlgA = await launchSynC3Phase2ViaConservatory(pageA);
    await pageA.locator('#sync3-capture-a').click(); // 20% (10.0 kW)
    await setRangeValue(pageA.locator('#crisis-control-SYN-C3-canopyHeatSharePct'), 60);
    await pageA.locator('#sync3-capture-b').click(); // 60% (30.0 kW)
    await pageA.locator('#sync3-recommendation').selectOption('balanced_60_70');
    await fillRowCitations(pageA, 'A', { plantVal: '12.2', powerVal: '10.0' });
    await fillRowCitations(pageA, 'B', { plantVal: '48.8', powerVal: '30.0' });
    await pageA
      .locator('#sync3-reasoning')
      .fill('Educator check: Trial A (12.2 /min, 10.0 kW) vs Trial B (48.8 /min, 30.0 kW) keeps salinity steady.');
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA
      .getByText(/Educator Mode preview validated \(\+0 assessed XP awarded; previously earned progress preserved\)/i)
      .waitFor({ timeout: 5000 });
    await pageA.keyboard.press('Escape');
    await pageA.getByRole('button', { name: /Educator Mode: All Crises Open/i }).click();
    await pageA.getByRole('button', { name: /Enable Educator Mode/i }).waitFor({ timeout: 5000 });
    await pageA.reload({ waitUntil: 'domcontentloaded' });
    await pageA.getByText('120 XP', { exact: true }).waitFor({ timeout: 10000 });
    await pageA.getByText(/0\/13 Crises/).waitFor({ timeout: 5000 });

    // Learner mode: verify live salinity across 4, 12, 24 g/L + reconciled heat balance (SYN-C3-v2.0)
    dlgA = await launchSynC3Phase2ViaConservatory(pageA);
    await dlgA
      .getByText(/58\.0 kW gross.*8\.0 kW preheats feed to 55\.8 °C and 38\.90 kW rejects to the cooling loop, leaving 50\.0 kW net external demand/i)
      .waitFor({ timeout: 3000 });
    await setRangeValue(pageA.locator('#crisis-control-SYN-C3-feedSalinityGL'), 24);
    await dlgA.getByText(/0\.24 g\/L \(72 L\/h\)/).waitFor({ timeout: 3000 });
    await dlgA.getByText(/Live distillate salinity: 0\.24 g\/L from 24 g\/L brackish feed/i).waitFor({ timeout: 3000 });
    await setRangeValue(pageA.locator('#crisis-control-SYN-C3-feedSalinityGL'), 4);
    await dlgA.getByText(/0\.04 g\/L \(72 L\/h\)/).waitFor({ timeout: 3000 });
    await dlgA.getByText(/Live distillate salinity: 0\.04 g\/L from 4 g\/L brackish feed/i).waitFor({ timeout: 3000 });
    await setRangeValue(pageA.locator('#crisis-control-SYN-C3-feedSalinityGL'), 12);
    await dlgA.getByText(/0\.12 g\/L \(72 L\/h\)/).waitFor({ timeout: 3000 });

    // Capture Trial A (20%) & identical Trial B (20%) -> rejected
    await pageA.locator('#sync3-capture-a').click();
    await pageA.locator('#sync3-capture-b').click();
    await dlgA.getByText(/Identical trials cannot demonstrate a trade-off/i).waitFor({ timeout: 3000 });

    // Capture confounded Trial B (60%, d=25 cm) -> rejected
    await setRangeValue(pageA.locator('#crisis-control-SYN-C3-canopyHeatSharePct'), 60);
    await setRangeValue(pageA.locator('#crisis-control-SYN-C3-lampDistCm'), 25);
    await pageA.locator('#sync3-capture-b').click();
    await dlgA.getByText(/LED lamp distance changed \(15 cm in Trial A vs 25 cm in Trial B\)/i).waitFor({ timeout: 3000 });

    // Restore d=15 cm and capture valid Trial B (60%)
    await setRangeValue(pageA.locator('#crisis-control-SYN-C3-lampDistCm'), 15);
    await pageA.locator('#sync3-capture-b').click();
    await dlgA.getByText(/Controlled comparison valid ✓/i).waitFor({ timeout: 3000 });

    // Move live slider to 90% -> table stays unchanged
    await setRangeValue(pageA.locator('#crisis-control-SYN-C3-canopyHeatSharePct'), 90);
    const tableText = await dlgA.getByRole('region', { name: /Captured controlled comparison trials table/i }).innerText();
    assert.ok(tableText.includes('20%') && tableText.includes('12.2 /min'));
    assert.ok(tableText.includes('60%') && tableText.includes('48.8 /min'));
    assert.ok(!tableText.includes('90%'));
    await setRangeValue(pageA.locator('#crisis-control-SYN-C3-canopyHeatSharePct'), 60);

    // Fix 1 reproduction: swapped structured citations + swapped prose -> rejected
    await pageA.locator('#sync3-recommendation').selectOption('balanced_60_70');
    await fillRowCitations(pageA, 'A', { plantVal: '48.8', powerVal: '30.0' });
    await fillRowCitations(pageA, 'B', { plantVal: '12.2', powerVal: '10.0' });
    await pageA
      .locator('#sync3-reasoning')
      .fill(
        'Trial A gives 48.8 /min at 30.0 kW. Trial B gives 12.2 /min at 10.0 kW. I used these readings to compare crop output and heating power.'
      );
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('[role="alert"]').waitFor({ timeout: 3000 });
    await dlgA.locator('#sync3-cite-row-A').getByText('Row A Needs Attention', { exact: true }).waitFor({ timeout: 3000 });
    await dlgA.locator('#sync3-cite-row-B').getByText('Row B Needs Attention', { exact: true }).waitFor({ timeout: 3000 });
    await pageA.getByText('120 XP', { exact: true }).waitFor({ timeout: 3000 });

    // Fix 1 wrong metric/unit/trial in structured citations
    const goodReasoning20_60 =
      'Trial A gave 12.2 /min at 10.0 kW. Trial B reached 48.8 /min, up from the baseline of 12.2 /min, and required 30.0 kW external power while distillate held at 0.12 g/L.';
    await fillRowCitations(pageA, 'A', { plantVal: '', powerVal: '10.0' });
    await fillRowCitations(pageA, 'B', { plantVal: '48.8', powerVal: '30.0' });
    await pageA.locator('#sync3-reasoning').fill(goodReasoning20_60);
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('#sync3-cite-row-A').getByText('Row A Needs Attention', { exact: true }).waitFor({ timeout: 3000 });

    await fillRowCitations(pageA, 'A', { plantMetric: 'canopyTempC', plantUnit: 'kW', plantVal: '12.2', powerVal: '10.0' });
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('#sync3-cite-row-A').getByText(/requires unit '°C'/i).waitFor({ timeout: 3000 });

    await fillRowCitations(pageA, 'A', {
      plantTrial: 'B',
      plantVal: '48.8',
      powerTrial: 'B',
      powerVal: '30.0',
    });
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('#sync3-cite-row-A').getByText(/bound to Trial B instead of Trial A/i).first().waitFor({ timeout: 3000 });

    // Single-sentence swapped prose WITH valid structured fields MUST fail (0 XP & incomplete even after reload!)
    await fillRowCitations(pageA, 'A', { plantVal: '12.2', powerVal: '10.0' });
    await fillRowCitations(pageA, 'B', { plantVal: '48.8', powerVal: '30.0' });
    await pageA
      .locator('#sync3-reasoning')
      .fill(
        'Trial A gives 48.8 /min at 30.0 kW, whereas Trial B gives 12.2 /min at 10.0 kW. I used these readings to compare crop output and heating power.'
      );
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('#sync3-cite-row-A').getByText(/attributes 48\.8 \/min to Trial A/i).waitFor({ timeout: 3000 });
    await dlgA.locator('#sync3-cite-row-B').getByText(/attributes 12\.2 \/min to Trial B/i).waitFor({ timeout: 3000 });
    await pageA.reload({ waitUntil: 'domcontentloaded' });
    await pageA.getByText('120 XP', { exact: true }).waitFor({ timeout: 10000 });
    await pageA.getByText(/0\/13 Crises/).waitFor({ timeout: 5000 });
    dlgA = await launchSynC3Phase2ViaConservatory(pageA);

    // Wrong prose metric/unit rejected too
    await pageA
      .locator('#sync3-reasoning')
      .fill('Trial A gave 12.2 °C at 10.0 kW, whereas Trial B gave 48.8 /min at 30.0 kW.');
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('#sync3-cite-row-A').getByText(/attributes 12\.2 °C to Trial A/i).waitFor({ timeout: 3000 });

    // Enter valid multi-sentence baseline comparison + 20%/60% citations, reload pageA to confirm full draft recovery
    await pageA.locator('#sync3-reasoning').fill(goodReasoning20_60);
    await pageA.waitForFunction(
      ([k, txt]) => {
        const raw = localStorage.getItem(k);
        if (!raw) return false;
        const d = JSON.parse(raw).crisisEvidenceDrafts?.['SYN-C3'];
        return d?.reasoningText === txt && d?.citations?.A?.plant?.valueText === '12.2';
      },
      [STORAGE_V2, goodReasoning20_60],
      { timeout: 5000 }
    );
    await pageA.reload({ waitUntil: 'domcontentloaded' });
    await pageA.getByText('120 XP', { exact: true }).waitFor({ timeout: 10000 });
    dlgA = await launchSynC3Phase2ViaConservatory(pageA);
    assert.equal(await pageA.locator('#sync3-cite-A-plant-value').inputValue(), '12.2');
    assert.equal(await pageA.locator('#sync3-cite-B-plant-value').inputValue(), '48.8');
    assert.equal(await pageA.locator('#sync3-reasoning').inputValue(), goodReasoning20_60);
    await dlgA.getByText(/Row A Verified|Citations Bound ✓/i).first().waitFor({ timeout: 3000 });

    // Replaced Trial A (40%) invalidates old Row A citation; then restore Trial A (20%) & re-bind
    await setRangeValue(pageA.locator('#crisis-control-SYN-C3-canopyHeatSharePct'), 40);
    await pageA.locator('#sync3-capture-a').click();
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('#sync3-cite-row-A').getByText(/invalidating your previous citation/i).first().waitFor({ timeout: 3000 });
    await setRangeValue(pageA.locator('#crisis-control-SYN-C3-canopyHeatSharePct'), 20);
    await pageA.locator('#sync3-capture-a').click();
    await fillRowCitations(pageA, 'A', { plantVal: '12.2', powerVal: '10.0' });
    await pageA.waitForFunction(
      ([k]) => {
        const raw = localStorage.getItem(k);
        if (!raw) return false;
        const d = JSON.parse(raw).crisisEvidenceDrafts?.['SYN-C3'];
        return d?.trialA?.settings?.canopyHeatSharePct === 20 && d?.citations?.A?.power?.valueText === '10.0';
      },
      [STORAGE_V2],
      { timeout: 5000 }
    );

    // =========================================================================
    // 2. Fix 2 E2E: Tab A holds unsubmitted A20/B60 draft;
    // Tab B replaces Trial B with 80% (58.0 /min, 40.0 kW) & confirms saved in localStorage;
    // Tab A submits old draft -> clear stale warning, 0 new XP (120 XP), no completion, B80 preserved on reload!
    // Then submit latest B80 evidence once -> 420 XP, reload BOTH tabs -> both show 420 XP, completion & B80!
    // Replay adds +0 XP!
    // =========================================================================
    const pageB = await ctx.newPage();
    attachErrorTracking(pageB, 'round2-B');
    await pageB.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await pageB.getByText('120 XP', { exact: true }).waitFor({ timeout: 10000 });
    const dlgB = await launchSynC3Phase2ViaConservatory(pageB);

    await setRangeValue(pageB.locator('#crisis-control-SYN-C3-canopyHeatSharePct'), 80);
    await pageB.locator('#sync3-capture-b').click(); // Trial B now 80% (58.0 /min, 40.0 kW)
    await dlgB.locator('tr', { hasText: 'Trial B' }).getByText('80%').waitFor({ timeout: 3000 });
    await pageB.waitForFunction(
      (k) => {
        const raw = localStorage.getItem(k);
        return raw ? JSON.parse(raw).crisisEvidenceDrafts?.['SYN-C3']?.trialB?.settings?.canopyHeatSharePct === 80 : false;
      },
      STORAGE_V2,
      { timeout: 5000 }
    );

    // Submit Tab A's old A20/B60 draft BEFORE either tab completes -> stale warning, 0 new XP, incomplete, B80 intact!
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('[role="alert"]').getByText(/Stale evidence submission rejected \(\+0 XP\)/i).waitFor({ timeout: 5000 });
    await pageA.getByText('120 XP', { exact: true }).waitFor({ timeout: 3000 });
    await pageA.getByText(/0\/13 Crises/).waitFor({ timeout: 3000 });

    // Reload Tab B -> verify 80% Trial B survived and crisis is still incomplete (0/13 Crises, 120 XP)
    await pageB.reload({ waitUntil: 'domcontentloaded' });
    await pageB.getByText('120 XP', { exact: true }).waitFor({ timeout: 10000 });
    await pageB.getByText(/0\/13 Crises/).waitFor({ timeout: 5000 });
    const dlgB2 = await launchSynC3Phase2ViaConservatory(pageB);
    await dlgB2.locator('tr', { hasText: 'Trial B' }).getByText('80%').waitFor({ timeout: 3000 });
    await dlgB2.locator('tr', { hasText: 'Trial B' }).getByText('40.0 kW').waitFor({ timeout: 3000 });

    // Submit latest B80 evidence ONCE from Tab A (using baseline-reference prose) -> 420 XP
    await pageA.locator('#sync3-load-latest-draft').click();
    await dlgA.locator('tr', { hasText: 'Trial B' }).getByText('80%').waitFor({ timeout: 3000 });
    const goodReasoning80 =
      'Trial A gave 12.2 /min at 10.0 kW. Trial B reached 58.0 /min, up from the baseline of 12.2 /min, and required 40.0 kW external power while distillation kept salinity at 0.12 g/L.';
    await pageA.locator('#sync3-recommendation').selectOption('peak_yield_80');
    await fillRowCitations(pageA, 'A', { plantVal: '12.2', powerVal: '10.0' });
    await fillRowCitations(pageA, 'B', { plantVal: '58.0', powerVal: '40.0' });
    await pageA.locator('#sync3-reasoning').fill(goodReasoning80);
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.getByText(/Evidence accepted & crisis resolved! \(\+300 XP awarded, durably saved\)/i).waitFor({ timeout: 5000 });

    // Reload BOTH Tab A and Tab B -> BOTH show 420 XP, 1/13 Crises, and identical accepted B80 trial!
    await pageA.reload({ waitUntil: 'domcontentloaded' });
    await pageB.reload({ waitUntil: 'domcontentloaded' });
    await pageA.getByText('420 XP', { exact: true }).waitFor({ timeout: 10000 });
    await pageB.getByText('420 XP', { exact: true }).waitFor({ timeout: 10000 });
    await pageA.getByText(/1\/13 Crises/).waitFor({ timeout: 5000 });
    await pageB.getByText(/1\/13 Crises/).waitFor({ timeout: 5000 });
    const dlgAAfter = await launchSynC3Phase2ViaConservatory(pageA);
    const dlgBAfter = await launchSynC3Phase2ViaConservatory(pageB);
    await dlgAAfter.locator('tr', { hasText: 'Trial B' }).getByText('80%').waitFor({ timeout: 3000 });
    await dlgBAfter.locator('tr', { hasText: 'Trial B' }).getByText('80%').waitFor({ timeout: 3000 });
    await dlgAAfter.locator('tr', { hasText: 'Trial B' }).getByText('40.0 kW').waitFor({ timeout: 3000 });
    await dlgBAfter.locator('tr', { hasText: 'Trial B' }).getByText('40.0 kW').waitFor({ timeout: 3000 });

    // Replay awards +0 extra XP
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgAAfter.getByText(/Already resolved — replay submission verified \(\+0 extra XP awarded/i).waitFor({ timeout: 5000 });
    await pageA.reload({ waitUntil: 'domcontentloaded' });
    await pageA.getByText('420 XP', { exact: true }).waitFor({ timeout: 10000 });
    await ctx.close();

    // Concurrent duplicate submission race in fresh two-tab context (120 XP -> 420 XP once, +0 XP replay)
    const ctxDupSyn = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const dupA = await ctxDupSyn.newPage();
    const dupB = await ctxDupSyn.newPage();
    attachErrorTracking(dupA, 'round2-dup-A');
    attachErrorTracking(dupB, 'round2-dup-B');
    await dupA.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await seedB06SaveAndReload(dupA);
    await dupB.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await dupB.getByText('120 XP', { exact: true }).waitFor({ timeout: 10000 });

    const dDupA = await launchSynC3Phase2ViaConservatory(dupA);
    await dupA.locator('#sync3-capture-a').click(); // 20%
    await setRangeValue(dupA.locator('#crisis-control-SYN-C3-canopyHeatSharePct'), 60);
    await dupA.locator('#sync3-capture-b').click(); // 60%
    await dupA.locator('#sync3-recommendation').selectOption('balanced_60_70');
    await fillRowCitations(dupA, 'A', { plantVal: '12.2', powerVal: '10.0' });
    await fillRowCitations(dupA, 'B', { plantVal: '48.8', powerVal: '30.0' });
    const dupReasoning =
      'Trial A gave 12.2 /min at 10.0 kW, whereas Trial B reached 48.8 /min at 30.0 kW with steady 0.12 g/L distillate.';
    await dupA.locator('#sync3-reasoning').fill(dupReasoning);
    await dupA.waitForFunction(
      ([k, txt]) => JSON.parse(localStorage.getItem(k)).crisisEvidenceDrafts?.['SYN-C3']?.reasoningText === txt,
      [STORAGE_V2, dupReasoning],
      { timeout: 5000 }
    );
    const dDupB = await launchSynC3Phase2ViaConservatory(dupB);

    for (const [lbl, pg] of [['A', dupA], ['B', dupB]]) {
      await pg.evaluate((label) => {
        window[`__syn_release_${label}`] = null;
        window.__SYNAPSE_COMMIT_HOOK__ = () =>
          new Promise((resolve) => {
            window[`__syn_release_${label}`] = resolve;
            window[`__syn_entered_${label}`] = true;
          });
      }, lbl);
    }
    await Promise.all([
      dupA.locator('#sync3-submit-evidence').click(),
      dupB.locator('#sync3-submit-evidence').click(),
    ]);
    await dupA.waitForFunction(() => window.__syn_entered_A === true, null, { timeout: 5000 });
    await dupB.waitForFunction(() => window.__syn_entered_B === true, null, { timeout: 5000 });
    await dupA.evaluate(() => window.__syn_release_A());
    await dupA.waitForTimeout(100);
    await dupB.evaluate(() => window.__syn_release_B());
    await dDupA.getByText(/Evidence accepted & crisis resolved! \(\+300 XP awarded, durably saved\)/i).waitFor({ timeout: 5000 });
    await dDupB.getByText(/Already resolved — replay submission verified \(\+0 extra XP awarded/i).waitFor({ timeout: 5000 });
    await dupA.reload({ waitUntil: 'domcontentloaded' });
    await dupB.reload({ waitUntil: 'domcontentloaded' });
    await dupA.getByText('420 XP', { exact: true }).waitFor({ timeout: 10000 });
    await dupB.getByText('420 XP', { exact: true }).waitFor({ timeout: 10000 });
    await ctxDupSyn.close();

    results.fix1AndFix2AndSalinity = {
      educatorPreviewXp: 120,
      salinityTestedGL: [0.04, 0.12, 0.24],
      swappedSingleSentenceRejectedAfterReload: true,
      staleFirstSubmitAwardedXp: 0,
      finalAcceptedSharePct: 80,
      finalXpBothTabs: 420,
      concurrentDuplicateSingleAward: true,
    };

    // =========================================================================
    // 3. Real keyboard-only E2E + 390x844 mobile layout overflow check
    // =========================================================================
    const ctxKbd = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageKbd = await ctxKbd.newPage();
    attachErrorTracking(pageKbd, 'round2-kbd');
    await pageKbd.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await pageKbd.getByRole('button', { name: /Enter Veridia Harbor/i }).click();
    await pageKbd.locator('#hud-open-codex').waitFor({ timeout: 10000 });

    await pageKbd.keyboard.press('2'); // Conservatory
    await pageKbd.getByText('Dr. Linnea Vance', { exact: true }).waitFor({ timeout: 5000 });
    await tabUntil(pageKbd, '(el) => el.tagName === "BUTTON" && el.textContent && el.textContent.includes("Conservatory Desalination")', null, 45);
    await pageKbd.keyboard.press('Enter');
    const dlgKbd = pageKbd.getByRole('dialog', { name: /Conservatory Desalination & Heat-Recovery Trade-Off/i });
    await dlgKbd.waitFor({ timeout: 5000 });

    for (const code of ['B06', 'C10', 'P05']) {
      await tabUntil(pageKbd, '(el, c) => el.tagName === "BUTTON" && el.textContent && el.textContent.includes(c)', code, 15);
      await pageKbd.keyboard.press('Enter');
    }
    await tabUntil(pageKbd, '(el) => el.tagName === "BUTTON" && el.textContent && el.textContent.includes("Engage Coupled")', null, 15);
    await pageKbd.keyboard.press('Enter');

    assert.equal(
      await pageKbd.evaluate(() => document.activeElement?.id),
      'crisis-control-SYN-C3-canopyHeatSharePct'
    );
    await tabUntil(pageKbd, '(el) => el.id === "sync3-capture-a"', null, 15);
    await pageKbd.keyboard.press('Enter'); // Capture 20% Trial A

    await tabUntil(pageKbd, '(el) => el.id === "crisis-control-SYN-C3-canopyHeatSharePct"', null, 15, true);
    for (let s = 0; s < 4; s++) await pageKbd.keyboard.press('ArrowRight'); // 20 -> 60%
    assert.equal(await pageKbd.locator('#crisis-control-SYN-C3-canopyHeatSharePct').inputValue(), '60');

    await tabUntil(pageKbd, '(el) => el.id === "sync3-capture-b"', null, 15);
    await pageKbd.keyboard.press('Enter'); // Capture 60% Trial B
    await dlgKbd.getByText(/Controlled comparison valid ✓/i).waitFor({ timeout: 3000 });

    await tabUntil(pageKbd, '(el) => el.id === "sync3-recommendation"', null, 15);
    await pageKbd.keyboard.press('b'); // Balanced Allocation
    assert.equal(await pageKbd.locator('#sync3-recommendation').inputValue(), 'balanced_60_70');

    // Fill all 4 citation values by keyboard Tab + keyboard.type
    await tabUntil(pageKbd, '(el) => el.id === "sync3-cite-A-plant-value"', null, 12);
    await pageKbd.keyboard.type('12.2');
    await tabUntil(pageKbd, '(el) => el.id === "sync3-cite-A-power-value"', null, 10);
    await pageKbd.keyboard.type('10.0');
    await tabUntil(pageKbd, '(el) => el.id === "sync3-cite-B-plant-value"', null, 12);
    await pageKbd.keyboard.type('48.8');
    await tabUntil(pageKbd, '(el) => el.id === "sync3-cite-B-power-value"', null, 10);
    await pageKbd.keyboard.type('30.0');

    await tabUntil(pageKbd, '(el) => el.id === "sync3-reasoning"', null, 10);
    await pageKbd.keyboard.type(
      'Trial A (20%) hits 12.2 /min at 13.0 °C (10.0 kW external power), whereas Trial B (60%) reaches 48.8 /min at 23.0 °C and 30.0 kW external power with constant 0.12 g/L salinity.'
    );

    await tabUntil(pageKbd, '(el) => el.id === "sync3-submit-evidence"', null, 10);
    await pageKbd.keyboard.press('Enter');
    await dlgKbd.getByText(/Evidence accepted & crisis resolved! \(\+300 XP awarded, durably saved\)/i).waitFor({ timeout: 5000 });

    await pageKbd.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await pageKbd.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      return dlg ? dlg.scrollWidth - dlg.clientWidth : 999;
    });
    assert.ok(mobileOverflow <= 2, `SYN-C3 dialog overflow at 390x844: ${mobileOverflow}px`);

    await pageKbd.keyboard.press('Escape');
    const restoredFocus = await pageKbd.evaluate(() => document.activeElement?.textContent?.trim() || '');
    assert.ok(restoredFocus.includes('Conservatory Desalination'), `Focus did not restore cleanly: "${restoredFocus}"`);
    await pageKbd.getByText('300 XP', { exact: true }).waitFor({ timeout: 5000 });

    results.keyboardAndMobile = {
      keyboardXpAwarded: 300,
      mobileOverflowPx: mobileOverflow,
      focusRestored: true,
    };
    await ctxKbd.close();

    // =========================================================================
    // 4. Legacy SYN-C3-v1.0 draft recovery preserves trials & reasoning, requires citation binding before XP
    // =========================================================================
    const ctxLegacy = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageLeg = await ctxLegacy.newPage();
    attachErrorTracking(pageLeg, 'round2-v10-draft');
    await pageLeg.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await pageLeg.evaluate((k) => {
      localStorage.clear();
      localStorage.setItem(
        k,
        JSON.stringify({
          completedModules: ['B06'],
          coreCompletedModules: [],
          completedSyntheses: [],
          discoveredLandmarks: [],
          activeDistrict: 'kitchen',
          timeOfDay: 'day',
          educatorUnlockAll: false,
          muted: false,
          xp: 120,
          hasStarted: true,
          rewardLedger: { 'module:B06': 120 },
          resetEpoch: 0,
          crisisEvidenceDrafts: {
            'SYN-C3': {
              selectedIndependentVar: 'canopyHeatSharePct',
              trialA: {
                trialId: 'A',
                modelVersion: 'SYN-C3-v1.0',
                capturedAt: '2026-11-30T00:00:00.000Z',
                settings: { canopyHeatSharePct: 20, lampDistCm: 15, co2Pct: 0.14, feedSalinityGL: 12 },
                readings: {
                  canopyTempC: 13.0,
                  photosynthesisRate: 12.2,
                  recCanopyKw: 10.0,
                  recDesalUsedKw: 40.0,
                  recVentedKw: 0.0,
                  extDesalKw: 2.0,
                  productSalinityGL: 0.12,
                  brineSalinityGL: 23.88,
                  waterOutputLh: 72,
                },
              },
              trialB: {
                trialId: 'B',
                modelVersion: 'SYN-C3-v1.0',
                capturedAt: '2026-11-30T00:01:00.000Z',
                settings: { canopyHeatSharePct: 60, lampDistCm: 15, co2Pct: 0.14, feedSalinityGL: 12 },
                readings: {
                  canopyTempC: 23.0,
                  photosynthesisRate: 48.8,
                  recCanopyKw: 30.0,
                  recDesalUsedKw: 20.0,
                  recVentedKw: 0.0,
                  extDesalKw: 22.0,
                  productSalinityGL: 0.12,
                  brineSalinityGL: 23.88,
                  waterOutputLh: 72,
                },
              },
              recommendationId: 'balanced_60_70',
              reasoningText: 'Legacy v1.0 comparison: Trial A (12.2 /min, 2.0 kW) vs Trial B (48.8 /min, 22.0 kW) keeps salinity steady.',
            },
          },
          acceptedCrisisEvidence: {},
        })
      );
    }, STORAGE_V2);
    await pageLeg.reload({ waitUntil: 'domcontentloaded' });
    const dlgLeg = await launchSynC3Phase2ViaConservatory(pageLeg);
    await dlgLeg.getByText('SYN-C3-v1.0').first().waitFor({ timeout: 3000 });
    assert.ok((await pageLeg.locator('#sync3-reasoning').inputValue()).includes('Legacy v1.0 comparison'));
    await pageLeg.locator('#sync3-submit-evidence').click();
    await dlgLeg.locator('#sync3-cite-row-A').getByText('Row A Needs Attention', { exact: true }).waitFor({ timeout: 3000 });
    await pageLeg.getByText('120 XP', { exact: true }).waitFor({ timeout: 3000 });
    await fillRowCitations(pageLeg, 'A', { plantVal: '12.2', powerVal: '2.0' });
    await fillRowCitations(pageLeg, 'B', { plantVal: '48.8', powerVal: '22.0' });
    await pageLeg.locator('#sync3-submit-evidence').click();
    await dlgLeg.getByText(/Evidence accepted & crisis resolved! \(\+300 XP awarded, durably saved\)/i).waitFor({ timeout: 5000 });
    await pageLeg.getByText('420 XP', { exact: true }).waitFor({ timeout: 5000 });

    // Also confirm historical SYN-C3-v1.1 accepted snapshot (420 XP, 22.0 kW) stays intact across reload
    await pageLeg.evaluate((k) => {
      const saved = JSON.parse(localStorage.getItem(k));
      saved.acceptedCrisisEvidence['SYN-C3'].modelVersion = 'SYN-C3-v1.1';
      saved.acceptedCrisisEvidence['SYN-C3'].trialB.modelVersion = 'SYN-C3-v1.1';
      localStorage.setItem(k, JSON.stringify(saved));
    }, STORAGE_V2);
    await pageLeg.reload({ waitUntil: 'domcontentloaded' });
    await pageLeg.getByText('420 XP', { exact: true }).waitFor({ timeout: 10000 });
    await pageLeg.getByText(/1\/13 Crises/).waitFor({ timeout: 5000 });
    const persistedV11 = await pageLeg.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_V2);
    assert.equal(persistedV11.xp, 420);
    assert.equal(persistedV11.acceptedCrisisEvidence['SYN-C3'].modelVersion, 'SYN-C3-v1.1');
    assert.equal(persistedV11.acceptedCrisisEvidence['SYN-C3'].trialB.readings.extDesalKw, 22.0);
    results.legacyV10DraftRecoveredAndScored = true;
    results.historicalV11AcceptedPreserved = true;
    await ctxLegacy.close();

    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
    console.log('ALL_ROUND_2_SYN_C3_CHECKS_PASSED:', JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
  }
}

runTests().catch((err) => {
  console.error('ROUND_2_BROWSER_SUITE_FAILED:', err);
  process.exit(1);
});
