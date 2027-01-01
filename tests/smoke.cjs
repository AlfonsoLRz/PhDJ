const { chromium } = require("../frontend/node_modules/playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "msedge" });
  try {
    const p = await b.newPage({
      viewport: { width: 1024, height: 768 },
      hasTouch: true,
    });
    p.setDefaultTimeout(5000);
    p.on("pageerror", console.error);
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 150));
    });
    const base = "http://127.0.0.1:5180";
    await p.goto(base);
    await p.locator("main[data-online=true]").waitFor();
    console.log("apps", await p.locator(".rail .app").count());
    for (const width of [1024, 1180, 820, 768]) {
      await p.setViewportSize({ width, height: 768 });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await p.getByLabel("Pin an app").tap();
    const first = p.locator("aside .list button").first();
    const old = await first.locator("small").innerText();
    await first.tap();
    await first.getByText(old === "Add" ? "Pinned" : "Add").waitFor();
    await first.tap();
    await first.getByText(old).waitFor();
    await p.getByPlaceholder("Search Start menu").fill("explorer");
    await p.locator("[aria-label=Close]").tap();
    await p.getByLabel('Menu').tap();
    await p.getByRole('menuitem',{name:'Connected devices'}).tap();
    await p.getByRole('button',{name:'Pair device'}).tap();
    await p.getByText(/Local mode|Valid for two minutes/).waitFor();
    await p.locator("[aria-label=Close]").tap();
    const volume = (await (await p.request.get(base + "/api/state")).json())
      .volume;
    if (volume >= 0 && process.env.DECK_AUDIO_TEST) {
      const slider = p.locator("input[type=range]");
      const set = async (n) => {
        await slider.fill(String(n));
        await slider.dispatchEvent("keyup", { key: "Enter" });
        await p.waitForTimeout(1200);
        assert.equal(
          (await (await p.request.get(base + "/api/state")).json()).volume,
          n,
        );
      };
      try {
        await set(volume === 100 ? 99 : volume + 1);
      } finally {
        await set(Number(process.env.DECK_RESTORE || volume));
      }
    }
    assert.equal(
      (await p.request.get("http://127.0.0.1:5182/api/state")).status(),
      403,
    );
    assert.equal(
      (
        await p.request.post(base + "/admin/code", {
          headers: { Origin: "https://invalid.example" },
        })
      ).status(),
      403,
    );
    console.log("passed");
  } finally {
    await b.close();
  }
})();
