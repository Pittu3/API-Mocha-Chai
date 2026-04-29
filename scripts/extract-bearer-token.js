const fs = require("fs");
const path = require("path");
const readline = require("readline");
const dotenv = require("dotenv");
const { chromium } = require("playwright");

dotenv.config();

const DEFAULT_TARGET_URL =
    "https://acc.zygarden.gg/tournaments/player/019c6949-2a8b-4060-b65b-e38d2ce23447/tournament/019d6c9f-3cad-4844-acc1-5540aa6cc283";

const config = {
    targetUrl: process.env.TOKEN_CAPTURE_URL || DEFAULT_TARGET_URL,
    endpointKeyword: (process.env.TOKEN_ENDPOINT_KEYWORD || "teams").toLowerCase(),
    timeoutMs: Number(process.env.TOKEN_CAPTURE_TIMEOUT_MS || 120000),
    headless: process.env.TOKEN_CAPTURE_HEADLESS === "true",
    saveToEnv: process.env.TOKEN_SAVE_TO_ENV !== "false",
    outputFile: process.env.TOKEN_OUTPUT_FILE || "",
    envPath: path.resolve(process.cwd(), ".env"),
    browserChannel: process.env.TOKEN_BROWSER_CHANNEL || "chrome",
    storageStatePath:
        process.env.TOKEN_STORAGE_STATE ||
        path.resolve(process.cwd(), ".auth", "google-session.json"),
    login: {
        mode: (process.env.LOGIN_MODE || "manual").toLowerCase(),
        username: process.env.LOGIN_USERNAME || "",
        password: process.env.LOGIN_PASSWORD || "",
        usernameSelector:
            process.env.LOGIN_USERNAME_SELECTOR ||
            "input[name='email'], input[type='email'], input[name='username']",
        passwordSelector:
            process.env.LOGIN_PASSWORD_SELECTOR || "input[type='password']",
        submitSelector:
            process.env.LOGIN_SUBMIT_SELECTOR ||
            "button[type='submit'], button:has-text('Sign in'), button:has-text('Log in')",
        successSelector: process.env.LOGIN_SUCCESS_SELECTOR || "",
    },
};

function askForEnter(message) {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    return new Promise((resolve) => {
        rl.question(message, () => {
            rl.close();
            resolve();
        });
    });
}

function extractBearerToken(authorizationHeader) {
    if (!authorizationHeader) {
        return null;
    }

    const match = /^Bearer\s+(.+)$/i.exec(authorizationHeader.trim());
    return match ? match[1] : null;
}

function maskToken(token) {
    if (!token) {
        return "";
    }

    if (token.length <= 16) {
        return token;
    }

    return `${token.slice(0, 8)}...${token.slice(-8)}`;
}

function upsertEnvValue(filePath, key, value) {
    let content = "";

    if (fs.existsSync(filePath)) {
        content = fs.readFileSync(filePath, "utf8");
    }

    const lines = content ? content.split(/\r?\n/) : [];
    const nextLine = `${key}=${value}`;
    let replaced = false;

    const updatedLines = lines.map((line) => {
        if (!line.startsWith(`${key}=`)) {
            return line;
        }

        replaced = true;
        return nextLine;
    });

    if (!replaced) {
        updatedLines.push(nextLine);
    }

    const normalized = updatedLines.join("\n").replace(/\n{3,}/g, "\n\n");
    fs.writeFileSync(filePath, `${normalized}\n`, "utf8");
}

async function loginIfRequired(page) {
    const {
        mode,
        username,
        password,
        usernameSelector,
        passwordSelector,
        submitSelector,
        successSelector,
    } = config.login;

    if (mode === "none") {
        return;
    }

    if (mode === "manual" || mode === "google") {
        console.log("Complete login in the opened browser window.");
        await askForEnter("Press Enter after login is complete...");
        await page.waitForLoadState("networkidle", { timeout: config.timeoutMs }).catch(() => {});
        return;
    }

    if (!username || !password) {
        throw new Error(
            "LOGIN_MODE=form requires LOGIN_USERNAME and LOGIN_PASSWORD in .env."
        );
    }

    const usernameField = page.locator(usernameSelector).first();
    const passwordField = page.locator(passwordSelector).first();

    const usernameVisible = await usernameField.isVisible().catch(() => false);
    const passwordVisible = await passwordField.isVisible().catch(() => false);

    if (!usernameVisible || !passwordVisible) {
        return;
    }

    await usernameField.fill(username);
    await passwordField.fill(password);

    const submitButton = page.locator(submitSelector).first();
    const submitVisible = await submitButton.isVisible().catch(() => false);

    if (!submitVisible) {
        throw new Error(
            "Login submit element was not found. Provide LOGIN_SUBMIT_SELECTOR in .env."
        );
    }

    await Promise.all([
        page.waitForLoadState("networkidle", { timeout: config.timeoutMs }).catch(() => {}),
        submitButton.click(),
    ]);

    if (successSelector) {
        await page.waitForSelector(successSelector, { timeout: config.timeoutMs });
    }
}

