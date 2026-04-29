const { time } = require('console');
const path = require('path');

const generateUniqueFilename = (baseName) => {
  const timestamp = new Date().toISOString().replace(/[-:.TZ]/g, "");
  return `report-${timestamp}`;
}

console.log("Running tests with spec pattern:", process.env.TEST_SPEC);

const testPattern = process.env.TEST_SPEC;

module.exports = {
    require: ['tests/setup.js', 'globalSetup.js'],
    timeout: 5000,
    reporter: 'mochawesome',
    ignore: ['tests/zygarden.login.test.js'],
    spec: testPattern ? [testPattern] : ['tests/**/*.test.js'],
    reporterOptions: [
        "reportDir=test-reports",
        "reportFilename=" + generateUniqueFilename(),
        "quiet=true",
        "code=false"
    ],
}
