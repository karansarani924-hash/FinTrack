import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
  page.setDefaultTimeout(60000);
  const root = "http://localhost:3000";
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(root);
  await page.getByText("Explore fictional demo").click();
  await page.getByText("Total balance").waitFor();
  await page.goto(root + "/reports");
  const panel = page.getByRole("article", { name: "Spending comparison" });
  await panel.waitFor();
  const total = panel.locator('[aria-live] h3');
  const initial = await total.innerText();
  const sliders = panel.getByRole("slider");
  const writes = [];
  page.on("request", request => {
    if (request.url().includes("/api/v1/") && request.method() !== "GET")
      writes.push(request.url());
  });
  for (const index of [0, 1]) {
    const slider = sliders.nth(index);
    for (let step = 0; step < 4; step++) await slider.press("ArrowRight");
    assert.equal(await slider.inputValue(), "20");
  }
  assert.notEqual(await total.innerText(), initial);
  if (process.argv.includes("--capture"))
    await panel.screenshot({ path: "../docs/scenario.png", animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await panel.getByText(/Show all/).click();
  assert.ok(await sliders.count() > 4);
  assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
  await panel.getByText("Reset scenario").click();
  assert.equal(await total.innerText(), initial);
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
  console.log("Scenario passed at desktop and mobile widths");
} finally {
  await browser.close();
}
