const dotenv = require("dotenv");
const { request } = require("@playwright/test");

dotenv.config();

let pendingTokenRequest = null;

function getBaseUrl() {
    return process.env.baseURL || process.env.testURL;
}

function getAuthEndpoint() {
    return process.env.AUTH_ENDPOINT || "/api/v1/auth/token";
}

function safeJsonParse(value) {
    if (!value) {
        return {};
    }

    try {
        return JSON.parse(value);
    } catch (error) {
        return { rawBody: value };
    }
}

function extractBearerToken(responseBody) {
    return (
        responseBody?.access_token ||
        responseBody?.token ||
        responseBody?.id_token ||
        responseBody?.bearerToken ||
        responseBody?.data?.access_token ||
        responseBody?.result?.access_token ||
        null
    );
}

async function requestBearerToken() {
    const baseURL = getBaseUrl();
    const clientId = process.env.client_id;
    const clientSecret = process.env.client_secret;
    const authEndpoint = getAuthEndpoint();

    if (!baseURL) {
        throw new Error("Missing baseURL in .env");
    }

    if (!clientId || !clientSecret) {
        if (process.env.API_AUTH_TOKEN) {
            global.authToken = process.env.API_AUTH_TOKEN;
            global.baseURL = baseURL;
            return global.authToken;
        }

        throw new Error(
            "Missing client_id/client_secret in .env and API_AUTH_TOKEN fallback is not set."
        );
    }

    const authContext = await request.newContext({
        baseURL,
        extraHTTPHeaders: {
            Accept: "application/json",
            "Content-Type": "application/json",
        },
    });

    try {
        const payload = {
            client_id: clientId,
            client_secret: clientSecret,
            grant_type: process.env.grant_type || "client_credentials",
        };

        if (process.env.scope) {
            payload.scope = process.env.scope;
        }

        const authResponse = await authContext.post(authEndpoint, {
            data: payload,
            failOnStatusCode: false,
        });

        const responseText = await authResponse.text();
        const responseBody = safeJsonParse(responseText);

        if (!authResponse.ok()) {
            throw new Error(
                `Token API failed with ${authResponse.status()} at ${authEndpoint}: ${responseText}`
            );
        }

        const token = extractBearerToken(responseBody);

        if (!token) {
            throw new Error(
                `Token API response does not contain a bearer token. Response: ${responseText}`
            );
        }

        global.authToken = token;
        global.baseURL = baseURL;

        return token;
    } finally {
        await authContext.dispose();
    }
}

async function generateBearerToken({ forceRefresh = false } = {}) {
    if (!forceRefresh && global.authToken) {
        return global.authToken;
    }

    if (!forceRefresh && pendingTokenRequest) {
        return pendingTokenRequest;
    }

    pendingTokenRequest = requestBearerToken();

    try {
        return await pendingTokenRequest;
    } finally {
        pendingTokenRequest = null;
    }
}

async function refreshAuthToken() {
    return generateBearerToken({ forceRefresh: true });
}

exports.generateBearerToken = generateBearerToken;
exports.refreshAuthToken = refreshAuthToken;

exports.mochaHooks = {
    async beforeAll() {
        try {
            await generateBearerToken();
        } catch (error) {
            console.error("Global setup failed while generating bearer token.");
            console.error(error?.message || error);
            throw error;
        }
    },
};
