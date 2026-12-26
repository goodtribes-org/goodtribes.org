import { test, expect as baseExpect, type Page } from "@playwright/test";
import { NO_CREDITS as F } from "./no-credits.setup";

// A project always works, also when its AI credits are used up (AI-motorns
// plan steg 12, #524, riktlinje 6). The lead of a published project with a
// balance of 0 (made by no-credits.setup.ts) walks through what a team does
// every day: the project page, the timeline, the board with a new card, a
// post in the discussion, the presentation, and the public page.

test.skip(!process.env.DATABASE_URL, "needs the e2e database (no-credits.setup.ts)");

const P = `/sv/projects/${F.slug}`;

// CI's dev server compiles each page on its first visit, so give it time.
const expect = baseExpect.configure({ timeout: 30_000 });
test.setTimeout(180_000);

// Every page error fails the test: a page that breaks without credits is the bug.
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test.describe("signed in as the lead", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: "authjs.session-token", value: F.sessionToken, url: baseURL ?? "http://localhost:3000" }]);
  });

  test("the project page, the timeline and the Idé phase open", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(P);
    await expect(page.getByRole("heading", { level: 1, name: F.title })).toBeVisible();
    await page.goto(`${P}/tidslinje`);
    await expect(page.getByRole("heading", { level: 1, name: "Tidslinje" })).toBeVisible();
    await page.goto(`${P}/ide`);
    // The Idé page shows one step at a time: once it has hydrated, PhaseSteps
    // hides the overview with the h1 (#543), so wait for the page itself and
    // its first step instead of the heading.
    await expect(page.locator("[data-phase-page]")).toBeVisible({ timeout: 90_000 });
    await expect(page.locator("[data-phase-page] > [data-step]:visible").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("a new card lands on the board", async ({ page }) => {
    const errors = watchErrors(page);
    const title = `Ring biblioteket ${Date.now()}`;
    await page.goto(`${P}/tasks`);
    await page.getByRole("button", { name: /Lägg till uppgift/ }).click();
    await page.getByRole("textbox", { name: "Vad behöver bli gjort?" }).fill(title);
    await page.getByRole("button", { name: "Lägg till uppgiften" }).click();
    await expect(page.getByRole("heading", { name: "Uppgiften är tillagd" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByText(title).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("a post lands in the discussion", async ({ page }) => {
    const errors = watchErrors(page);
    const text = `Vem har kontakt med biblioteket? ${Date.now()}`;
    await page.goto(`/sv/messages/${F.channelId}?nytt=1`);
    await page.getByLabel("Vad vill du ta upp?").fill(text);
    await page.getByRole("button", { name: "Lägg ut i forumet" }).click();
    await page.waitForURL(/[?&]m=/);
    await expect(page.getByText(text).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("the presentation opens", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`${P}/presentation`);
    await expect(page.getByRole("heading", { level: 1, name: F.title })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("the settings say the credits are used up, calmly", async ({ page }) => {
    await page.goto(`${P}/edit`);
    await expect(page.getByText(/Krediter: 0 kvar/)).toBeVisible();
  });
});

test("the public page opens for a visitor", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(P);
  await expect(page.getByRole("heading", { level: 1, name: F.title })).toBeVisible();
  expect(errors).toEqual([]);
});
