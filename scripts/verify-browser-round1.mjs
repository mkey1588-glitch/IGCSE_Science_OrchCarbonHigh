import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.SYNAPSE_URL || 'http://localhost:5173/';
const STORAGE_V1 = 'synapse_veridia_save_v1';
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

/**
 * Presses real `Tab` until activeElement matches `predicate`, asserting at every step
 * that focus never leaks onto obscured `[data-world-layer]` controls behind open dialogs.
 */
async function tabUntil(page, predicateSource, arg = null, maxTabs = 60, reverse = false) {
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

function buildSameOriginBundleServer() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'synapse-upgrade-'));
  const legacySrc = path.join(tmpRoot, 'legacy-src');
  const mergedDist = path.join(tmpRoot, 'merged');
  fs.mkdirSync(legacySrc, { recursive: true });
  fs.mkdirSync(path.join(mergedDist, 'legacy'), { recursive: true });

  const cwd = process.cwd();
  execSync(`git archive 364b062 | tar -x -C "${legacySrc}"`, { cwd, stdio: 'pipe' });
  fs.symlinkSync(path.join(cwd, 'node_modules'), path.join(legacySrc, 'node_modules'));
  execSync(`npx vite build --base=/legacy/ --outDir "${path.join(mergedDist, 'legacy')}"`, {
    cwd: legacySrc,
    stdio: 'pipe',
  });
  execSync(`npx vite build --base=/ --outDir "${mergedDist}"`, {
    cwd,
    stdio: 'pipe',
  });

  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
  };
  const srv = http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    let fp = path.join(
      mergedDist,
      reqPath === '/' ? 'index.html' : reqPath === '/legacy/' || reqPath === '/legacy' ? 'legacy/index.html' : reqPath
    );
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      fp = path.join(mergedDist, reqPath.startsWith('/legacy') ? 'legacy/index.html' : 'index.html');
    }
    res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });

  return {
    srv,
    cleanup: () => {
      try {
        srv.close();
      } catch {
        // Ignore close error
      }
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    },
  };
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
    // TEST 1A: Same-origin upgrade protection (364b062 at /legacy/ + candidate at /)
    // =========================================================================
    const sameOrigin = buildSameOriginBundleServer();
    try {
      await new Promise((resolve) => sameOrigin.srv.listen(0, '127.0.0.1', resolve));
      const { port } = sameOrigin.srv.address();
      const sameOriginUrl = `http://127.0.0.1:${port}`;

      const ctxUp = await browser.newContext();
      const legacyTab = await ctxUp.newPage();
      const newTab = await ctxUp.newPage();
      attachErrorListeners(legacyTab, 'legacy-364b062');
      attachErrorListeners(newTab, 'candidate-root');

      // Open 364b062 in old tab and leave it open
      await legacyTab.goto(`${sameOriginUrl}/legacy/`, { waitUntil: 'domcontentloaded' });
      await legacyTab.evaluate(() => localStorage.clear());
      await legacyTab.reload({ waitUntil: 'domcontentloaded' });
      await legacyTab.getByRole('button', { name: /Enter Veridia Harbor/i }).click();

      // Open candidate in new tab, complete B06 Core (80 XP)
      await newTab.goto(`${sameOriginUrl}/`, { waitUntil: 'domcontentloaded' });
      await newTab.locator('#hud-open-codex').click();
      await newTab.getByRole('button', { name: 'Core', exact: true }).click();
      await newTab.locator('#codex-search-input').fill('B06');
      await newTab.locator('#codex-launch-B06').click();
      await setRangeValue(newTab.locator('#lab-control-B06-lampDistCm'), 10);
      await setRangeValue(newTab.locator('#lab-control-B06-co2Pct'), 0.14);
      await setRangeValue(newTab.locator('#lab-control-B06-tempC'), 28);
      await newTab.getByRole('button', { name: /Mastery Check/i }).click();
      const b06CoreGs = newTab.getByRole('group', { name: /Answer choices for question/i });
      await b06CoreGs.nth(0).getByRole('button').nth(0).click();
      await b06CoreGs.nth(1).getByRole('button').nth(1).click();
      await newTab.getByRole('button', { name: /Submit Answers & Complete Quest/i }).click();
      await newTab.getByText(/Core path completed! \(\+80 XP/i).waitFor({ timeout: 5000 });
      await newTab.keyboard.press('Escape');
      await newTab.keyboard.press('Escape');
      await newTab.getByText('80 XP').waitFor({ timeout: 5000 });

      // Toggle Mute in still-open 364b062 legacy tab -> must NOT roll back B06 Core / 80 XP in candidate
      await legacyTab.locator('button[title*="mute" i]').click();
      await newTab.waitForTimeout(300);
      await newTab.getByText('80 XP').waitFor({ timeout: 3000 });
      await newTab.reload({ waitUntil: 'domcontentloaded' });
      await newTab.getByText('80 XP').waitFor({ timeout: 5000 });
      const v2AfterCoreAndLegacyMute = await newTab.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_V2);
      assert.equal(v2AfterCoreAndLegacyMute.xp, 80);
      assert.deepEqual(v2AfterCoreAndLegacyMute.coreCompletedModules, ['B06']);

      // Repeat with a +40 XP landmark in new tab, then mute/unmute again in legacy tab -> retains 120 XP
      await newTab.getByRole('button', { name: /Scan nearby/i }).click();
      await newTab.getByText('120 XP').waitFor({ timeout: 5000 });
      await legacyTab.locator('button[title*="mute" i]').click();
      await newTab.waitForTimeout(300);
      await newTab.getByText('120 XP').waitFor({ timeout: 3000 });
      await newTab.reload({ waitUntil: 'domcontentloaded' });
      await newTab.getByText('120 XP').waitFor({ timeout: 5000 });
      const v2AfterLandmark = await newTab.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_V2);
      assert.equal(v2AfterLandmark.xp, 120);
      assert.equal(v2AfterLandmark.discoveredLandmarks.length, 1);

      // Verify pre-existing v1 completions, discoveries, XP, and preferences present at migration survive intact
      await newTab.evaluate(({ k1, k2 }) => {
        localStorage.removeItem(k2);
        localStorage.setItem(
          k1,
          JSON.stringify({
            completedModules: ['C01'],
            completedSyntheses: [],
            discoveredLandmarks: ['lm-grid'],
            activeDistrict: 'observatory',
            timeOfDay: 'sunset',
            educatorUnlockAll: true,
            muted: true,
            xp: 178,
            hasStarted: true,
          })
        );
      }, { k1: STORAGE_V1, k2: STORAGE_V2 });
      await newTab.reload({ waitUntil: 'domcontentloaded' });
      await newTab.getByText('178 XP').waitFor({ timeout: 5000 });
      const v2Migrated = await newTab.evaluate((k2) => JSON.parse(localStorage.getItem(k2)), STORAGE_V2);
      assert.equal(v2Migrated.xp, 178);
      assert.deepEqual(v2Migrated.completedModules, ['C01']);
      assert.deepEqual(v2Migrated.discoveredLandmarks, ['lm-grid']);
      assert.equal(v2Migrated.timeOfDay, 'sunset');
      assert.equal(v2Migrated.educatorUnlockAll, true);
      assert.equal(v2Migrated.muted, true);

      results.round1_1_sameOriginUpgrade = {
        afterLegacyMuteImmediateAndReloadXp: 80,
        afterLandmarkAndLegacyMuteXp: 120,
        v1MigrationPreservedXp: v2Migrated.xp,
      };
      await ctxUp.close();
    } finally {
      sameOrigin.cleanup();
    }

    // =========================================================================
    // TEST 1A.2: PR #1 Forced Cross-Tab Interleaving at Commit Boundary & Retry Save
    // =========================================================================
    const installCommitBarrier = async (tabA, tabB, firstToCommit = 'A') => {
      for (const [label, tab] of [['A', tabA], ['B', tabB]]) {
        await tab.evaluate((lbl) => {
          window[`__release_${lbl}`] = null;
          window.__SYNAPSE_COMMIT_HOOK__ = () =>
            new Promise((resolve) => {
              window[`__release_${lbl}`] = resolve;
              window[`__entered_${lbl}`] = true;
            });
        }, label);
      }
      return {
        waitBothEnteredAndReleaseInOrder: async () => {
          await tabA.waitForFunction(() => window.__entered_A === true, null, { timeout: 5000 });
          await tabB.waitForFunction(() => window.__entered_B === true, null, { timeout: 5000 });
          if (firstToCommit === 'A') {
            await tabA.evaluate(() => window.__release_A());
            await tabA.waitForTimeout(80);
            await tabB.evaluate(() => window.__release_B());
          } else {
            await tabB.evaluate(() => window.__release_B());
            await tabB.waitForTimeout(80);
            await tabA.evaluate(() => window.__release_A());
          }
        },
      };
    };

    const interleavingOrders = {};
    for (const order of ['A_then_B', 'B_then_A']) {
      const ctxRace = await browser.newContext();
      const rA = await ctxRace.newPage();
      const rB = await ctxRace.newPage();
      attachErrorListeners(rA, `race-${order}-A`);
      attachErrorListeners(rB, `race-${order}-B`);
      await rA.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await rA.evaluate((k) => {
        localStorage.clear();
        localStorage.setItem(
          k,
          JSON.stringify({
            completedModules: [],
            coreCompletedModules: [],
            completedSyntheses: [],
            discoveredLandmarks: [],
            activeDistrict: 'kitchen',
            timeOfDay: 'day',
            educatorUnlockAll: false,
            muted: false,
            xp: 0,
            hasStarted: true,
            rewardLedger: {},
            resetEpoch: 0,
          })
        );
      }, STORAGE_V2);
      await rA.reload({ waitUntil: 'domcontentloaded' });
      await rB.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await rB.getByRole('button', { name: /Fast travel to.*Conservatory/i }).click();

      const barrier = await installCommitBarrier(rA, rB, order === 'A_then_B' ? 'A' : 'B');
      const scanA = rA.getByRole('button', { name: /Scan nearby/i }).click();
      const scanB = rB.getByRole('button', { name: /Scan nearby/i }).click();
      await Promise.all([scanA, scanB]);
      await barrier.waitBothEnteredAndReleaseInOrder();

      await rA.getByText('+40 XP', { exact: true }).waitFor({ timeout: 5000 });
      await rB.getByText('+40 XP', { exact: true }).waitFor({ timeout: 5000 });
      await rA.reload({ waitUntil: 'domcontentloaded' });
      await rB.reload({ waitUntil: 'domcontentloaded' });
      await rA.getByText('80 XP').waitFor({ timeout: 10000 });
      await rB.getByText('80 XP').waitFor({ timeout: 10000 });
      const diskRace = await rA.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_V2);
      assert.equal(diskRace.xp, 80);
      assert.ok(
        diskRace.discoveredLandmarks.includes('lm-espresso') &&
          diskRace.discoveredLandmarks.includes('lm-greenhouse'),
        `Missing landmarks in ${order}: ${JSON.stringify(diskRace.discoveredLandmarks)}`
      );
      interleavingOrders[order] = {
        xp: diskRace.xp,
        landmarks: diskRace.discoveredLandmarks,
      };
      await ctxRace.close();
    }

    // Forced overlapping attempts at the SAME landmark ('lm-espresso')
    {
      const ctxDup = await browser.newContext();
      const dA = await ctxDup.newPage();
      const dB = await ctxDup.newPage();
      attachErrorListeners(dA, 'dup-A');
      attachErrorListeners(dB, 'dup-B');
      await dA.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await dA.evaluate((k) => {
        localStorage.clear();
        localStorage.setItem(
          k,
          JSON.stringify({
            completedModules: [],
            coreCompletedModules: [],
            completedSyntheses: [],
            discoveredLandmarks: [],
            activeDistrict: 'kitchen',
            timeOfDay: 'day',
            educatorUnlockAll: false,
            muted: false,
            xp: 0,
            hasStarted: true,
            rewardLedger: {},
            resetEpoch: 0,
          })
        );
      }, STORAGE_V2);
      await dA.reload({ waitUntil: 'domcontentloaded' });
      await dB.goto(BASE_URL, { waitUntil: 'domcontentloaded' });

      const barrier = await installCommitBarrier(dA, dB, 'A');
      await Promise.all([
        dA.getByRole('button', { name: /Scan nearby/i }).click(),
        dB.getByRole('button', { name: /Scan nearby/i }).click(),
      ]);
      await barrier.waitBothEnteredAndReleaseInOrder();

      await dA.getByText('+40 XP', { exact: true }).waitFor({ timeout: 5000 });
      await dB.getByText('Logged (+0 XP)', { exact: true }).waitFor({ timeout: 5000 });
      await dA.reload({ waitUntil: 'domcontentloaded' });
      await dB.reload({ waitUntil: 'domcontentloaded' });
      await dA.getByText('40 XP').waitFor({ timeout: 10000 });
      await dB.getByText('40 XP').waitFor({ timeout: 10000 });
      const diskDup = await dA.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_V2);
      assert.equal(diskDup.xp, 40);
      assert.deepEqual(diskDup.discoveredLandmarks, ['lm-espresso']);
      await ctxDup.close();
    }

    // Failed write + concurrent commit from other tab + Retry Save preserves BOTH
    {
      const ctxRetry = await browser.newContext();
      const sA = await ctxRetry.newPage();
      const sB = await ctxRetry.newPage();
      attachErrorListeners(sA, 'retry-A');
      attachErrorListeners(sB, 'retry-B');
      await sA.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await sA.evaluate(() => localStorage.clear());
      await sA.reload({ waitUntil: 'domcontentloaded' });
      await sA.locator('#title-start-game').click();
      await sA.getByRole('button', { name: /Fast travel to.*Conservatory/i }).click();
      await sB.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await sB.getByText('0 XP').waitFor({ timeout: 10000 });

      await sB.evaluate(() => {
        window.__origSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function () {
          throw new Error('QuotaExceededError: simulated full quota');
        };
      });
      await sB.getByRole('button', { name: /Scan nearby/i }).click();
      await sB.getByText('Save Failed (Pending Retry)').waitFor({ timeout: 5000 });
      const firstAlert = await sB.getByRole('alert').innerText();
      assert.ok(firstAlert.includes('could not be durably saved') && firstAlert.includes('QuotaExceededError'));
      await sB.getByRole('button', { name: 'Retry Save' }).click();
      await sB.getByText(/Retry save failed/i).waitFor({ timeout: 5000 });

      // Other tab commits Conservatory landmark (+40 XP) BEFORE retry recovers!
      await sA.getByRole('button', { name: /Scan nearby/i }).click();
      await sA.getByText('+40 XP', { exact: true }).waitFor({ timeout: 5000 });

      // Recover storage and click Retry Save -> must preserve BOTH lm-greenhouse & lm-espresso (80 XP)
      await sB.evaluate(() => {
        Storage.prototype.setItem = window.__origSetItem;
      });
      await sB.getByRole('button', { name: 'Retry Save' }).click();
      await sB.getByText('80 XP').waitFor({ timeout: 5000 });
      await sA.reload({ waitUntil: 'domcontentloaded' });
      await sB.reload({ waitUntil: 'domcontentloaded' });
      await sA.getByText('80 XP').waitFor({ timeout: 10000 });
      await sB.getByText('80 XP').waitFor({ timeout: 10000 });
      const recoveredDisk = await sA.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_V2);
      assert.equal(recoveredDisk.xp, 80);
      assert.ok(
        recoveredDisk.discoveredLandmarks.includes('lm-greenhouse') &&
          recoveredDisk.discoveredLandmarks.includes('lm-espresso')
      );
      await ctxRetry.close();
    }

    results.pr1_forcedInterleavingAndRetry = {
      ...interleavingOrders,
      duplicateRewardSingleAward: true,
      retrySavePreservedConcurrentTabProgress: true,
    };

    // =========================================================================
    // TEST 1A.3: PR #1 Two Overlapping Write Failures + Retry Save + Op During Retry
    // =========================================================================
    {
      const ctxDual = await browser.newContext();
      const pg = await ctxDual.newPage();
      attachErrorListeners(pg, 'dual-fail-retry');
      await pg.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await pg.evaluate(() => localStorage.clear());
      await pg.reload({ waitUntil: 'domcontentloaded' });
      await pg.locator('#title-start-game').click();
      await pg.getByText('0 XP').waitFor({ timeout: 5000 });

      const webLocksAvailable = await pg.evaluate(
        () => typeof navigator !== 'undefined' && typeof navigator.locks?.request === 'function'
      );
      assert.equal(webLocksAvailable, true, 'Web Locks must be available in PR #1 regression');

      await pg.evaluate(() => {
        window.__hookSlots = [];
        window.__hookResolvers = [];
        window.__SYNAPSE_COMMIT_HOOK__ = () =>
          new Promise((resolve) => {
            window.__hookSlots.push(Date.now());
            window.__hookResolvers.push(resolve);
          });
      });

      // Scan Harbor Espresso -> pauses in commit hook while unresolved
      await pg.getByRole('button', { name: /Scan nearby/i }).click();
      await pg.waitForFunction(() => window.__hookResolvers.length === 1, null, { timeout: 5000 });

      // Travel to Conservatory while Op 1 is unresolved & scan Glasshouse Roof
      await pg.getByRole('button', { name: /Fast travel to.*Conservatory/i }).click();
      await pg.getByRole('button', { name: /Scan nearby/i }).click();
      await pg.waitForFunction(() => window.__hookResolvers.length === 2, null, { timeout: 5000 });

      // Force QuotaExceededError on both writes and release both unresolved operations
      await pg.evaluate((kV2) => {
        window.__origSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key === kV2) {
            throw new DOMException('simulated quota', 'QuotaExceededError');
          }
          return window.__origSetItem.call(this, key, value);
        };
        const [r1, r2] = window.__hookResolvers;
        window.__hookResolvers = [];
        r1();
        r2();
      }, STORAGE_V2);

      await pg.getByRole('alert').getByText(/2 unsaved change\(s\) queued/i).waitFor({ timeout: 5000 });
      const alertWarningText = await pg.getByRole('alert').innerText();

      // Restore writes, click Retry Save, and reload -> BOTH landmarks + 80 XP must survive
      await pg.evaluate(() => {
        Storage.prototype.setItem = window.__origSetItem;
        window.__SYNAPSE_COMMIT_HOOK__ = undefined;
      });
      await pg.getByRole('button', { name: 'Retry Save' }).click();
      await pg.getByText('80 XP').waitFor({ timeout: 5000 });
      await pg.waitForFunction(() => !document.querySelector('[role="alert"]'), null, { timeout: 5000 });
      await pg.reload({ waitUntil: 'domcontentloaded' });
      await pg.getByText('80 XP').waitFor({ timeout: 10000 });
      const afterDualRecovery = await pg.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_V2);
      assert.equal(afterDualRecovery.xp, 80);
      assert.ok(
        afterDualRecovery.discoveredLandmarks.includes('lm-espresso') &&
          afterDualRecovery.discoveredLandmarks.includes('lm-greenhouse'),
        `Expected both landmarks after dual failure recovery, got: ${JSON.stringify(afterDualRecovery.discoveredLandmarks)}`
      );

      // Replay scan must award +0 XP and keep exactly 80 XP
      await pg.getByRole('button', { name: /Scan nearby/i }).click();
      await pg.getByText('Logged (+0 XP)').waitFor({ timeout: 3000 });
      await pg.getByText('80 XP').waitFor({ timeout: 3000 });

      // Cover a new operation arriving while Retry Save is in progress:
      // Fail Clinic scan -> restore writes -> pause Retry Save in hook -> trigger Foundry scan -> release both -> 160 XP!
      await pg.getByRole('button', { name: /Fast travel to.*Clinic/i }).click();
      await pg.evaluate((kV2) => {
        window.__origSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key === kV2) throw new DOMException('simulated quota', 'QuotaExceededError');
          return window.__origSetItem.call(this, key, value);
        };
      }, STORAGE_V2);
      await pg.getByRole('button', { name: /Scan nearby/i }).click();
      await pg.getByRole('alert').getByText(/1 unsaved change\(s\) queued/i).waitFor({ timeout: 5000 });

      await pg.evaluate(() => {
        Storage.prototype.setItem = window.__origSetItem;
        window.__retryHookResolve = null;
        window.__retryHookEntered = false;
        window.__SYNAPSE_COMMIT_HOOK__ = () => {
          window.__SYNAPSE_COMMIT_HOOK__ = undefined;
          window.__retryHookEntered = true;
          return new Promise((resolve) => {
            window.__retryHookResolve = resolve;
          });
        };
      });

      await pg.getByRole('button', { name: 'Retry Save' }).click();
      await pg.waitForFunction(() => window.__retryHookEntered === true, null, { timeout: 5000 });

      // While Retry Save is in progress, travel to Foundry and scan Drydock!
      await pg.getByRole('button', { name: /Fast travel to.*Foundry/i }).click();
      await pg.getByRole('button', { name: /Scan nearby/i }).click();
      await pg.evaluate(() => window.__retryHookResolve());

      await pg.getByText('160 XP').waitFor({ timeout: 10000 });
      await pg.waitForFunction(() => !document.querySelector('[role="alert"]'), null, { timeout: 5000 });
      await pg.reload({ waitUntil: 'domcontentloaded' });
      await pg.getByText('160 XP').waitFor({ timeout: 10000 });
      const afterInFlightOp = await pg.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_V2);
      assert.equal(afterInFlightOp.xp, 160);
      assert.equal(afterInFlightOp.discoveredLandmarks.length, 4);
      assert.ok(afterInFlightOp.discoveredLandmarks.includes('lm-drydock'));

      results.pr1_dualFailureAndRetryInFlight = {
        webLocksAvailable,
        dualFailureAlert: alertWarningText,
        afterDualRecoveryXp: afterDualRecovery.xp,
        afterDualRecoveryLandmarks: afterDualRecovery.discoveredLandmarks,
        afterRetryInFlightOpXp: afterInFlightOp.xp,
        afterRetryInFlightLandmarks: afterInFlightOp.discoveredLandmarks,
      };
      await ctxDual.close();
    }

    // =========================================================================
    // TEST 1B: Overlapping current tabs, same-state distinct rewards, race, storage failure, tab-local Harbor
    // =========================================================================
    const ctx1 = await browser.newContext();
    const tabA = await ctx1.newPage();
    const tabB = await ctx1.newPage();
    attachErrorListeners(tabA, 'tabA');
    attachErrorListeners(tabB, 'tabB');

    await tabA.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await tabA.evaluate(() => localStorage.clear());
    await tabA.reload({ waitUntil: 'domcontentloaded' });
    await tabA.locator('#title-start-game').click();
    await tabA.getByText('0 XP').waitFor({ timeout: 10000 });

    await tabB.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await tabB.getByText('0 XP').waitFor({ timeout: 10000 });

    // Order 1 from identical starting state (both open at 0 XP):
    // Tab A prepares/completes B05 (+120 XP); Tab B scans Harbor landmark (+40 XP) -> 160 XP
    await tabA.locator('#hud-open-codex').click();
    await tabA.locator('#codex-search-input').fill('B05');
    await tabA.locator('#codex-launch-B05').click();
    await setRangeValue(tabA.locator('#lab-control-B05-tempC'), 40);
    await setRangeValue(tabA.locator('#lab-control-B05-pH'), 8.0);
    await tabA.getByRole('button', { name: /Mastery Check/i }).click();
    const b05A = tabA.getByRole('group', { name: /Answer choices for question/i });
    await b05A.nth(0).getByRole('button').nth(0).click();
    await b05A.nth(1).getByRole('button').nth(0).click();
    await b05A.nth(2).getByRole('button').nth(1).click();
    await b05A.nth(3).getByRole('button').nth(1).click();

    // Open B05 in Tab B BEFORE Tab A submits (for same-reward test after Order 1),
    // Wait: first test Tab B scanning landmark BEFORE Tab A submits vs AFTER:
    // Let Tab A submit B05 (+120), then Tab B (which still has in-memory 0 XP) scans Kitchen landmark (+40) -> 160 XP!
    await tabA.getByRole('button', { name: /Submit Answers & Complete Quest/i }).click();
    await tabA.getByText(/Full mastery unlocked! \(\+120 XP/i).waitFor({ timeout: 5000 });
    await tabB.getByRole('button', { name: /Scan nearby/i }).click();
    await tabB.getByText('160 XP').waitFor({ timeout: 5000 });

    // Now Order 2 (Tab B writes FIRST, Tab A writes SECOND):
    // Tab B fast-travels to Conservatory -> Tab A's HUD, avatar, and scanner MUST stay in Kitchen!
    await tabB.getByRole('button', { name: /Fast travel to.*Conservatory/i }).click();
    const tabAHudBefore = await tabA.locator('[data-world-layer]').innerText();
    const tabAAvatarDistrict = await tabA.locator('[data-avatar-district]').getAttribute('data-avatar-district');
    const tabBAvatarDistrict = await tabB.locator('[data-avatar-district]').getAttribute('data-avatar-district');
    assert.ok(tabAHudBefore.includes('Harbor Market & Kitchen'), 'Tab A HUD must remain on Kitchen when Tab B travels to Conservatory');
    assert.equal(tabAAvatarDistrict, 'kitchen', 'Tab A 3D avatar must remain on kitchen');
    assert.equal(tabBAvatarDistrict, 'conservatory', 'Tab B 3D avatar must move to conservatory');

    // Tab B scans Conservatory landmark (+40 -> 200 XP), THEN Tab A (still in Kitchen!) closes B05, fast-travels to Foundry, and scans Foundry (+40 -> 240 XP)
    await tabB.getByRole('button', { name: /Scan nearby/i }).click();
    await tabB.getByText('Geodesic Glasshouse Roof').waitFor({ timeout: 3000 }); // confirm Conservatory HUD + scanner match!
    await tabA.keyboard.press('Escape');
    await tabA.keyboard.press('Escape');
    // Before Tab A travels away from Kitchen, verify Tab A's scanner still scans Kitchen landmark (`+0 XP` Logged)
    await tabA.getByRole('button', { name: /Scan nearby/i }).click();
    await tabA.getByText('Harbor Espresso Machine').waitFor({ timeout: 3000 });
    await tabA.getByText('Logged (+0 XP)').waitFor({ timeout: 3000 });
    await tabA.getByRole('button', { name: /Fast travel to.*Foundry/i }).click();
    await tabA.getByRole('button', { name: /Scan nearby/i }).click();
    await tabA.getByText('240 XP').waitFor({ timeout: 5000 });

    await tabA.reload({ waitUntil: 'domcontentloaded' });
    await tabB.reload({ waitUntil: 'domcontentloaded' });
    await tabA.getByText('240 XP').waitFor({ timeout: 10000 });
    await tabB.getByText('240 XP').waitFor({ timeout: 10000 });

    // Confirm Tab A stays Kitchen & Tab B stays Conservatory across reload too (sessionStorage tab-local)
    assert.equal(await tabA.locator('[data-avatar-district]').getAttribute('data-avatar-district'), 'foundry');
    assert.equal(await tabB.locator('[data-avatar-district]').getAttribute('data-avatar-district'), 'conservatory');

    // Same-reward race between two open tabs: open B06 in BOTH tabs, submit in Tab A (+120 -> 360), then submit in Tab B (+0 XP replay)
    await tabA.locator('#hud-open-codex').click();
    await tabA.locator('#codex-search-input').fill('B06');
    await tabA.locator('#codex-launch-B06').click();
    await tabB.locator('#hud-open-codex').click();
    await tabB.locator('#codex-search-input').fill('B06');
    await tabB.locator('#codex-launch-B06').click();
    for (const pg of [tabA, tabB]) {
      await setRangeValue(pg.locator('#lab-control-B06-lampDistCm'), 10);
      await setRangeValue(pg.locator('#lab-control-B06-co2Pct'), 0.14);
      await setRangeValue(pg.locator('#lab-control-B06-tempC'), 28);
      await pg.getByRole('button', { name: /Mastery Check/i }).click();
      const gs = pg.getByRole('group', { name: /Answer choices for question/i });
      await gs.nth(0).getByRole('button').nth(0).click();
      await gs.nth(1).getByRole('button').nth(1).click();
      await gs.nth(2).getByRole('button').nth(1).click();
      await gs.nth(3).getByRole('button').nth(1).click();
    }
    await tabA.getByRole('button', { name: /Submit Answers & Complete Quest/i }).click();
    await tabA.getByText(/Full mastery unlocked! \(\+120 XP, durably saved\)/i).waitFor({ timeout: 5000 });
    await tabB.getByRole('button', { name: /Submit Answers & Complete Quest/i }).click();
    await tabB.getByText(/Already mastered — replay verified \(\+0 XP additional/i).waitFor({ timeout: 5000 });
    await tabB.keyboard.press('Escape');
    await tabB.keyboard.press('Escape');

    // Simulate storage write failure on Tab B -> scanning a landmark must show explicit role="alert" warning
    await tabB.evaluate(() => {
      Storage.prototype.setItem = function () {
        throw new Error('QuotaExceededError: simulated full quota');
      };
    });
    await tabB.getByRole('button', { name: /Fast travel to.*Clinic/i }).click();
    await tabB.getByRole('button', { name: /Scan nearby/i }).click();
    const alertText = await tabB.getByRole('alert').innerText();
    assert.ok(
      alertText.includes('durable save failed') || alertText.includes('could not be durably saved'),
      `Storage failure must surface explicit warning, got: ${alertText}`
    );

    await tabA.reload({ waitUntil: 'domcontentloaded' });
    const finalV2A = await tabA.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_V2);
    assert.equal(finalV2A.xp, 360, 'Clinic landmark write that failed must not falsely persist across reload');

    results.round1_1_overlappingAndLocal = {
      overlappingBothOrdersXp: 240,
      sameRewardRaceTotalXp: finalV2A.xp,
      tabLocalHarborVerified: true,
      storageFailureAlertReported: true,
    };
    await ctx1.close();

    // =========================================================================
    // TEST 2: C07 titration model, 12.2 ref, endpoint vs equivalence marked answer
    // =========================================================================
    const ctx2 = await browser.newContext();
    const page2 = await ctx2.newPage();
    attachErrorListeners(page2, 'c07');
    await page2.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page2.evaluate(() => localStorage.clear());
    await page2.reload({ waitUntil: 'domcontentloaded' });
    await page2.locator('#title-open-codex').click();
    await page2.locator('#codex-search-input').fill('C07');
    const c07CodexText = await page2.getByRole('dialog').innerText();
    assert.ok(c07CodexText.includes('12.2') && !c07CodexText.includes('12.3'), 'C07 must cite 0620 12.2 instead of 12.3');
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
    const c07Q1Text = await page2.getByRole('group', { name: /Answer choices for question 1/i }).innerText();
    assert.ok(
      c07Q1Text.includes('pH 7.00, colourless') && c07Q1Text.includes('pH 8.2–10.0'),
      'C07 Q1 marked answer must distinguish indicator endpoint from exact equivalence'
    );
    const submitDisabledAtEq = await page2.getByRole('button', { name: /Complete the 3D Experiment Target/i }).isDisabled();
    assert.equal(submitDisabledAtEq, true);

    await setRangeValue(burette, 25.5);
    const ph255 = await page2.getByText('11.00', { exact: true }).textContent();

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
      assert.ok(chartCoord);
      c07Endpoints[conc.toFixed(2)] = { meterPh, chartCoord };
    }
    results.finding2 = { ph245, ph250, indAt7, ph255, submitDisabledAtEq, c07Endpoints };
    await ctx2.close();

    // =========================================================================
    // TEST 3: B06 telemetry, 24 °C temperature effect & distinct 60/min ceiling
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
    await setRangeValue(page3.locator('#lab-control-B06-co2Pct'), 0.16);
    await setRangeValue(page3.locator('#lab-control-B06-tempC'), 24);
    await page3.getByText('53.7 /min', { exact: true }).waitFor({ timeout: 3000 });
    const limitAt24 = await page3.getByText('Temperature (24 °C < 28 °C opt.)', { exact: true }).textContent();
    await page3.getByText(/below the 60\.0 \/min model ceiling/i).waitFor({ timeout: 3000 });

    await setRangeValue(page3.locator('#lab-control-B06-tempC'), 28);
    await setRangeValue(page3.locator('#lab-control-B06-co2Pct'), 0.12);
    await page3.getByText('49.7 /min', { exact: true }).waitFor({ timeout: 3000 });
    const limitAt012 = await page3.getByText('CO₂ Concentration', { exact: true }).textContent();
    const coord012 = await page3.getByText('(10, 49.7)', { exact: true }).textContent();

    await setRangeValue(page3.locator('#lab-control-B06-co2Pct'), 0.16);
    await page3.getByText('60.0 /min', { exact: true }).waitFor({ timeout: 3000 });
    const limitAt016 = await page3.getByText('Model Saturated (60.0 /min ceiling)', { exact: true }).textContent();
    const coord016 = await page3.getByText('(10, 60)', { exact: true }).textContent();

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

    results.finding3 = { limitAt24, limitAt012, coord012, limitAt016, coord016, b06SubmitDisabled };
    await ctx3.close();

    // =========================================================================
    // TEST 4: Codex 0654 B6.1(7-8) vs 0610 6.1(5-6) + Shared Core path & zero Supplement credit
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
    const codexB06Text = await page4.getByRole('dialog').innerText();
    assert.ok(codexB06Text.includes('0610 Core · 0654 Supplement'), 'Codex must label B6.1(7-8) vs 6.1(5-6) qualification difference');
    await page4.locator('#codex-launch-B06').click();

    await setRangeValue(page4.locator('#lab-control-B06-lampDistCm'), 10);
    await setRangeValue(page4.locator('#lab-control-B06-co2Pct'), 0.12);
    await setRangeValue(page4.locator('#lab-control-B06-tempC'), 28);
    await page4.getByRole('button', { name: /Mastery Check/i }).click();

    const coreQuizContainerText = await page4.getByRole('dialog').innerText();
    assert.ok(!coreQuizContainerText.includes('6CO₂ + 6H₂O'), 'Shared Core quiz must NOT show Supplement balanced equation');
    assert.ok(!coreQuizContainerText.toLowerCase().includes('nitrate ions'), 'Shared Core quiz must NOT test 0654-Supplement nitrate item');
    const coreQuestionCount = await page4.getByRole('group', { name: /Answer choices for question/i }).count();
    assert.equal(coreQuestionCount, 2);

    const qs4 = page4.getByRole('group', { name: /Answer choices for question/i });
    await qs4.nth(0).getByRole('button').nth(0).click();
    await qs4.nth(1).getByRole('button').nth(1).click();
    await page4.getByRole('button', { name: /Submit Answers & Complete Quest/i }).click();
    await page4.getByText(/Core Completed! \(\+80 XP · No Supplement Credit\)/i).waitFor({ timeout: 5000 });
    const coreSave = await page4.evaluate((k2) => JSON.parse(localStorage.getItem(k2)), STORAGE_V2);
    assert.deepEqual(coreSave.completedModules, []);
    assert.deepEqual(coreSave.coreCompletedModules, ['B06']);
    assert.equal(coreSave.xp, 80);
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

    await tabUntil(page5, '(el) => el.id === "title-open-codex"', null, 10, true);
    await page5.keyboard.press('Enter');
    await page5.getByRole('dialog', { name: /Module Catalogue/i }).waitFor({ timeout: 5000 });
    await page5.keyboard.press('Escape');
    assert.equal(await page5.evaluate(() => document.activeElement?.id), 'title-open-codex');

    await page5.keyboard.press('Enter');
    await page5.keyboard.type('Kettle');
    await tabUntil(page5, '(el) => el.id === "codex-launch-C07"', null, 30);
    await page5.keyboard.press('Enter');
    await page5.getByRole('dialog', { name: /Kettle Descaling & Precision Titration/i }).waitFor({ timeout: 5000 });

    await tabUntil(page5, '(el) => el.id === "lab-control-C07-naohVol"', null, 25);
    await page5.keyboard.press('ArrowRight');
    assert.equal(await page5.locator('#lab-control-C07-naohVol').inputValue(), '5.5');
    await page5.keyboard.press('Escape');
    assert.equal(await page5.evaluate(() => document.activeElement?.id), 'codex-launch-C07');

    await page5.keyboard.press('Enter');
    await tabUntil(page5, '(el) => el.id === "lab-control-C07-naohVol"', null, 25);
    for (let s = 0; s < 40; s++) await page5.keyboard.press('ArrowRight');
    await tabUntil(page5, '(el) => el.id === "lab-control-C07-fineDropCm3"', null, 10);
    await page5.keyboard.press('ArrowRight');
    await page5.getByText('Pale Pink Endpoint ✓').waitFor({ timeout: 3000 });

    await tabUntil(page5, '(el) => el.textContent && el.textContent.includes("Mastery Check")', null, 15);
    await page5.keyboard.press('Enter');
    for (const ansText of [
      'Exact equivalence is neutral (pH 7.00, colourless)',
      'Add excess CuO to warm H₂SO₄(aq)',
      'Proton (H⁺) donors; H⁺(aq) + OH⁻(aq) → H₂O(l)',
      'Al₂O₃; Ba(NO₃)₂(aq) + Na₂SO₄(aq)',
    ]) {
      await tabUntil(page5, '(el, txt) => el.textContent && el.textContent.includes(txt)', ansText, 18);
      await page5.keyboard.press('Enter');
    }
    await tabUntil(page5, '(el) => el.textContent && el.textContent.includes("Submit Answers")', null, 10);
    await page5.keyboard.press('Enter');
    await page5.getByText(/Full mastery unlocked! \(\+120 XP, durably saved\)/i).waitFor({ timeout: 5000 });
    await page5.keyboard.press('Escape');
    assert.equal(await page5.evaluate(() => document.activeElement?.id), 'codex-launch-C07');
    await page5.keyboard.press('Escape');
    assert.equal(await page5.evaluate(() => document.activeElement?.id), 'hud-open-codex');

    await page5.keyboard.press('n');
    await page5.getByRole('dialog', { name: /3D Synapse Nexus/i }).waitFor({ timeout: 5000 });
    await page5.locator('#nexus-node-select').selectOption('P04');
    await page5.getByRole('button', { name: /Open 3D Lab: Bike Tyre Sun-Burst/i }).click();
    await page5.getByText('100 kPa').waitFor({ timeout: 3000 });
    await setRangeValue(page5.locator('#lab-control-P04-volumeL'), 2.25);
    await page5.getByText('200 kPa').waitFor({ timeout: 3000 });
    await page5.keyboard.press('Escape');
    await page5.keyboard.press('Escape');

    await page5.getByRole('button', { name: /Enable Educator Mode/i }).click();
    await tabUntil(page5, '(el) => el.textContent && el.textContent.includes("Zero-Waste Artisan Espresso")', null, 40);
    await page5.keyboard.press('Enter');
    await page5.getByRole('dialog', { name: /Zero-Waste Artisan Espresso/i }).waitFor({ timeout: 5000 });
    for (const modCode of ['B05', 'C07', 'P05']) {
      await tabUntil(page5, '(el, code) => el.textContent && el.textContent.includes(code)', modCode, 15);
      await page5.keyboard.press('Enter');
    }
    await tabUntil(page5, '(el) => el.textContent && el.textContent.includes("Engage Coupled")', null, 15);
    await page5.keyboard.press('Enter');
    assert.equal(await page5.evaluate(() => document.activeElement?.id), 'crisis-control-SYN-K1-washTempC');
    for (let i = 0; i < 14; i++) await page5.keyboard.press('ArrowLeft');
    await page5.keyboard.press('Tab');
    for (let i = 0; i < 7; i++) await page5.keyboard.press('ArrowRight');
    await page5.keyboard.press('Tab');
    for (let i = 0; i < 7; i++) await page5.keyboard.press('ArrowRight');
    await page5.getByText(/Town Crisis Stabilised!/i).waitFor({ timeout: 3000 });
    await tabUntil(page5, '(el) => el.textContent && el.textContent.includes("Resolve Town Crisis")', null, 10);
    await page5.keyboard.press('Enter');
    await page5.getByRole('button', { name: 'Done' }).waitFor({ timeout: 5000 });
    await tabUntil(page5, '(el) => el.textContent && el.textContent.trim() === "Done"', null, 10);
    await page5.keyboard.press('Enter');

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
      realKeyboardC07Passed: true,
      realKeyboardSynK1Passed: true,
      mobileC07OverflowPx: mobileC07Overflow,
      p04Verified: '100 kPa @ 4.50L & 200 kPa @ 2.25L (20 °C)',
    };
    await ctx5.close();

    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
    console.log('ALL_ROUND_1_1_CHECKS_PASSED:', JSON.stringify(results, null, 2));
    if (consoleErrors.length > 0) {
      console.warn('CONSOLE_WARNINGS_OR_ERRORS:', consoleErrors);
    }
  } finally {
    await browser.close();
  }
}

runTests().catch((err) => {
  console.error('ROUND_1_1_BROWSER_SUITE_FAILED:', err);
  process.exit(1);
});
