import { expect, test } from "@playwright/test";

test("keep today's page, see it in the archive tomorrow, delete it", async ({ page }) => {
  await page.goto("/");
  const question = page.locator("#promptText");
  await expect(question).not.toHaveText(/Finding today/);

  // Empty answer means it was written on paper.
  const save = page.getByRole("button", { name: "I wrote it on paper" });
  await expect(save).toBeVisible();

  await page.getByLabel("Your answer").fill("The light came in sideways around five.");
  await page.getByRole("button", { name: "Keep this page" }).click();
  await expect(page.locator("#keptBody")).toHaveText("The light came in sideways around five.");
  await expect(page.locator("#streakText")).toHaveText("1 page kept");

  // Edit today's page.
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Your answer").fill("Edited answer.");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("#keptBody")).toHaveText("Edited answer.");

  // Move the entry to yesterday: it should leave today's page for the archive.
  await page.evaluate(() => {
    const entries = JSON.parse(localStorage.getItem("dayByDay.entries.v1"));
    entries[0].date = new Date(Date.now() - 86_400_000).toISOString();
    localStorage.setItem("dayByDay.entries.v1", JSON.stringify(entries));
  });
  await page.reload();
  await expect(page.getByRole("button", { name: "I wrote it on paper" })).toBeVisible();
  const entry = page.locator(".entry").first();
  await expect(entry).toContainText("Edited answer.");
  await expect(page.locator("a.day.is-kept")).toHaveCount(1);

  // Delete goes through the confirm dialog.
  await entry.locator(".entry-question").click();
  await entry.getByRole("button", { name: /Delete page from/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Delete page" }).click();
  await expect(page.locator(".entry")).toHaveCount(0);
  await expect(page.locator(".archive-empty")).toBeVisible();
});

test("works with no network requests beyond the app itself", async ({ page }) => {
  const external = [];
  page.on("request", (request) => {
    if (!request.url().startsWith("http://127.0.0.1")) external.push(request.url());
  });
  await page.goto("/");
  await expect(page.locator("#promptText")).not.toHaveText(/Finding today/);
  expect(external).toEqual([]);
});
