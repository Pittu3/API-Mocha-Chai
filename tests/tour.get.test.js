const { createApiClient, parseJsonResponse } = require("../apiClient");
const { BaseTest } = require("./BaseTest");
const fs = require("fs");

const malformedTournamentId =
    process.env.MALFORMED_TOURNAMENT_ID || "invalid-tournament-id";
const notFoundTournamentId =
    process.env.NOT_FOUND_TOURNAMENT_ID ||
    "00000000-0000-0000-0000-000000000000";

function extractErrorCode(responseBody) {
    return responseBody.code ?? responseBody.status;
}

function assertErrorCodeIfPresent(responseBody, expectedStatus) {
    if (Object.keys(responseBody).length > 0) {
        expect(extractErrorCode(responseBody)).to.equal(expectedStatus);
    }
}

function assertTournamentContract(body, expectedTournamentId) {
    expect(body).to.be.an("object");
    expect(body).to.include.all.keys(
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

    expect(body.id).to.equal(expectedTournamentId);
    expect(body.name).to.be.a("string");
    expect(body.teamMetas).to.be.an("array");
    expect(body.participants).to.be.an("array");
    expect(body.admins).to.be.an("array");
    expect(body.isAdmin).to.be.a("boolean");
}

function getTournamentEndpoint(tournamentId) {
    return `/api/v1/tournament/${tournamentId}`;
}

describe("Tournament API", function () {
    let baseTest;
    let apiRequestContext;
    let apiClient;
    let validTournamentId;

    before(async function () {
        const baseURL = process.env.baseURL || process.env.testURL || global.baseURL;
        validTournamentId = process.env.TOURNAMENT_ID || global.tournamentId;

        if (!baseURL || !validTournamentId) {
            this.skip();
        }

        baseTest = new BaseTest(this.currentTest);
        apiRequestContext = await request.newContext({ baseURL });
        apiClient = createApiClient(apiRequestContext);
    });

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

    after(async function () {
        if (apiRequestContext) {
            await apiRequestContext.dispose();
        }
    });

    async function executeGetAndLog(curTest, options) {
        const {
            endpoint,
            token,
            retryOnUnauthorized,
            logger,
            logFile,
            logMessage,
        } = options;

        if (logMessage) {
            logger.info(logMessage);
        }

        const requestData = {
            method: "GET",
            endpoint,
            headers: {
                Accept: "application/json",
                Authorization: token
                    ? `Bearer ${token}`
                    : "Bearer ***",
            },
        };

        const response = await baseTest.executeRequest(() =>
            apiClient.request({
                method: "GET",
                endpoint,
                token,
                retryOnUnauthorized,
            })
        );
        const responseBody = await parseJsonResponse(response);

        await baseTest.logRequestDetails(
            curTest,
            requestData,
            response,
            responseBody,
            logFile,
            logger
        );

        return { response, responseBody };
    }

    describe("GET API", function () {
        it("should return 200 and valid schema for a valid tournament id", async function () {
            const { logger, logFile } = createTestLogger(this.test.title);

            const { response, responseBody } = await executeGetAndLog(this, {
                endpoint: getTournamentEndpoint(validTournamentId),
                logger,
                logFile,
                logMessage: "GET Tournament Details API",
            });

            expect(response.status()).to.equal(200);
            assertTournamentContract(responseBody, validTournamentId);
        });

        it("should return 404 for a malformed tournament id", async function () {
            const { logger, logFile } = createTestLogger(this.test.title);

            const { response, responseBody } = await executeGetAndLog(this, {
                endpoint: getTournamentEndpoint(malformedTournamentId),
                logger,
                logFile,
                logMessage:
                    "GET Tournament Details API with malformed tournament id",
            });

            expect(response.status()).to.equal(404);
            expect(responseBody).to.be.an("object");
            assertErrorCodeIfPresent(responseBody, 404);
        });

        it("should return 401 or 200 for an invalid bearer token", async function () {
            const { logger, logFile } = createTestLogger(this.test.title);

            const { response, responseBody } = await executeGetAndLog(this, {
                endpoint: getTournamentEndpoint(validTournamentId),
                token: "invalid-token",
                retryOnUnauthorized: false,
                logger,
                logFile,
                logMessage: "GET Tournament Details API with invalid credentials",
            });

            expect([200, 401]).to.include(response.status());

            if (response.status() === 401) {
                expect(response.ok()).to.equal(false);
                assertErrorCodeIfPresent(responseBody, 401);
            }

            if (response.status() === 200) {
                expect(response.ok()).to.equal(true);
                expect(responseBody).to.be.an("object");
                expect(responseBody.id).to.equal(validTournamentId);
            }
        });

        it("should return 404 for a non-existing tournament id", async function () {
            const { logger, logFile } = createTestLogger(this.test.title);

            const { response, responseBody } = await executeGetAndLog(this, {
                endpoint: getTournamentEndpoint(notFoundTournamentId),
                logger,
                logFile,
                logMessage:
                    "GET Tournament Details API with non-existing tournament id",
            });

            expect(response.status()).to.equal(404);
            expect(response.ok()).to.equal(false);
            assertErrorCodeIfPresent(responseBody, 404);
        });
    });
});
