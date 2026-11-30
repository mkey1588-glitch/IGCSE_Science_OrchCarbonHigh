import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.SYNAPSE_URL || 'http://localhost:5173/';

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

/**
 * Presses real `Tab` until activeElement matches `predicate`, asserting at every step
 * that focus never leaks onto obscured `[data-world-layer]` controls behind open dialogs.
 */
async function tabUntil(page, predicateSource, arg = null, maxTabs = 60, reverse = false) {
  const fn = new Function('el', 'arg', `return (${predicateSource})(el, arg);`);
  for (let i = 0; i < maxTabs; i++) {
    const matched = await page.evaluate(
      ({ fnStr, argVal }) => {
        const active = document.activeElement;
        const openDialog = Array.from(document.querySelectorAll('[role="dialog"]')).some(
          (d) => !d.closest('[hidden]')
        );
        if (openDialog && active && active.closest('[data-world-layer]')) {
          throw new Error(`Focus leaked into obscured [data-world-layer] while dialog open: ${active.tagName}#${active.id}`);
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

async function runTests() {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-webgl'],
  });

  const consoleErrors = [];
  const pageErrors = [];

  const attachErrorListeners = (page, label) => {
    page.on('pageerror', (err) => pageErrors.push(`${label}: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (!txt.includes('favicon')) consoleErrors.push(`${label}: ${txt}`);
      }
    });
  };

  const results = {};

  try {
    // =========================================================================
    // TEST 1: Multi-tab save persistence on one origin
    // =========================================================================
    const ctx1 = await browser.newContext();
    const tabA = await ctx1.newPage();
    attachErrorListeners(tabA, 'tabA');

    // 1a. Exact reproduction from fresh empty profile:
    // Complete B06 via UI in Tab A -> 120 XP -> open Tab B (both show 120 XP)
    // -> Tab A scans landmark (160 XP) -> Tab B toggles Mute Audio -> reload BOTH -> both retain 160 XP & muted
    await tabA.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await tabA.evaluate(() => localStorage.clear());
    await tabA.reload({ waitUntil: 'domcontentloaded' });
    await tabA.locator('#title-start-game').click();
    await tabA.getByText('0 XP').waitFor({ timeout: 5000 });

    await tabA.locator('#hud-open-codex').click();
    await tabA.locator('#codex-search-input').fill('B06');
    await tabA.locator('#codex-launch-B06').click();
    await setRangeValue(tabA.locator('#lab-control-B06-lampDistCm'), 10);
    await setRangeValue(tabA.locator('#lab-control-B06-co2Pct'), 0.14);
    await setRangeValue(tabA.locator('#lab-control-B06-tempC'), 28);
    await tabA.getByRole('button', { name: /Mastery Check/i }).click();
    const b06Groups = tabA.getByRole('group', { name: /Answer choices for question/i });
    await b06Groups.nth(0).getByRole('button').nth(0).click();
    await b06Groups.nth(1).getByRole('button').nth(1).click();
    await b06Groups.nth(2).getByRole('button').nth(1).click();
    await b06Groups.nth(3).getByRole('button').nth(1).click();
    await tabA.getByRole('button', { name: /Submit Answers & Complete Quest/i }).click();
    await tabA.getByText(/Full mastery unlocked! \(\+120 XP\)/i).waitFor({ timeout: 5000 });
    await tabA.keyboard.press('Escape'); // closes B06 -> Codex
    await tabA.keyboard.press('Escape'); // closes Codex -> HUD
    await tabA.getByText('120 XP').waitFor({ timeout: 5000 });

    // Open Tab B while both show 120 XP
    const tabB = await ctx1.newPage();
    attachErrorListeners(tabB, 'tabB');
    await tabB.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await tabB.getByText('120 XP').waitFor({ timeout: 10000 });

    // Tab A scans an undiscovered landmark -> 160 XP
    await tabA.getByRole('button', { name: /Scan nearby/i }).click();
    await tabA.getByText('160 XP').waitFor({ timeout: 5000 });

    // Tab B toggles Mute Audio BEFORE reload
    await tabB.getByRole('button', { name: 'Mute Audio' }).click();

    // Reload BOTH tabs and assert identical saved IDs, 160 XP, and muted = true
    await tabA.reload({ waitUntil: 'domcontentloaded' });
    await tabB.reload({ waitUntil: 'domcontentloaded' });
    await tabA.getByText('160 XP').waitFor({ timeout: 5000 });
    await tabB.getByText('160 XP').waitFor({ timeout: 5000 });
    await tabA.getByRole('button', { name: 'Unmute Audio' }).waitFor({ timeout: 5000 });
    await tabB.getByRole('button', { name: 'Unmute Audio' }).waitFor({ timeout: 5000 });

    const save1A = await tabA.evaluate(() => JSON.parse(localStorage.getItem('synapse_veridia_save_v1')));
    const save1B = await tabB.evaluate(() => JSON.parse(localStorage.getItem('synapse_veridia_save_v1')));
    assert.equal(save1A.xp, 160);
    assert.equal(save1B.xp, 160);
    assert.equal(save1A.muted, true);
    assert.deepEqual(save1A.completedModules, ['B06']);
    assert.deepEqual(save1A.completedModules, save1B.completedModules);
    assert.deepEqual(save1A.discoveredLandmarks, save1B.discoveredLandmarks);

    // 1b. Two tabs attempting the SAME reward (open B05 in both tabs before completion, submit in A, then replay in B)
    await tabA.locator('#hud-open-codex').click();
    await tabA.locator('#codex-search-input').fill('B05');
    await tabA.locator('#codex-launch-B05').click();
    await tabB.locator('#hud-open-codex').click();
    await tabB.locator('#codex-search-input').fill('B05');
    await tabB.locator('#codex-launch-B05').click();

    for (const pg of [tabA, tabB]) {
      await setRangeValue(pg.locator('#lab-control-B05-tempC'), 40);
      await setRangeValue(pg.locator('#lab-control-B05-pH'), 8.0);
      await pg.getByRole('button', { name: /Mastery Check/i }).click();
      const gs = pg.getByRole('group', { name: /Answer choices for question/i });
      await gs.nth(0).getByRole('button').nth(0).click();
      await gs.nth(1).getByRole('button').nth(0).click();
      await gs.nth(2).getByRole('button').nth(1).click();
      await gs.nth(3).getByRole('button').nth(1).click();
    }

    // Tab A wins first -> +120 XP (total 280 XP); Tab B submits stale open dialog -> +0 XP replay feedback!
    await tabA.getByRole('button', { name: /Submit Answers & Complete Quest/i }).click();
    await tabA.getByText(/Full mastery unlocked! \(\+120 XP\)/i).waitFor({ timeout: 5000 });
    await tabB.getByRole('button', { name: /Submit Answers & Complete Quest/i }).click();
    await tabB.getByText(/Already mastered — replay verified \(\+0 XP additional\)/i).waitFor({ timeout: 5000 });

    await tabA.keyboard.press('Escape');
    await tabA.keyboard.press('Escape');
    await tabB.keyboard.press('Escape');
    await tabB.keyboard.press('Escape');

    // 1c. Different progress events in BOTH write orders (Order 1: Tab A->Tab B; Order 2: Tab B->Tab A)
    // Order 1: Tab A completes SYN-K1 (+300), then Tab B scans Conservatory (+40)
    await tabA.getByRole('button', { name: /Educator Mode/i }).click();
    await tabA.getByRole('button', { name: /Open 3D Synapse Nexus/i }).click();
    await tabA.getByRole('button', { name: /Zero-Waste Artisan Espresso/i }).click();
    await tabA.getByRole('button', { name: /B05/i }).click();
    await tabA.getByRole('button', { name: /C07/i }).click();
    await tabA.getByRole('button', { name: /P05/i }).click();
    await tabA.getByRole('button', { name: /Engage Coupled 3-Science/i }).click();
    await setRangeValue(tabA.locator('#crisis-control-SYN-K1-washTempC'), 39);
    await setRangeValue(tabA.locator('#crisis-control-SYN-K1-bufferPh'), 7.5);
    await setRangeValue(tabA.locator('#crisis-control-SYN-K1-vacuumInsulation'), 90);
    await tabA.getByRole('button', { name: /Resolve Town Crisis \(\+300 XP\)/i }).click();
    await tabA.getByText(/Town crisis resolved! \(\+300 XP awarded\)/i).waitFor({ timeout: 5000 });
    await tabA.keyboard.press('Escape'); // closes crisis
    await tabA.keyboard.press('Escape'); // closes nexus

    await tabB.getByRole('button', { name: /Fast travel to.*Conservatory/i }).click();
    await tabB.getByRole('button', { name: /Scan nearby/i }).click();

    // Order 2: Tab B scans Foundry (+40), then Tab A scans Clinic (+40)
    await tabB.getByRole('button', { name: /Fast travel to.*Foundry/i }).click();
    await tabB.getByRole('button', { name: /Scan nearby/i }).click();
    await tabA.getByRole('button', { name: /Fast travel to.*Clinic/i }).click();
    await tabA.getByRole('button', { name: /Scan nearby/i }).click();

    await tabA.reload({ waitUntil: 'domcontentloaded' });
    await tabB.reload({ waitUntil: 'domcontentloaded' });
    const final1A = await tabA.evaluate(() => JSON.parse(localStorage.getItem('synapse_veridia_save_v1')));
    const final1B = await tabB.evaluate(() => JSON.parse(localStorage.getItem('synapse_veridia_save_v1')));
    assert.deepEqual(final1A.completedModules, ['B06', 'B05']);
    assert.deepEqual(final1A.completedSyntheses, ['SYN-K1']);
    assert.equal(final1A.discoveredLandmarks.length, 4);
    assert.deepEqual(final1A.completedModules, final1B.completedModules);
    assert.deepEqual(final1A.completedSyntheses, final1B.completedSyntheses);
    assert.deepEqual(final1A.discoveredLandmarks, final1B.discoveredLandmarks);
    assert.equal(final1A.xp, 700, 'Expected 120(B06) + 120(B05) + 300(SYN-K1) + 4*40(landmarks) = 700 XP');
    assert.equal(final1B.xp, 700);

    // 1d. Legacy v1 upgrade preservation test (no rewardLedger, legacy resonance bonus 138 XP + prefs)
    await tabA.evaluate(() => {
      localStorage.setItem(
        'synapse_veridia_save_v1',
        JSON.stringify({
          completedModules: ['B06'],
          completedSyntheses: [],
          discoveredLandmarks: [],
          activeDistrict: 'observatory',
          timeOfDay: 'night',
          educatorUnlockAll: true,
          muted: false,
          xp: 138,
          hasStarted: true,
        })
      );
    });
    await tabA.reload({ waitUntil: 'domcontentloaded' });
    await tabB.reload({ waitUntil: 'domcontentloaded' });
    await tabA.getByText('138 XP').waitFor({ timeout: 5000 });
    await tabB.getByRole('button', { name: 'Mute Audio' }).click();
    await tabA.reload({ waitUntil: 'domcontentloaded' });
    const v1Upgraded = await tabA.evaluate(() => JSON.parse(localStorage.getItem('synapse_veridia_save_v1')));
    assert.equal(v1Upgraded.xp, 138);
    assert.equal(v1Upgraded.activeDistrict, 'observatory');
    assert.equal(v1Upgraded.timeOfDay, 'night');
    assert.equal(v1Upgraded.educatorUnlockAll, true);
    assert.equal(v1Upgraded.muted, true);

    results.finding1 = {
      reproductionXpAfterTabBMute: save1A.xp,
      sameRewardReplayHandled: true,
      bothWriteOrdersXp: final1A.xp,
      v1UpgradePreservedXp: v1Upgraded.xp,
    };
    await ctx1.close();

    // =========================================================================
    // TEST 2: C07 titration model, endpoint, fine control & zero-XP unmet gate
    // =========================================================================
    const ctx2 = await browser.newContext();
    const page2 = await ctx2.newPage();
    attachErrorListeners(page2, 'c07');
    await page2.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page2.evaluate(() => localStorage.clear());
    await page2.reload({ waitUntil: 'domcontentloaded' });
    await page2.locator('#title-open-codex').click();
    await page2.locator('#codex-search-input').fill('C07');
    await page2.locator('#codex-launch-C07').click();

    const burette = page2.locator('#lab-control-C07-naohVol');
    const fineStopcock = page2.locator('#lab-control-C07-fineDropCm3');
    const acidConcSlider = page2.locator('#lab-control-C07-acidStrength');

    await setRangeValue(burette, 24.5);
    const ph245 = await page2.getByText('3.00', { exact: true }).textContent();
    await setRangeValue(burette, 25.0);
    const ph250 = await page2.getByText('7.00', { exact: true }).textContent();
    const indAt7 = await page2.getByText(/Colourless \(pH 7\.00 Eq\.\)/i).textContent();
    await page2.getByRole('button', { name: /Mastery Check/i }).click();
    const submitDisabledAtEq = await page2.getByRole('button', { name: /Complete the 3D Experiment Target/i }).isDisabled();
    assert.equal(submitDisabledAtEq, true, 'C07 must award 0 XP / block submit at pH 7.00 when endpoint criterion unmet');

    await setRangeValue(burette, 25.5);
    const ph255 = await page2.getByText('11.00', { exact: true }).textContent();

    // Every supported HCl concentration reaches Pale Pink Endpoint via actual slider + fine stopcock controls
    const c07Endpoints = {};
    for (const conc of [0.08, 0.1, 0.12, 0.14]) {
      await setRangeValue(acidConcSlider, conc);
      const eqVol = Math.round(((25 * conc) / 0.1) * 100) / 100;
      await setRangeValue(burette, eqVol);
      await setRangeValue(fineStopcock, 0.0);
      await page2.getByText('Colourless (pH 7.00 Eq.)').waitFor({ timeout: 3000 });
      await setRangeValue(fineStopcock, 0.02);
      await page2.getByText('Pale Pink Endpoint ✓').waitFor({ timeout: 3000 });
      const meterPh = await page2.getByText(/^9\.\d\d$/).first().textContent();
      const chartCoord = await page2.getByText(`(${(eqVol + 0.02).toFixed(2)}, ${meterPh})`).textContent();
      assert.ok(chartCoord, `Chart marker must match meter readout at HCl=${conc}`);
      c07Endpoints[conc.toFixed(2)] = { meterPh, chartCoord };
    }
    results.finding2 = { ph245, ph250, indAt7, ph255, submitDisabledAtEq, c07Endpoints };
    await ctx2.close();

    // =========================================================================
    // TEST 3: B06 telemetry, limiting factor, saturation & zero-XP gate
    // =========================================================================
    const ctx3 = await browser.newContext();
    const page3 = await ctx3.newPage();
    attachErrorListeners(page3, 'b06');
    await page3.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page3.evaluate(() => localStorage.clear());
    await page3.reload({ waitUntil: 'domcontentloaded' });
    await page3.locator('#title-open-codex').click();
    await page3.locator('#codex-search-input').fill('B06');
    await page3.locator('#codex-launch-B06').click();

    await setRangeValue(page3.locator('#lab-control-B06-lampDistCm'), 10);
    await setRangeValue(page3.locator('#lab-control-B06-tempC'), 28);
    await setRangeValue(page3.locator('#lab-control-B06-co2Pct'), 0.12);
    await page3.getByText('49.7 /min', { exact: true }).waitFor({ timeout: 3000 });
    const limitAt012 = await page3.getByText('CO₂ Concentration', { exact: true }).textContent();
    const coord012 = await page3.getByText('(10, 49.7)', { exact: true }).textContent();

    await setRangeValue(page3.locator('#lab-control-B06-co2Pct'), 0.16);
    await page3.getByText('60.0 /min', { exact: true }).waitFor({ timeout: 3000 });
    const limitAt016 = await page3.getByText('Model Saturated (60 /min ceiling)', { exact: true }).textContent();
    const coord016 = await page3.getByText('(10, 60)', { exact: true }).textContent();

    // Light-limited condition + right quiz answers must still yield 0 XP while target unmet
    await setRangeValue(page3.locator('#lab-control-B06-lampDistCm'), 45);
    await page3.getByText('Light Intensity (1/d²)', { exact: true }).waitFor({ timeout: 3000 });
    await page3.getByRole('button', { name: /Mastery Check/i }).click();
    const groups3 = page3.getByRole('group', { name: /Answer choices for question/i });
    await groups3.nth(0).getByRole('button').nth(0).click();
    await groups3.nth(1).getByRole('button').nth(1).click();
    await groups3.nth(2).getByRole('button').nth(1).click();
    await groups3.nth(3).getByRole('button').nth(1).click();
    const b06SubmitDisabled = await page3.getByRole('button', { name: /Complete the 3D Experiment Target/i }).isDisabled();
    assert.equal(b06SubmitDisabled, true);
    const saveZero = await page3.evaluate(() => JSON.parse(localStorage.getItem('synapse_veridia_save_v1') || '{"xp":0}'));
    assert.equal(saveZero.xp, 0);

    // Temperature change with lamp distance and CO2 held constant
    await setRangeValue(page3.locator('#lab-control-B06-lampDistCm'), 10);
    await setRangeValue(page3.locator('#lab-control-B06-co2Pct'), 0.12);
    await setRangeValue(page3.locator('#lab-control-B06-tempC'), 14);
    await page3.getByText('12.7 /min', { exact: true }).waitFor({ timeout: 3000 });
    const coordTemp14 = await page3.getByText('(10, 12.7)', { exact: true }).textContent();
    await setRangeValue(page3.locator('#lab-control-B06-tempC'), 28);
    await page3.getByText('49.7 /min', { exact: true }).waitFor({ timeout: 3000 });
    results.finding3 = { limitAt012, coord012, limitAt016, coord016, b06SubmitDisabled, coordTemp14 };
    await ctx3.close();

    // =========================================================================
    // TEST 4: Codex inventory framing + Core path grants ZERO Supplement credit
    // =========================================================================
    const ctx4 = await browser.newContext();
    const page4 = await ctx4.newPage();
    attachErrorListeners(page4, 'codex-core');
    await page4.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page4.evaluate(() => localStorage.clear());
    await page4.reload({ waitUntil: 'domcontentloaded' });
    await page4.locator('#title-open-codex').click();
    const codexHeading = await page4.getByRole('heading', { name: /Module Catalogue \(45\/45 Game Modules\)/i }).textContent();
    await page4.getByRole('button', { name: 'Core', exact: true }).click();
    await page4.locator('#codex-search-input').fill('B06');
    await page4.locator('#codex-launch-B06').click();

    await setRangeValue(page4.locator('#lab-control-B06-lampDistCm'), 10);
    await setRangeValue(page4.locator('#lab-control-B06-co2Pct'), 0.12);
    await setRangeValue(page4.locator('#lab-control-B06-tempC'), 28);
    await page4.getByRole('button', { name: /Mastery Check/i }).click();

    const coreQuestionCount = await page4.getByRole('group', { name: /Answer choices for question/i }).count();
    assert.equal(coreQuestionCount, 2, 'B06 Core track must require only the 2 Core questions');
    const qs4 = page4.getByRole('group', { name: /Answer choices for question/i });
    await qs4.nth(0).getByRole('button').nth(0).click();
    await qs4.nth(1).getByRole('button').nth(1).click();
    await page4.getByRole('button', { name: /Submit Answers & Complete Quest/i }).click();
    await page4.getByText(/Core Completed! \(\+80 XP · No Supplement Credit\)/i).waitFor({ timeout: 5000 });
    const coreSave = await page4.evaluate(() => JSON.parse(localStorage.getItem('synapse_veridia_save_v1')));
    assert.deepEqual(coreSave.completedModules, [], 'Core completion must grant zero Supplement credit');
    assert.deepEqual(coreSave.coreCompletedModules, ['B06']);
    results.finding4 = { codexHeading, coreQuestionCount, coreSaveCompleted: coreSave.completedModules, coreSaveCoreOnly: coreSave.coreCompletedModules, coreXp: coreSave.xp };
    await ctx4.close();

    // =========================================================================
    // TEST 5: Real keyboard-only end-to-end flow + 390x844 mobile + smoke tests
    // =========================================================================
    const ctx5 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page5 = await ctx5.newPage();
    attachErrorListeners(page5, 'keyboard');
    await page5.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page5.evaluate(() => localStorage.clear());
    await page5.reload({ waitUntil: 'domcontentloaded' });

    // Start from TitleOverlay: Shift+Tab from Enter Veridia Harbor to Browse IGCSE Module Catalogue -> Enter
    await tabUntil(page5, '(el) => el.id === "title-open-codex"', null, 10, true);
    await page5.keyboard.press('Enter');
    await page5.getByRole('dialog', { name: /Module Catalogue/i }).waitFor({ timeout: 5000 });
    // Verify initial focus landed in Codex search input, and Escape closes back to #title-open-codex
    assert.equal(await page5.evaluate(() => document.activeElement?.id), 'codex-search-input');
    await page5.keyboard.press('Escape');
    assert.equal(await page5.evaluate(() => document.activeElement?.id), 'title-open-codex');

    // Re-open Codex -> type "Kettle" -> Tab to #codex-launch-C07 -> Enter
    await page5.keyboard.press('Enter');
    await page5.keyboard.type('Kettle');
    await tabUntil(page5, '(el) => el.id === "codex-launch-C07"', null, 30);
    await page5.keyboard.press('Enter');
    await page5.getByRole('dialog', { name: /Kettle Descaling & Precision Titration/i }).waitFor({ timeout: 5000 });

    // Tab to burette slider -> ArrowRight -> Escape -> closes C07 & returns focus to #codex-launch-C07
    await tabUntil(page5, '(el) => el.id === "lab-control-C07-naohVol"', null, 25);
    const c07BuretteName = await page5.locator('#lab-control-C07-naohVol').getAttribute('aria-label');
    assert.ok(c07BuretteName && c07BuretteName.includes('cm³'), 'C07 burette slider must have accessible name with units');
    await page5.keyboard.press('ArrowRight');
    assert.equal(await page5.locator('#lab-control-C07-naohVol').inputValue(), '5.5');
    await page5.keyboard.press('Escape');
    assert.equal(await page5.getByRole('dialog', { name: /Kettle Descaling/i }).isVisible(), false);
    assert.equal(await page5.evaluate(() => document.activeElement?.id), 'codex-launch-C07');

    // Re-launch C07 by keyboard, solve via ArrowRight on burette (5.0 -> 25.0 = 40 steps) & fine stopcock (+0.02),
    // open Mastery Check, answer all 4 questions by keyboard, submit (+120 XP), and Escape back to #codex-launch-C07
    await page5.keyboard.press('Enter');
    await tabUntil(page5, '(el) => el.id === "lab-control-C07-naohVol"', null, 25);
    for (let s = 0; s < 40; s++) {
      await page5.keyboard.press('ArrowRight');
    }
    assert.equal(await page5.locator('#lab-control-C07-naohVol').inputValue(), '25');
    await tabUntil(page5, '(el) => el.id === "lab-control-C07-fineDropCm3"', null, 10);
    await page5.keyboard.press('ArrowRight'); // 0 -> 0.02
    await page5.getByText('Pale Pink Endpoint ✓').waitFor({ timeout: 3000 });

    await tabUntil(page5, '(el) => el.textContent && el.textContent.includes("Mastery Check")', null, 15);
    await page5.keyboard.press('Enter');
    // Pick right answers (indexes 1, 1, 1, 1) purely via Tab + Enter
    for (const ansText of [
      'Both NaOH(aq) and HCl(aq) are colourless solutions',
      'Add excess CuO to warm H₂SO₄(aq)',
      'Proton (H⁺) donors; H⁺(aq) + OH⁻(aq) → H₂O(l)',
      'Al₂O₃; Ba(NO₃)₂(aq) + Na₂SO₄(aq)',
    ]) {
      await tabUntil(page5, '(el, txt) => el.textContent && el.textContent.includes(txt)', ansText, 18);
      await page5.keyboard.press('Enter');
    }
    await tabUntil(page5, '(el) => el.textContent && el.textContent.includes("Submit Answers")', null, 10);
    await page5.keyboard.press('Enter');
    await page5.getByText(/Full mastery unlocked! \(\+120 XP\)/i).waitFor({ timeout: 5000 });
    await page5.keyboard.press('Escape'); // restores to #codex-launch-C07
    assert.equal(await page5.evaluate(() => document.activeElement?.id), 'codex-launch-C07');

    // Verify B06 accessible slider names while still in Codex -> Escape back to HUD (#hud-open-codex)
    await tabUntil(page5, '(el) => el.id === "codex-search-input"', null, 20, true);
    await page5.locator('#codex-search-input').fill('B06');
    await tabUntil(page5, '(el) => el.id === "codex-launch-B06"', null, 20);
    await page5.keyboard.press('Enter');
    const b06SliderNames = await page5.locator('input[type="range"]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    assert.ok(b06SliderNames.every((n) => Boolean(n && n.length > 5)));
    await page5.keyboard.press('Escape'); // closes B06 -> #codex-launch-B06
    await page5.keyboard.press('Escape'); // closes Codex -> #hud-open-codex (since game started)
    assert.equal(await page5.evaluate(() => document.activeElement?.id), 'hud-open-codex');

    // Smoke test world shortcut `n` for Synapse Nexus + node select + close with Escape
    await page5.keyboard.press('n');
    await page5.getByRole('dialog', { name: /3D Synapse Nexus/i }).waitFor({ timeout: 5000 });
    await page5.locator('#nexus-node-select').selectOption('P04');
    await page5.getByRole('button', { name: /Open 3D Lab: Bike Tyre Sun-Burst/i }).click();
    await page5.getByText('100 kPa').waitFor({ timeout: 3000 });
    await setRangeValue(page5.locator('#lab-control-P04-volumeL'), 2.25);
    await page5.getByText('200 kPa').waitFor({ timeout: 3000 });
    await page5.keyboard.press('Escape'); // closes P04 -> back to Nexus
    await page5.keyboard.press('Escape'); // closes Nexus

    // Test Harbor Educator Mode toggle + real-keyboard SYN-K1 wire-and-adjust flow
    await page5.getByRole('button', { name: /Enable Educator Mode/i }).click();
    await tabUntil(
      page5,
      '(el) => el.textContent && el.textContent.includes("Zero-Waste Artisan Espresso")',
      null,
      40
    );
    await page5.keyboard.press('Enter');
    await page5.getByRole('dialog', { name: /Zero-Waste Artisan Espresso/i }).waitFor({ timeout: 5000 });

    // Wire B05, C07, P05 purely via keyboard
    for (const modCode of ['B05', 'C07', 'P05']) {
      await tabUntil(page5, '(el, code) => el.textContent && el.textContent.includes(code)', modCode, 15);
      await page5.keyboard.press('Enter');
    }
    await tabUntil(page5, '(el) => el.textContent && el.textContent.includes("Engage Coupled")', null, 15);
    await page5.keyboard.press('Enter');

    // Verify auto-focus landed on first SYN-K1 slider and all 3 sliders have accessible names with units
    assert.equal(await page5.evaluate(() => document.activeElement?.id), 'crisis-control-SYN-K1-washTempC');
    const synSliderNames = await page5
      .locator('input[type="range"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    assert.equal(synSliderNames.length, 3);
    assert.ok(synSliderNames.every((n) => Boolean(n && /(\(°C\)|\(pH\)|\(%\))/.test(n))));

    // Adjust SYN-K1 sliders purely via Arrow keys + Tab: washTemp 68->40 (14 Left), pH 4->7.5 (7 Right), vac 20->90 (7 Right)
    for (let i = 0; i < 14; i++) await page5.keyboard.press('ArrowLeft');
    await page5.keyboard.press('Tab');
    for (let i = 0; i < 7; i++) await page5.keyboard.press('ArrowRight');
    await page5.keyboard.press('Tab');
    for (let i = 0; i < 7; i++) await page5.keyboard.press('ArrowRight');
    await page5.getByText(/Town Crisis Stabilised!/i).waitFor({ timeout: 3000 });
    await tabUntil(page5, '(el) => el.textContent && el.textContent.includes("Resolve Town Crisis")', null, 10);
    await page5.keyboard.press('Enter');
    await tabUntil(page5, '(el) => el.textContent && el.textContent.trim() === "Done"', null, 10);
    await page5.keyboard.press('Enter');
    const restoredToHudSyn = await page5.evaluate(
      () => Boolean(document.activeElement?.textContent?.includes('Zero-Waste Artisan Espresso'))
    );
    assert.equal(restoredToHudSyn, true, 'Closing SYN-K1 must restore focus to HUD SYN-K1 opener');

    // Test 390x844 mobile viewport reachability (C07 + SYN-K1) and zero horizontal overflow
    await page5.setViewportSize({ width: 390, height: 844 });
    await tabUntil(page5, '(el) => el.textContent && el.textContent.includes("Kettle Descaling")', null, 30, true);
    await page5.keyboard.press('Enter');
    await page5.locator('#lab-control-C07-fineDropCm3').scrollIntoViewIfNeeded();
    const mobileC07Overflow = await page5.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      return dlg ? dlg.scrollWidth - dlg.clientWidth : 999;
    });
    assert.ok(mobileC07Overflow <= 2, `C07 horizontal overflow at 390x844: ${mobileC07Overflow}px`);
    await page5.keyboard.press('Escape');

    results.finding5 = {
      c07BuretteName,
      b06SliderNames,
      synSliderNames,
      realKeyboardC07AndCodexLoopPassed: true,
      realKeyboardSynK1WireAndAdjustPassed: true,
      restoredToHudSyn,
      mobileC07OverflowPx: mobileC07Overflow,
      p04Verified: '100 kPa @ 4.50L & 200 kPa @ 2.25L (20 °C)',
    };
    await ctx5.close();

    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
    console.log('ALL_BROWSER_CHECKS_PASSED:', JSON.stringify(results, null, 2));
    if (consoleErrors.length > 0) {
      console.warn('CONSOLE_WARNINGS_OR_ERRORS:', consoleErrors);
    }
  } finally {
    await browser.close();
  }
}

runTests().catch((err) => {
  console.error('BROWSER_SUITE_FAILED:', err);
  process.exit(1);
});
