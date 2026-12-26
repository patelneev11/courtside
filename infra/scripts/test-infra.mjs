import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const infra = fileURLToPath(new URL("../", import.meta.url));
const stages = ["dev", "staging", "prod"];
const template = (stage) => join(infra, "environments", stage + ".env.example");
const read = (path) => readFileSync(path, "utf8");
const run = (script, args, options) => spawnSync(
  process.execPath, [join(infra, script), ...args], { encoding: "utf8", ...options },
);
const validate = (stage, file, options) => run("environments/validate-env.mjs",
  ["--env", stage, ...(file ? ["--file", file] : [])], options);
const spend = (args, options) => run("spend/weekly-spend-report.mjs", args, options);
const rollback = (args, options) => spawnSync(join(infra, "rollback/rollback.sh"), args,
  { encoding: "utf8", ...options });

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), "courtside-infra-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

for (const stage of stages) {
  test(stage + " template passes validation", () => {
    const result = validate(stage, template(stage));
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp("passed for " + stage));
  });

  for (const keyType of ["sk", "rk"]) {
    test(stage + " rejects the other Stripe mode for " + keyType + " keys", (t) => {
      const file = join(scratch(t), ".env");
      const mode = stage === "prod" ? "test" : "live";
      writeFileSync(file, read(template(stage)).replace(/sk_(test|live)_/, keyType + "_" + mode + "_"));
      const result = validate(stage, file);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /STRIPE_SECRET_KEY/);
    });
  }
}

test("validation reports missing and empty values without echoing input", (t) => {
  const file = join(scratch(t), ".env");
  writeFileSync(file, "AUTH_SECRET='  '\nSTRIPE_SECRET_KEY=sk_live_replace_me\n");
  const result = validate("staging", file);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /DATABASE_URL is required/);
  assert.match(result.stderr, /AUTH_SECRET is required/);
  assert.doesNotMatch(result.stderr, /replace_me/);
});

test("validation reads the process environment when no file is passed", () => {
  const result = validate("dev", undefined, { env: parseEnv(read(template("dev"))) });
  assert.equal(result.status, 0, result.stderr);
});

test("runtime validation does not require the Sentry release token", () => {
  const { SENTRY_AUTH_TOKEN, ...env } = parseEnv(read(template("prod")));
  const result = validate("prod", undefined, { env });
  assert.equal(result.status, 0, result.stderr);
});

for (const stage of ["staging", "prod"]) {
  test(stage + " requires an HTTPS Auth URL and a matching Sentry environment", (t) => {
    const file = join(scratch(t), ".env");
    writeFileSync(file, read(template(stage))
      .replace(/^AUTH_URL=https:/m, "AUTH_URL=http:")
      .replace(/^SENTRY_ENVIRONMENT=.*/m, "SENTRY_ENVIRONMENT=dev"));
    const result = validate(stage, file);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /AUTH_URL must be a valid https/);
    assert.match(result.stderr, /SENTRY_ENVIRONMENT must match/);
  });
}

test("Sentry manifests cover all projects and environments without default PII", () => {
  const config = JSON.parse(read(join(infra, "sentry/sentry.config.json")));
  const alerts = JSON.parse(read(join(infra, "sentry/alert-rules.json")));
  assert.deepEqual(config.projects.map(({ slug }) => slug), ["web", "mobile", "api"]);
  assert.deepEqual(alerts.projects, ["web", "mobile", "api"]);
  assert.deepEqual(config.environments, stages);
  assert.deepEqual(alerts.environments, stages);
  assert.equal(config.sendDefaultPii, false);
  assert.equal(config.releases.uploadSourceMaps, true);
  assert.deepEqual(alerts.rules[0].action, { type: "bug_ticket", assignee: "CEO" });
});

test("rollback dry-run is offline and production still requires approval", () => {
  const flags = ["--release", "v0.1.0", "--dry-run"];
  const staging = rollback(["--env", "staging", ...flags], { env: { PATH: "/usr/bin:/bin" } });
  assert.equal(staging.status, 0, staging.stderr);
  assert.match(staging.stdout, /No AWS or Supabase changes/);
  assert.equal(rollback(["--env", "staging", "--release", "release/v0.1.0+1", "--dry-run"]).status, 0);
  const prod = rollback(["--env", "prod", ...flags]);
  assert.equal(prod.status, 1);
  assert.match(prod.stderr, /requires recorded founder approval/);
  assert.equal(rollback(["--env", "prod", ...flags, "--founder-approved"]).status, 0);
  assert.equal(rollback(["--env", "staging", "--release", ""]).status, 1);
});

