// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
const fs = require('node:fs'), path = require('node:path'), net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
const source = path.resolve(__dirname, '..'), install = 'D:\\VexflowIDE';
const profile = path.join(install, 'qa-launcher-' + Date.now());
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function run() {
  const tests = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'qa-launcher.ps1')], { encoding: 'utf8', windowsHide: true });
  assert.equal(tests.status, 0, tests.stderr || tests.stdout);
  const paths = JSON.parse(tests.stdout.replace(/^\uFEFF/, ''));
  const desktop = path.join(paths.desktop, 'Vexflow IDE.exe');
  fs.mkdirSync(path.join(profile, 'User'), { recursive: true });
  const fixture = path.join(profile, 'Projeto C# com espaços');
  fs.mkdirSync(fixture);
  fs.writeFileSync(path.join(fixture, 'Program.cs'), 'System.Console.WriteLine("LAUNCHER-TEST");');
  fs.writeFileSync(path.join(fixture, 'LauncherTest.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>');
  const settings = JSON.parse(fs.readFileSync(path.join(install, 'profile/User/settings.json'), 'utf8').replace(/^\uFEFF/, ''));
  fs.writeFileSync(path.join(profile, 'User/settings.json'), JSON.stringify({ ...settings, 'window.restoreWindows': 'none' }));
  const diagnostic = path.join(profile, 'diagnostic.json');
  const diagnose = spawnSync(desktop, ['--vexflow-diagnose', diagnostic, fixture], { windowsHide: true, encoding: 'utf8', timeout: 10000 });
  assert.equal(diagnose.status, 0, diagnose.error?.message || diagnose.stderr);
  const resolved = JSON.parse(fs.readFileSync(diagnostic, 'utf8'));
  assert.equal(resolved.Valid, true);
  assert.equal(resolved.Executable, path.join(install, 'app/Vexflow.exe'));
  assert.ok(resolved.Arguments.includes('"' + fixture + '"'));
  const portServer = net.createServer();
  await new Promise(resolve => portServer.listen(0, '127.0.0.1', resolve));
  const port = portServer.address().port;
  await new Promise(resolve => portServer.close(resolve));
  const launched = spawn(desktop, ['--user-data-dir', profile, '--remote-debugging-port=' + port, '--new-window', '--skip-welcome', '--skip-release-notes', fixture], { windowsHide: true });
  await new Promise((resolve, reject) => { launched.once('error', reject); launched.once('exit', code => code === 0 ? resolve() : reject(new Error('Launcher exit ' + code))); });
  let browser, page, surface;
  try {
    const connectionDeadline = Date.now() + 150000;
    while (Date.now() < connectionDeadline) {
      try { browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 10000 }); break; } catch { await delay(500); }
    }
    assert.ok(browser, 'Desktop launcher must open a real Electron app');
    // Cold starts can spend over a minute activating the C# extension.
    const deadline = Date.now() + 180000;
    while (Date.now() < deadline) {
      for (const context of browser.contexts()) for (const candidate of context.pages()) {
        if (!candidate.url().includes('workbench')) continue;
        page = candidate;
        for (const frame of candidate.frames()) {
          try { if (await frame.evaluate(() => typeof window.vexflowState === 'function' && window.vexflowState().discovery?.sourceFiles === 1)) { surface = frame; break; } } catch {}
        }
      }
      if (surface) break;
      await delay(500);
    }
    if (!surface && page) await page.screenshot({path:path.join(source, 'qa-launcher-failure.png')}).catch(()=>{});
    assert.ok(surface, 'Desktop icon must reach the actual C# city');
    const state = await surface.evaluate(() => window.vexflowState());
    assert.equal(state.running, false, 'Launcher test must never execute a C# application');
    assert.ok(state.city.buildings.some(b=>b.path==='Program.cs')); assert.ok(state.city.buildings.some(b=>b.path==='LauncherTest.csproj'));
    await page.bringToFront();
    await surface.locator('#menuToggle').click();
    await surface.locator('#menu .creator-credit').waitFor({ state: 'visible' });
    const credit = await surface.locator('#menu .creator-credit').innerText();
    assert.match(credit,/Victor Pereira/);
    assert.match(credit,/@VictorPereiraVx/);
    await surface.locator('#menuToggle').click();
    const report = { passed: true, credit, pathChecks: paths.checks, desktop, resolved,
      realDesktopLaunch: true, privateProfile: profile, projectWithSpaces: true,
      cityBuildings: state.city.buildings.length, executedProject: false, title: await page.title() };
    fs.writeFileSync(path.join(source, 'qa-launcher-report.json'), JSON.stringify(report, null, 2));
    await page.screenshot({ path: path.join(source, 'qa-launcher.png') });
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (browser) {
      // This endpoint belongs only to the fresh QA profile; existing user windows are untouched.
      try { const session = await browser.newBrowserCDPSession(); await session.send('Browser.close'); } catch {}
      await browser.close();
    }
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
