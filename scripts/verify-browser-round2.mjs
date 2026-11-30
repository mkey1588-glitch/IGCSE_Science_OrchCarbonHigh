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
    await pageA.locator('#sync3-capture-a').click(); // 20%
    await setRangeValue(pageA.locator('#crisis-control-SYN-C3-canopyHeatSharePct'), 60);
    await pageA.locator('#sync3-capture-b').click(); // 60%
    await pageA.locator('#sync3-recommendation').selectOption('balanced_60_70');
    await fillRowCitations(pageA, 'A', { plantVal: '12.2', powerVal: '2.0' });
    await fillRowCitations(pageA, 'B', { plantVal: '48.8', powerVal: '22.0' });
    await pageA
      .locator('#sync3-reasoning')
      .fill('Educator check: Trial A (12.2 /min, 2.0 kW) vs Trial B (48.8 /min, 22.0 kW) keeps salinity steady.');
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA
      .getByText(/Educator Mode preview validated \(\+0 assessed XP awarded; previously earned progress preserved\)/i)
      .waitFor({ timeout: 5000 });
    await pageA.keyboard.press('Escape');
    await pageA.getByRole('button', { name: /Educator Mode: All Crises Open/i }).click();
    await pageA.getByRole('button', { name: /Enable Educator Mode/i }).waitFor({ timeout: 5000 });
    await pageA.reload({ waitUntil: 'domcontentloaded' });
    await pageA.getByText('120 XP', { exact: true }).waitFor({ timeout: 5000 });
    await pageA.getByText(/0\/13 Crises/).waitFor({ timeout: 5000 });

    // Learner mode: verify live salinity across 4, 12, 24 g/L + reconciled heat balance
    dlgA = await launchSynC3Phase2ViaConservatory(pageA);
    await dlgA.getByText(/58\.0 kW gross.*minus 16\.0 kW internal vapour-condenser recovery = 42\.0 kW net/i).waitFor({ timeout: 3000 });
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

    // Fix 1 exact reproduction: swapped structured citations + swapped prose
    await pageA.locator('#sync3-recommendation').selectOption('balanced_60_70');
    await fillRowCitations(pageA, 'A', { plantVal: '48.8', powerVal: '22.0' });
    await fillRowCitations(pageA, 'B', { plantVal: '12.2', powerVal: '2.0' });
    await pageA
      .locator('#sync3-reasoning')
      .fill(
        'Trial A gives 48.8 /min at 22.0 kW. Trial B gives 12.2 /min at 2.0 kW. I used these readings to compare crop output and heating power.'
      );
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('[role="alert"]').waitFor({ timeout: 3000 });
    await dlgA.locator('#sync3-cite-row-A').getByText('Row A Needs Attention', { exact: true }).waitFor({ timeout: 3000 });
    await dlgA.locator('#sync3-cite-row-B').getByText('Row B Needs Attention', { exact: true }).waitFor({ timeout: 3000 });
    await pageA.getByText('120 XP', { exact: true }).waitFor({ timeout: 3000 });

    // Fix 1 missing citation, wrong metric, wrong unit, reuse single citation
    const goodReasoning20_60 =
      'Trial A (20%) reaches 12.2 /min at 13.0 °C with 2.0 kW electric boiler heat. Raising canopy share in Trial B (60%) achieves 48.8 /min at 22.0 kW while vacuum distillation keeps distillate at 0.12 g/L.';
    await fillRowCitations(pageA, 'A', { plantVal: '', powerVal: '2.0' });
    await fillRowCitations(pageA, 'B', { plantVal: '48.8', powerVal: '22.0' });
    await pageA.locator('#sync3-reasoning').fill(goodReasoning20_60);
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('#sync3-cite-row-A').getByText('Row A Needs Attention', { exact: true }).waitFor({ timeout: 3000 });

    await fillRowCitations(pageA, 'A', { plantMetric: 'canopyTempC', plantUnit: 'kW', plantVal: '12.2', powerVal: '2.0' });
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('#sync3-cite-row-A').getByText(/requires unit '°C'/i).waitFor({ timeout: 3000 });

    await fillRowCitations(pageA, 'A', {
      plantTrial: 'B',
      plantVal: '48.8',
      powerTrial: 'B',
      powerVal: '22.0',
    });
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('#sync3-cite-row-A').getByText(/bound to Trial B instead of Trial A/i).first().waitFor({ timeout: 3000 });

    // Swapped prose with valid structured fields MUST still fail
    await fillRowCitations(pageA, 'A', { plantVal: '12.2', powerVal: '2.0' });
    await fillRowCitations(pageA, 'B', { plantVal: '48.8', powerVal: '22.0' });
    await pageA
      .locator('#sync3-reasoning')
      .fill(
        'Trial A gives 48.8 /min at 22.0 kW. Trial B gives 12.2 /min at 2.0 kW. I used these readings to compare crop output and heating power.'
      );
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('#sync3-cite-row-A').getByText(/attributes 48\.8 .*to Trial A/i).waitFor({ timeout: 3000 });

    // Enter consistent 20% / 60% citations + reasoning, reload pageA to confirm full draft recovery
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
    await fillRowCitations(pageA, 'A', { plantVal: '12.2', powerVal: '2.0' });
    await pageA.waitForTimeout(150);

    // =========================================================================
    // 2. Fix 2 Exact Reproduction: Tab A holds unsubmitted 20%/60% draft;
    // Tab B replaces Trial B with 80% (58.0 /min, 32.0 kW); Tab A submits old draft -> 0 XP conflict!
    // Reload Tab B -> 80% Trial B survives & crisis still incomplete!
    // Then Tab B submits valid 80% comparison; also verify simultaneous commit race & replay!
    // =========================================================================
    const pageB = await ctx.newPage();
    attachErrorTracking(pageB, 'round2-B');
    await pageB.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await pageB.getByText('120 XP', { exact: true }).waitFor({ timeout: 5000 });
    const dlgB = await launchSynC3Phase2ViaConservatory(pageB);

    await setRangeValue(pageB.locator('#crisis-control-SYN-C3-canopyHeatSharePct'), 80);
    await pageB.locator('#sync3-capture-b').click(); // Trial B now 80% (58.0 /min, 32.0 kW)
    await dlgB.locator('tr', { hasText: 'Trial B' }).getByText('80%').waitFor({ timeout: 3000 });
    await pageB.waitForTimeout(150);

    // Return to Tab A and submit stale 20%/60% draft BEFORE either tab completed -> 0 XP conflict!
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgA.locator('[role="alert"]').getByText(/Stale evidence submission rejected \(\+0 XP\)/i).waitFor({ timeout: 5000 });
    await pageA.getByText('120 XP', { exact: true }).waitFor({ timeout: 3000 });

    // Reload Tab B -> verify 80% Trial B survived and crisis is still incomplete (0/13 Crises, 120 XP)
    await pageB.reload({ waitUntil: 'domcontentloaded' });
    await pageB.getByText('120 XP', { exact: true }).waitFor({ timeout: 5000 });
    await pageB.getByText(/0\/13 Crises/).waitFor({ timeout: 5000 });
    const dlgB2 = await launchSynC3Phase2ViaConservatory(pageB);
    await dlgB2.locator('tr', { hasText: 'Trial B' }).getByText('80%').waitFor({ timeout: 3000 });

    // Load Latest Saved Draft in Tab A cleanly and prepare BOTH tabs with identical valid 80% comparison for simultaneous commit race!
    await pageA.locator('#sync3-load-latest-draft').click();
    await dlgA.locator('tr', { hasText: 'Trial B' }).getByText('80%').waitFor({ timeout: 3000 });
    const goodReasoning80 =
      'Trial A at 20% reaches only 12.2 /min at 2.0 kW electric heat, whereas Trial B at 80% achieves 58.0 /min at 28.0 °C with 32.0 kW electric boiler power while constant-output distillation maintains 0.12 g/L salinity.';
    // Prepare Tab A with the valid updated 80% comparison, then sync Tab B via Load Latest Saved Draft
    // so both tabs race simultaneously from the exact same valid revision!
    await pageA.locator('#sync3-recommendation').selectOption('peak_yield_80');
    await fillRowCitations(pageA, 'A', { plantVal: '12.2', powerVal: '2.0' });
    await fillRowCitations(pageA, 'B', { plantVal: '58.0', powerVal: '32.0' });
    await pageA.locator('#sync3-reasoning').fill(goodReasoning80);
    await pageA.waitForFunction(
      ([k, txt]) => {
        const d = JSON.parse(localStorage.getItem(k)).crisisEvidenceDrafts?.['SYN-C3'];
        return d?.reasoningText === txt && d?.citations?.B?.plant?.valueText === '58.0';
      },
      [STORAGE_V2, goodReasoning80],
      { timeout: 5000 }
    );
    await pageB.locator('#sync3-load-latest-draft').click();
    assert.equal(await pageB.locator('#sync3-cite-B-plant-value').inputValue(), '58.0');

    // Force simultaneous commit race between Tab A and Tab B
    for (const [lbl, pg] of [['A', pageA], ['B', pageB]]) {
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
      pageA.locator('#sync3-submit-evidence').click(),
      pageB.locator('#sync3-submit-evidence').click(),
    ]);
    await pageA.waitForFunction(() => window.__syn_entered_A === true, null, { timeout: 5000 });
    await pageB.waitForFunction(() => window.__syn_entered_B === true, null, { timeout: 5000 });
    await pageA.evaluate(() => window.__syn_release_A());
    await pageA.waitForTimeout(100);
    await pageB.evaluate(() => window.__syn_release_B());

    await dlgA.getByText(/Evidence accepted & crisis resolved! \(\+300 XP awarded, durably saved\)/i).waitFor({ timeout: 5000 });
    await dlgB2.getByText(/Already resolved — replay submission verified \(\+0 extra XP awarded/i).waitFor({ timeout: 5000 });

    // Remove test hook and reload both tabs -> both show 420 XP, 1/13 Crises, and accepted 80% evidence
    await pageA.reload({ waitUntil: 'domcontentloaded' });
    await pageB.reload({ waitUntil: 'domcontentloaded' });
    await pageA.getByText('420 XP', { exact: true }).waitFor({ timeout: 5000 });
    await pageB.getByText('420 XP', { exact: true }).waitFor({ timeout: 5000 });
    await pageA.getByText(/1\/13 Crises/).waitFor({ timeout: 5000 });
    const savedV2 = await pageA.evaluate((k) => JSON.parse(window.localStorage.getItem(k)), STORAGE_V2);
    assert.equal(savedV2.xp, 420);
    assert.equal(savedV2.acceptedCrisisEvidence['SYN-C3'].trialB.settings.canopyHeatSharePct, 80);

    // Sequential replay awards +0 extra XP
    const dlgReplay = await launchSynC3Phase2ViaConservatory(pageA);
    await pageA.locator('#sync3-submit-evidence').click();
    await dlgReplay.getByText(/Already resolved — replay submission verified \(\+0 extra XP awarded/i).waitFor({ timeout: 5000 });
    assert.equal((await pageA.evaluate((k) => JSON.parse(window.localStorage.getItem(k)), STORAGE_V2)).xp, 420);

    results.fix1AndFix2AndSalinity = {
      educatorPreviewXp: 120,
      salinityTestedGL: [0.04, 0.12, 0.24],
      staleFirstSubmitAwardedXp: 0,
      finalAcceptedSharePct: 80,
      finalXpBothTabs: 420,
    };
    await ctx.close();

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
    await pageKbd.keyboard.type('2.0');
    await tabUntil(pageKbd, '(el) => el.id === "sync3-cite-B-plant-value"', null, 12);
    await pageKbd.keyboard.type('48.8');
    await tabUntil(pageKbd, '(el) => el.id === "sync3-cite-B-power-value"', null, 10);
    await pageKbd.keyboard.type('22.0');

    await tabUntil(pageKbd, '(el) => el.id === "sync3-reasoning"', null, 10);
    await pageKbd.keyboard.type(
      'Trial A (20%) hits 12.2 /min at 13.0 °C (2.0 kW external power), whereas Trial B (60%) reaches 48.8 /min at 23.0 °C and 22.0 kW external power with constant 0.12 g/L salinity.'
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
    results.legacyV10DraftRecoveredAndScored = true;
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
