import { existsSync } from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";

const authFile = path.join(process.cwd(), ".auth", "google-session.json");
const appUrl = "https://acc.zygarden.gg/";

test.use({ channel: "chrome" });

test("Login with auth file", async ({ browser }) => {
    test.skip(
        !existsSync(authFile),
        `Missing auth file at ${authFile}. Run: npm run test:zygarden:auth`
    );

    const context = await browser.newContext({ storageState: authFile });
    const page = await context.newPage();

    await page.goto(appUrl);
    await expect(page.getByRole("link", { name: /log in/i })).not.toBeVisible();
    console.log("Logged in successfully.");

    await context.close();
});
