const { spawnSync } = require("child_process");
const path = require("path");

const projectRoot = path.resolve(__dirname, "..");
const defaultSpec = "tests/tournament.get.test.js";

function parseCommandLine(argv) {
    let spec =
        process.env.TEST_SPEC ||
        process.env.npm_config_spec ||
        defaultSpec;
    const mochaArgs = [];

    for (let index = 0; index < argv.length; index += 1) {
        const currentArg = argv[index];

        if (currentArg === "--spec" && argv[index + 1]) {
            spec = argv[index + 1];
            index += 1;
            continue;
        }

        if (currentArg.startsWith("--spec=")) {
            spec = currentArg.slice("--spec=".length);
            continue;
        }

        if (
            spec === defaultSpec &&
            !currentArg.startsWith("-") &&
            currentArg.endsWith(".js")
        ) {
            spec = currentArg;
            continue;
        }

        mochaArgs.push(currentArg);
    }

    return { spec, mochaArgs };
}

const { spec, mochaArgs } = parseCommandLine(process.argv.slice(2));
const mochaBin = path.join(
    projectRoot,
    "node_modules",
    "mocha",
    "bin",
    "mocha.js"
);

const result = spawnSync(
    process.execPath,
    [mochaBin, "--config", "mocharc.js", ...mochaArgs],
    {
        cwd: projectRoot,
        env: {
            ...process.env,
            TEST_SPEC: spec,
        },
        stdio: "inherit",
    }
);

if (result.error) {
    throw result.error;
}

process.exit(result.status ?? 1);