test("rollback checks account and release before updating ECS (mock CLI)", (t) => {
  const dir = scratch(t);
  const task = "arn:aws:ecs:us-east-1:123456789012:task-definition/courtside:2";
  const journal = join(dir, "journal");
  writeFileSync(join(dir, "aws"), "#!/bin/bash\nshift 2\ncase \"$1 $2\" in\n  'sts get-caller-identity') echo \"${MOCK_ACCOUNT:-123456789012}\" ;;\n  'ecs describe-services')\n    revision=3\n    [[ ! -f \"$JOURNAL\" ]] || revision=2\n    echo \"arn:aws:ecs:us-east-1:123456789012:task-definition/courtside:$revision\" ;;\n  'ecs describe-task-definition') echo v0.1.0 ;;\n  'ecs update-service') printf '%s\\n' \"$*\" > \"$JOURNAL\" ;;\n  'ecs wait') printf '%s\\n' \"$*\" >> \"$JOURNAL\" ;;\n  *) exit 3 ;;\nesac\n", { mode: 0o700 });

  const env = {
    ...process.env, PATH: dir + ":" + process.env.PATH, JOURNAL: journal,
    ROLLBACK_STAGING_REGION: "us-east-1", ROLLBACK_STAGING_ACCOUNT_ID: "123456789012",
    ROLLBACK_STAGING_CLUSTER: "courtside-staging", ROLLBACK_STAGING_SERVICE: "web",
    ROLLBACK_STAGING_TASK_DEFINITION: task,
  };
  const args = ["--env", "staging", "--release", "v0.1.0"];
  const wrongAccount = rollback(args, { env: { ...env, MOCK_ACCOUNT: "000000000000" } });
  assert.equal(wrongAccount.status, 1);
  assert.match(wrongAccount.stderr, /wrong account/);
  const wrongRelease = rollback(["--env", "staging", "--release", "v0.2.0"], { env });
  assert.equal(wrongRelease.status, 1);
  assert.match(wrongRelease.stderr, /release tag does not match/);
  assert.throws(() => read(journal), { code: "ENOENT" });

  const result = rollback(args, { env });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ECS stabilized/);
  const [update, wait] = read(journal).split("\n");
  assert.ok(update.startsWith("ecs update-service ") && update.includes("--task-definition=" + task));
  assert.ok(wait.startsWith("ecs wait services-stable "));
});

test("spend dry-run reports both services and the 80% warning", () => {
  const result = spend(["--dry-run"], { env: {} });
  assert.equal(result.status, 0, result.stderr);
  for (const section of ["## AWS", "## Anthropic", "## Budget status"]) {
    assert.ok(result.stdout.includes(section), result.stdout);
  }
  assert.match(result.stdout, /Utilization: 85.0%/);
  assert.match(result.stdout, /WARNING: 80%/);
});

test("spend rejects an unconfigured live report", () => {
  const result = spend([], { env: {} });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /SPEND_MONTHLY_BUDGET_USD is required/);
});

test("spend live mode sums AWS and paged Anthropic costs and raises the 100% warning (mocks)", (t) => {
  const dir = scratch(t);
  const preload = join(dir, "mock.mjs");
  writeFileSync(preload, "const RealDate = Date;\nglobalThis.Date = class extends RealDate {\n  constructor(...args) { super(...(args.length ? args : [\"2025-05-08T00:00:00Z\"])); }\n};\nglobalThis.fetch = async (url) => {\n  if (url.origin !== \"https://api.anthropic.com\" || url.searchParams.get(\"group_by[]\") !== \"description\") {\n    throw new Error(\"Unexpected cost report request\");\n  }\n  const first = !url.searchParams.has(\"page\");\n  return Response.json({\n    data: [{ results: [{ model: \"claude-example\", amount: process.env.MOCK_ANTHROPIC_PAGE_CENTS ?? (first ? \"1000\" : \"2000\"), currency: \"USD\" }] }],\n    has_more: first,\n    next_page: first ? \"next\" : null,\n  });\n};\n");
  writeFileSync(join(dir, "aws"), '#!/bin/bash\nprintf \'{"ResultsByTime":[{"Total":{"UnblendedCost":{"Amount":"%s","Unit":"USD"}}}]}\\n\' "${MOCK_AWS_AMOUNT:-70}"\n',
    { mode: 0o700 });
  const env = {
    PATH: dir, NODE_OPTIONS: "--import=" + preload, SPEND_AWS_ACCOUNT_ID: "123456789012",
    SPEND_MONTHLY_BUDGET_USD: "100", ANTHROPIC_ADMIN_API_KEY: "placeholder",
  };
  const result = spend([], { env });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /claude-example: \$30.00/);
  assert.match(result.stdout, /Utilization: 100.0%/);
  assert.match(result.stdout, /WARNING: 100%/);

  for (const [budget, threshold] of [["1.00", 80], ["0.80", 100]]) {
    const exact = spend([], { env: {
      ...env, SPEND_MONTHLY_BUDGET_USD: budget, MOCK_AWS_AMOUNT: "0.70", MOCK_ANTHROPIC_PAGE_CENTS: "5",
    } });
    assert.equal(exact.status, 0, exact.stderr);
    assert.match(exact.stdout, new RegExp("WARNING: " + threshold + "%"));
  }
});

test("infra files contain no credential-like values", () => {
  const patterns = [
    /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/,
    /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
    /\b(?:(?:sk|rk)_(?:live|test)_|whsec_|sk-ant-|sntrys_|re_|GOCSPX-)[A-Za-z0-9_-]{16,}\b/,
    /\bAIza[A-Za-z0-9_-]{35}\b/,
    /\bpostgres(?:ql)?:\/\/[^:\s]+:(?!replace_me@)[^@\s]+@/,
  ];
  function scan(dir) {
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, file.name);
      if (file.isDirectory() && file.name !== ".terraform") scan(path);
      if (file.isFile()) {
        const contents = read(path);
        for (const pattern of patterns) assert.ok(!pattern.test(contents), "Credential-like value in " + path);
      }
    }
  }
  scan(infra);
});
