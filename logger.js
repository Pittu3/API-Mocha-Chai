const fs = require("fs");
const path = require("path");
const { createLogger, format, transports } = require("winston");

function sanitizeFileName(name) {
    return name.replace(/[^a-z0-9-_]+/gi, "_").replace(/^_+|_+$/g, "");
}

function createTestLogger(testTitle) {
    const timestamp = new Date().toISOString().replace(/[-:.TZ]/g, "");
    const fileName = `${sanitizeFileName(testTitle || "test")}-${timestamp}.log`;
    const logsDirectory = global.logDir || path.resolve(process.cwd(), "logs");

    fs.mkdirSync(logsDirectory, { recursive: true });

    const logFile = path.join(logsDirectory, fileName);
    const logger = createLogger({
        level: "info",
        format: format.combine(
            format.timestamp(),
            format.printf(({ timestamp, level, message }) => {
                return `[${timestamp}] ${level.toUpperCase()}: ${message}`;
            })
        ),
        transports: [new transports.File({ filename: logFile })],
    });

    return { logger, logFile };
}

module.exports = createTestLogger;
