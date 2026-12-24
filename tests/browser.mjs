import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ["--no-sandbox"],
});
const p = await browser.newPage({ viewport: { width: 1380, height: 880 } });
p.setDefaultTimeout(7000);
p.on("pageerror", console.error);
const click = (t) => p.getByText(t, { exact: true }).first().click();
const title = (t) => p.getByTitle(t, { exact: true }).click();
const assertFit = async () =>
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
try {
  await p.goto(process.env.URL || "http://localhost:8090");
  await p.waitForSelector("h1");
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: "/tmp/home.png" });
  await p.setViewportSize({ width: 390, height: 844 });
  await assertFit();
  await p.screenshot({ path: "/tmp/mobile.png" });
  await click("A morning in Agra");
  await p.waitForSelector("video");
  await assertFit();
  await p.setViewportSize({ width: 1350, height: 880 });
  await title("Next");
  await p.locator(".subtitle").getByText("ताज", { exact: true }).click();
  await p.waitForFunction(() =>
    document.querySelector(".dialog")?.innerText.includes("Taj"),
  );
  await click("Save word");
  await click("Flashcards");
  await click("Show answer");
  await click("Good");
  await click("Watch");
  await p.waitForTimeout(400);
  assert((await p.locator("video").evaluate((v) => v.currentTime)) >= 3);
  await p.getByLabel("Practice", { exact: true }).selectOption("Auto pause");
  await p.locator("video").evaluate(async (v) => {
    v.currentTime = 5.4;
    await v.play();
  });
  await p.waitForTimeout(800);
  assert(await p.locator("video").evaluate((v) => v.paused));
  await title("Play or pause");
  await p.waitForTimeout(400);
  assert(await p.locator("video").evaluate((v) => v.currentTime > 5.82));
  await p.getByLabel("Practice", { exact: true }).selectOption("Continuous");
  for (const mode of ["Beginner", "Advanced", "Immersion", "Intermediate"])
    await p.getByLabel("Learning mode").selectOption(mode);
  await click("Home");
  await click("Switch theme");
  assert(await p.locator("html.dark").count());
  await p.locator("input[type=file]").first().setInputFiles("public/0.mp4");
  await p.waitForSelector("video");
  for (const [name, text] of [
    ["a.srt", "1\n00:00:00,000 --> 00:00:03,000\nनमस्ते"],
    ["b.vtt", "WEBVTT\n\n00:00.000 --> 00:03.000\nसमझ"],
  ]) {
    await p
      .locator("input[type=file]")
      .last()
      .setInputFiles({
        name,
        mimeType: "text/plain",
        buffer: Buffer.from(text),
      });
    await p
      .locator(".subtitle .token")
      .getByText(text.split("\n").pop(), { exact: true })
      .waitFor();
  }
  await click("Home");
  await p.getByLabel("YouTube URL").fill("https://youtu.be/M7lc1UVf-VE");
  await click("Load Video");
  await p.getByText(/No authorized YouTube/).waitFor();
  await p.waitForTimeout(3500);
  assert.match(await p.locator("iframe").getAttribute("src"), /M7lc1UVf-VE/);
  console.log("Official embed URL and caption fallback passed");
  await click("Vocabulary");
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await p.context().setOffline(true);
  await p.reload();
  await click("Vocabulary");
  await p.waitForSelector(".entry");
  console.log("Offline vocabulary passed");
} finally {
  await browser.close();
}