async function getActivePage(context, preferredPage) {
    if (preferredPage && !preferredPage.isClosed()) {
        return preferredPage;
    }

    const openPage = context.pages().find((existingPage) => !existingPage.isClosed());
    if (openPage) {
        return openPage;
    }

    return context.newPage();
}

async function captureTokenFromRequests(context, page) {
    let found = null;

    const requestListener = (request) => {
        if (found) {
            return;
        }

        const resourceType = request.resourceType();
        if (resourceType !== "xhr" && resourceType !== "fetch") {
            return;
        }

        const url = request.url().toLowerCase();
        if (!url.includes(config.endpointKeyword)) {
            return;
        }

        const headers = request.headers();
        const authorization = headers.authorization || headers.Authorization;
        const token = extractBearerToken(authorization);

        if (token) {
            found = {
                token,
                url: request.url(),
                method: request.method(),
            };
        }
    };

    context.on("request", requestListener);

    const activePage = await getActivePage(context, page);

    if (activePage.url() && activePage.url() !== "about:blank") {
        await activePage.reload({ waitUntil: "networkidle" }).catch(async () => {
            await activePage.goto(config.targetUrl, { waitUntil: "networkidle" });
        });
    } else {
        await activePage.goto(config.targetUrl, { waitUntil: "networkidle" });
    }

    const start = Date.now();
    while (!found && Date.now() - start < config.timeoutMs) {
        await new Promise((resolve) => setTimeout(resolve, 250));
    }

    context.off("request", requestListener);

    if (!found) {
        throw new Error(
            `No Bearer token found in XHR/Fetch requests containing keyword '${config.endpointKeyword}'.`
        );
    }

    return found;
}

async function main() {
    const hasSavedSession = fs.existsSync(config.storageStatePath);
    const browser = await chromium.launch({
        channel: config.browserChannel,
        headless: config.headless,
        ignoreDefaultArgs: ["--enable-automation"],
        args: [
            "--disable-blink-features=AutomationControlled",
            "--disable-features=IsolateOrigins,site-per-process",
        ],
    });

    const context = await browser.newContext(
        hasSavedSession ? { storageState: config.storageStatePath } : {}
    );
    const page = await context.newPage();

    await page.addInitScript(() => {
        Object.defineProperty(navigator, "webdriver", {
            get: () => undefined,
        });
    });

    try {
        await page.goto(config.targetUrl, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle", { timeout: config.timeoutMs }).catch(() => {});

        await loginIfRequired(page);
        console.log("Logged in successfully.");

        if (config.login.mode === "manual" || config.login.mode === "google") {
            fs.mkdirSync(path.dirname(config.storageStatePath), { recursive: true });
            await context.storageState({ path: config.storageStatePath });
            console.log(`Saved browser session to ${config.storageStatePath}`);
        }

        const result = await captureTokenFromRequests(context, page);

        console.log("Bearer token extracted successfully.");
        console.log("Token source request:", result.method, result.url);
        console.log("Extracted Bearer token (masked):", maskToken(result.token));

        if (config.saveToEnv) {
            upsertEnvValue(config.envPath, "API_AUTH_TOKEN", result.token);
            console.log(`Saved API_AUTH_TOKEN to ${config.envPath}`);
        }

        if (config.outputFile) {
            const outputPath = path.resolve(process.cwd(), config.outputFile);
            fs.writeFileSync(outputPath, `${result.token}\n`, "utf8");
            console.log(`Saved token to ${outputPath}`);
        }
    } finally {
        await context.close();
        await browser.close();
    }
}

main().catch((error) => {
    console.error("Token extraction failed:", error.message);
    process.exitCode = 1;
});
