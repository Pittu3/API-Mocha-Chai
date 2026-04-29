require("dotenv").config();

const path = require('path');
global.path = path; // Make 'path' globally accessible in tests

const fs = require('fs');
global.fs = fs; // Make 'fs' globally accessible in tests

const addContext = require('mochawesome/addContext');
global.addContext = addContext; // Make 'addContext' globally accessible in tests

const chai = require('chai');
const { expect } = chai;
global.expect = expect; // Make 'expect' globally accessible in tests

const { request } = require("@playwright/test");
global.request = request; // Make 'request' globally accessible in tests

const { faker } = require('@faker-js/faker');
global.faker = faker; // Make 'faker' globally accessible in tests

try {
    const { DateTime } = require('luxon');
    global.DateTime = DateTime; // Make 'DateTime' globally accessible in tests
} catch (error) {
    global.DateTime = null;
}

const createTestLogger = require('../logger');
global.createTestLogger = createTestLogger; // Make 'createTestLogger' globally accessible in tests

//global.api_name_client_id = process.env.client_id;
//global.api_name_client_secret = process.env.client_secret;

global.testURL = process.env.testURL; // Make 'testURL' globally accessible in tests
global.apiAuthToken = process.env.API_AUTH_TOKEN;
global.tournamentId = process.env.TOURNAMENT_ID;
global.reportDir = path.resolve(process.cwd(), 'test-reports');
global.logDir = path.resolve(process.cwd(), 'logs');

function cleanDirectory(directory) {
    if (!fs.existsSync(directory)) {
        return;
    }

    fs.readdir(directory, (err, files) => {
        if (err) {
            console.error(`Error reading directory: ${err.message}:`);
            return;
        }

        files.forEach(file => {
            const filePath = path.join(directory, file);

            fs.stat(filePath, (err, stats) => {
                if (err) {
                    console.error(`Error stating file: ${err.message}:`);
                    return;
                }

                if (stats.isDirectory()) {
                    fs.rm(filePath, { recursive: true, force: true }, (err) => {
                        if (err) {
                            console.error(`Error deleting directory: ${err.message}:`);
                        } else {
                            console.log(`Deleted directory: ${filePath}`);
                        }
                    });
                } else {
                    fs.unlink(filePath, (err) => {
                        if (err) {
                            console.error(`Error deleting file: ${err.message}:`);
                        } else {
                            console.log(`Deleted file: ${filePath}`);
                        }
                    });
                }
            });
        });

    });
}

fs.mkdirSync(reportDir, { recursive: true });
fs.mkdirSync(logDir, { recursive: true });

if (fs.existsSync(reportDir)) {
    cleanDirectory(reportDir);
} else{
    console.log(`Directory ${reportDir} does not exist.`);
}

if (fs.existsSync(logDir)) {
    cleanDirectory(logDir);
} else{
    console.log(`Directory ${logDir} does not exist.`);
}
