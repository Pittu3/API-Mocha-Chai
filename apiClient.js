const { refreshAuthToken } = require("./globalSetup");

function sanitizeSensitiveText(value) {
    if (value == null) {
        return value;
    }

    return String(value)
        .replace(
            /(Authorization:\s*Bearer\s+)[^\s\r\n"]+/gi,
            "$1***"
        )
        .replace(
            /("Authorization"\s*:\s*"Bearer\s+)[^"]+(")/gi,
            "$1***$2"
        );
}

function buildHeaders({ headers, token }) {
    const mergedHeaders = {
        Accept: "application/json",
        ...headers,
    };

    if (token) {
        mergedHeaders.Authorization = `Bearer ${token}`;
    }

    return mergedHeaders;
}

async function sendApiRequest(apiRequestContext, config) {
    if (!apiRequestContext) {
        throw new Error("Missing apiRequestContext for API request.");
    }

    const {
        method = "GET",
        endpoint,
        payload,
        headers = {},
        token,
        retryOnUnauthorized = true,
    } = config || {};

    if (!endpoint) {
        throw new Error("Missing endpoint in API request config.");
    }

    const resolvedMethod = method.toUpperCase();
    const resolvedToken = token || global.authToken;
    const requestHeaders = buildHeaders({
        headers,
        token: resolvedToken,
    });

    const requestOptions = {
        method: resolvedMethod,
        headers: requestHeaders,
        failOnStatusCode: false,
    };

    if (payload != null) {
        requestOptions.data = payload;
    }

    let response;

    try {
        response = await apiRequestContext.fetch(endpoint, requestOptions);
    } catch (error) {
        const sanitizedError = new Error(
            sanitizeSensitiveText(error?.message || String(error))
        );
        sanitizedError.name = error?.name || "Error";
        sanitizedError.stack = sanitizeSensitiveText(error?.stack || "");
        throw sanitizedError;
    }

    if (response.status() === 401 && retryOnUnauthorized && !token) {
        const refreshedToken = await refreshAuthToken();
        const retryHeaders = buildHeaders({
            headers,
            token: refreshedToken,
        });

        try {
            response = await apiRequestContext.fetch(endpoint, {
                ...requestOptions,
                headers: retryHeaders,
            });
        } catch (error) {
            const sanitizedError = new Error(
                sanitizeSensitiveText(error?.message || String(error))
            );
            sanitizedError.name = error?.name || "Error";
            sanitizedError.stack = sanitizeSensitiveText(error?.stack || "");
            throw sanitizedError;
        }
    }

    return response;
}

async function parseJsonResponse(response) {
    const text = await response.text();

    if (!text) {
        return {};
    }

    try {
        return JSON.parse(text);
    } catch (error) {
        return { rawBody: text };
    }
}

function createApiClient(apiRequestContext) {
    return {
        request: (config) => sendApiRequest(apiRequestContext, config),
    };
}

module.exports = {
    createApiClient,
    parseJsonResponse,
    sendApiRequest,
};
