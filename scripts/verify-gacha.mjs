import { chromium } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";

const base = process.env.GACHA_URL ?? "http://localhost:4173/";
const output = path.resolve(process.env.GACHA_OUTPUT ?? "references/analysis/comparison");
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
page.on("pageerror", error => errors.push(error.message));

try {
  await page.goto(base, { waitUntil: "networkidle" });
  await page.reload({ waitUntil: "networkidle" });
  await page.screenshot({ path: `${output}/playwright-initial.png`, fullPage: true });
  await page.locator("#coinButton").waitFor({ state: "visible" });
  await page.waitForFunction(() => document.body.dataset.phase === "idle");
  await page.locator("#coinButton").click();
  await page.waitForTimeout(420);
  await page.screenshot({ path: `${output}/playwright-gray-charge.png`, fullPage: true });
  await page.waitForFunction(() => document.body.dataset.phase === "coin", null, { timeout: 10000 });
  await page.screenshot({ path: `${output}/playwright-coin.png`, fullPage: true });

  const coin = page.locator("#coinToken");
  const box = await coin.boundingBox();
  if (!box) throw new Error("coin token did not become visible");
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX, startY - 48, { steps: 5 });
  if (await page.evaluate(() => window.getSelection()?.toString())) {
    throw new Error("The swipe selected text");
  }
  await page.mouse.up();
  await page.waitForFunction(() => document.body.dataset.phase === "throwing");
  const webgl = await page.locator(".coin-flight-webgl canvas").evaluate(canvas => ({
    width: canvas.width,
    height: canvas.height,
    context: Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl")),
  }));
  assert.ok(webgl.width > 0 && webgl.height > 0 && webgl.context, "3D coin canvas did not create a WebGL context");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${output}/playwright-flight-300ms.png`, fullPage: true });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${output}/playwright-flight-1000ms.png`, fullPage: true });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${output}/playwright-flight-1900ms.png`, fullPage: true });
  await page.waitForFunction(() => ["ready", "turning", "drawing", "ejecting", "reveal", "result"].includes(document.body.dataset.phase), null, { timeout: 6000 });
  await page.screenshot({ path: `${output}/playwright-after-insert.png`, fullPage: true });
  await page.locator("#resultDialog[open]").waitFor({ state: "visible", timeout: 30000 });
  await page.screenshot({ path: `${output}/playwright-result.png`, fullPage: true });
  await fs.writeFile(`${output}/playwright-console-errors.json`, JSON.stringify(errors, null, 2));
  assert.deepEqual(errors, [], `Browser reported errors:\n${errors.join("\n")}`);
} finally {
  await browser.close();
}
