// --- MODULE IMPORTS AND INITIAL SETUP ---

const { BaseTest } = require("./BaseTest");
const fs = require("fs");

// --- GLOBAL VARIABLES FOR THE TEST SUITE ---

let baseTest;
let apiRequest;
let apiResponse;
let apiResponseJson;
let testLogger;
let apiBaseUrl;
let authToken;
let validTournamentId;

const malformedTournamentId =
    process.env.MALFORMED_TOURNAMENT_ID || "invalid-tournament-id";
const notFoundTournamentId =
    process.env.NOT_FOUND_TOURNAMENT_ID ||
    "00000000-0000-0000-0000-000000000000";

function safeJsonParse(text) {
    if (!text) {
        return {};
    }

    try {
        return JSON.parse(text);
    } catch (error) {
        return { rawBody: text };
    }
}

function extractErrorCode(responseBody) {
    return responseBody.code ?? responseBody.status;
}

function assertErrorCodeIfPresent(responseBody, expectedStatus) {
    if (Object.keys(responseBody).length > 0) {
        expect(extractErrorCode(responseBody)).to.equal(expectedStatus);
    }
}

// --- TEST SUITE DEFINITION ---

describe("Test Suite: GET Tournament Details API", function () {
    // --- SETUP BLOCK: RUNS ONCE BEFORE ALL TESTS ---

    before(async function () {
        apiBaseUrl = testURL || "https://api-acc.zygarden.gg";
        authToken = apiAuthToken;
        validTournamentId = tournamentId;

        if (!authToken || !validTournamentId) {
            this.skip();
        }

        baseTest = new BaseTest(this.currentTest);
        apiRequest = await request.newContext({
            baseURL: apiBaseUrl,
            extraHTTPHeaders: {
                Accept: "application/json",
                Authorization: `Bearer ${authToken}`,
            },
        });
    });

    // --- LOGGING BLOCK: RUNS AFTER EACH INDIVIDUAL TEST ---

    afterEach(function () {
        if (
            this.currentTest &&
            this.currentTest.context &&
            this.currentTest.context.logFile
        ) {
            try {
                const logContent = fs.readFileSync(
                    this.currentTest.context.logFile,
                    "utf8"
                );

                addContext(this, {
                    title: "Test Log Content",
                    value: logContent,
                });
            } catch (error) {
                console.error("Error attaching log content:", error);
            }
        }
    });

    // --- CLEANUP BLOCK: RUNS ONCE AFTER ALL TESTS ARE DONE ---

    after(async function () {
        if (apiRequest) {
            await apiRequest.dispose();
        }
    });

    // ==========================================================
    // 1. POSITIVE TEST: SUCCESS SCENARIO (Status 200)
    // ==========================================================

    /**
     * Positive Test: Send a valid GET request and validate response should be 200
     */
    it("GET request with valid tournament id and validate response", async function () {
        const { logger, logFile } = createTestLogger(this.test.title);
        testLogger = logger;

        this.test.context = this.test.context || {};
        testLogger.info("GET Tournament Details API");

        const requestData = {
            method: "GET",
            endpoint: `/api/v1/tournament/${validTournamentId}`,
            headers: {
                Accept: "application/json",
                Authorization: "Bearer ***",
            },
        };

        apiResponse = await baseTest.executeRequest(() =>
            apiRequest.get(`/api/v1/tournament/${validTournamentId}`)
        );
        const responseText = await apiResponse.text();
        apiResponseJson = safeJsonParse(responseText);

        await baseTest.logRequestDetails(
            this,
            requestData,
            apiResponse,
            apiResponseJson,
            logFile,
            testLogger
        );

        // --- ASSERTIONS FOR THE POSITIVE TEST ---

        expect(apiResponse.status()).to.equal(200);
        expect(apiResponseJson).to.be.an("object");
        expect(apiResponseJson).to.include.all.keys(
            "id",
            "name",
            "format",
            "type",
            "phase",
            "style",
            "teamMetas",
            "startDate",
            "timeZone",
            "participants",
            "admins",
            "status",
            "bestOfX",
            "tenantId",
            "tenantType"
        );
        expect(apiResponseJson.id).to.equal(validTournamentId);
        expect(apiResponseJson.name).to.be.a("string");
        expect(apiResponseJson.teamMetas).to.be.an("array");
        expect(apiResponseJson.participants).to.be.an("array");
        expect(apiResponseJson.admins).to.be.an("array");
        expect(apiResponseJson.isAdmin).to.be.a("boolean");
    });

    // ==========================================================
    // 2. NEGATIVE TEST: MALFORMED TOURNAMENT ID (Status 404)
    // ==========================================================

    /**
    * Negative Test: Send GET request with malformed tournament id and validate response should be 404
     */
    it("GET request with malformed tournament id and validate response", async function () {
        const { logger, logFile } = createTestLogger(this.test.title);
        testLogger = logger;

        this.test.context = this.test.context || {};
        testLogger.info("GET Tournament Details API with malformed tournament id");

        const requestData = {
            method: "GET",
            endpoint: `/api/v1/tournament/${malformedTournamentId}`,
            headers: {
                Accept: "application/json",
                Authorization: "Bearer ***",
            },
        };

        apiResponse = await baseTest.executeRequest(() =>
            apiRequest.get(`/api/v1/tournament/${malformedTournamentId}`)
        );
        const responseText = await apiResponse.text();
        apiResponseJson = safeJsonParse(responseText);

        await baseTest.logRequestDetails(
            this,
            requestData,
            apiResponse,
            apiResponseJson,
            logFile,
            testLogger
        );

        // --- ASSERTIONS FOR THE MALFORMED ID TEST ---

        expect(apiResponse.status()).to.equal(404);
        expect(apiResponseJson).to.be.an("object");
        assertErrorCodeIfPresent(apiResponseJson, 404);
    });

    // ==========================================================
    // 3. NEGATIVE TEST: INVALID CREDENTIALS (Status 200 or 401)
    // ==========================================================

    /**
    * Negative Test: Send GET request with invalid credentials and validate response should be 200 or 401
     */
    it("GET request with invalid credentials and validate response", async function () {
        const { logger, logFile } = createTestLogger(this.test.title);
        testLogger = logger;

        this.test.context = this.test.context || {};
        testLogger.info("GET Tournament Details API with invalid credentials");

        const requestData = {
            method: "GET",
            endpoint: `/api/v1/tournament/${validTournamentId}`,
            headers: {
                Accept: "application/json",
                Authorization: "Bearer invalid-token",
            },
        };

        const unauthorizedRequest = await request.newContext({
            baseURL: apiBaseUrl,
            extraHTTPHeaders: {
                Accept: "application/json",
                Authorization: "Bearer invalid-token",
            },
        });

        try {
            apiResponse = await baseTest.executeRequest(() =>
                unauthorizedRequest.get(
                    `/api/v1/tournament/${validTournamentId}`
                )
            );
            const responseText = await apiResponse.text();
            apiResponseJson = safeJsonParse(responseText);
        } finally {
            await unauthorizedRequest.dispose();
        }

        await baseTest.logRequestDetails(
            this,
            requestData,
            apiResponse,
            apiResponseJson,
            logFile,
            testLogger
        );

        // --- ASSERTIONS FOR THE INVALID CREDENTIALS TEST ---

        expect([200, 401]).to.include(apiResponse.status());

        if (apiResponse.status() === 401) {
            expect(apiResponse.ok()).to.equal(false);
            assertErrorCodeIfPresent(apiResponseJson, 401);
        }

        if (apiResponse.status() === 200) {
            expect(apiResponse.ok()).to.equal(true);
            expect(apiResponseJson).to.be.an("object");
            expect(apiResponseJson.id).to.equal(validTournamentId);
        }
    });

    // ==========================================================
    // 4. NEGATIVE TEST: TOURNAMENT NOT FOUND (Status 404)
    // ==========================================================

    /**
     * Negative Test: Send GET request with non-existing tournament id and validate response should be 404
     */
    it("GET request with non-existing tournament id and validate response", async function () {
        const { logger, logFile } = createTestLogger(this.test.title);
        testLogger = logger;

        this.test.context = this.test.context || {};
        testLogger.info("GET Tournament Details API with non-existing tournament id");

        const requestData = {
            method: "GET",
            endpoint: `/api/v1/tournament/${notFoundTournamentId}`,
            headers: {
                Accept: "application/json",
                Authorization: "Bearer ***",
            },
        };

        apiResponse = await baseTest.executeRequest(() =>
            apiRequest.get(`/api/v1/tournament/${notFoundTournamentId}`)
        );
        const responseText = await apiResponse.text();
        apiResponseJson = safeJsonParse(responseText);

        await baseTest.logRequestDetails(
            this,
            requestData,
            apiResponse,
            apiResponseJson,
            logFile,
            testLogger
        );

        // --- ASSERTIONS FOR THE 404 TEST ---

        expect(apiResponse.status()).to.equal(404);
        expect(apiResponse.ok()).to.equal(false);
        assertErrorCodeIfPresent(apiResponseJson, 404);
    });
});
