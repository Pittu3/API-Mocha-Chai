const addContext = require("mochawesome/addContext");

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
            '$1***$2'
        );
}

class BaseTest {
    constructor(testContext) {
        this.testContext = testContext;
    }

    async setup(baseURL, headers) {
        this.apiRequest = await request.newContext({
            baseURL,
            extraHTTPHeaders: headers,
        });

        return this.apiRequest;
    }

    async teardown() {
        if (this.apiRequest) {
            await this.apiRequest.dispose();
        }
    }

    async executeRequest(requestFactory) {
        try {
            return await requestFactory();
        } catch (error) {
            throw this.createSanitizedError(error);
        }
    }

    createSanitizedError(error) {
        const sanitizedMessage = sanitizeSensitiveText(
            error?.message || String(error)
        );
        const sanitizedError = new Error(sanitizedMessage);

        sanitizedError.name = error?.name || "Error";

        if (error?.stack) {
            sanitizedError.stack = sanitizeSensitiveText(error.stack);
        }

        return sanitizedError;
    }

    async logRequestDetails(
        curTest,
        requestData,
        apiResponse,
        apiResponseJson,
        logFile,
        testLogger
    ) {
        if (requestData != null) {
            testLogger.info(
                `Request Parameters: ${JSON.stringify(requestData, null, 2)}`
            );
        }

        testLogger.info(`Received response with status: ${apiResponse.status()}`);
        testLogger.info(
            `Response data: ${sanitizeSensitiveText(
                JSON.stringify(apiResponseJson, null, 2)
            )}`
        );

        if (!curTest.test.context) {
            curTest.test.context = {};
        }

        curTest.test.context.logFile = logFile;

        addContext(curTest, "Request made successfully");
        addContext(curTest, {
            title: "Response Status",
            value: String(apiResponse.status()),
        });

        if (requestData != null) {
            addContext(curTest, {
                title: "Request Parameters",
                value: sanitizeSensitiveText(
                    JSON.stringify(requestData, null, 2)
                ),
            });
        }

        addContext(curTest, {
            title: "Response Data",
            value: sanitizeSensitiveText(
                JSON.stringify(apiResponseJson, null, 2)
            ),
        });
    }
}

module.exports = BaseTest;
module.exports.BaseTest = BaseTest;
