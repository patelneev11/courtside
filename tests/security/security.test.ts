import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));
const paths = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", "apps/", "packages/"], {
  cwd: root,
  encoding: "utf8",
}).split("\0").filter(Boolean);

const files = [...new Set(paths)]
  .filter((path) => basename(path) !== ".env.example")
  .flatMap((path) => {
    const absolute = join(root, path);
    if (!lstatSync(absolute, { throwIfNoEntry: false })?.isFile()) return [];
    const content = readFileSync(absolute);
    return content.includes(0) ? [] : [{ path, text: content.toString("utf8") }];
  });

const scripts = files
  .filter(({ path }) => /\.(?:[cm]?[jt]s|[jt]sx)$/.test(path))
  .map(({ path, text }) => ts.createSourceFile(path, text, ts.ScriptTarget.Latest));

const secretLiterals = [
  /\bsk_(?:live|test)_[a-z\d]{16,}\b/i,
  /\bwhsec_[a-z\d]{16,}\b/i,
  /\bsk-ant-[\w-]{16,}\b/i,
  /\bre_[\w-]{16,}\b/i,
  /\bAKIA[A-Z\d]{16}\b/,
  /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/,
];
const sensitiveNames = [
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "AUTH_SECRET",
  "DATABASE_URL",
  "ANTHROPIC_API_KEY",
  "AUTH_RESEND_KEY",
  "GOOGLE_CLIENT_SECRET",
  "TWILIO_AUTH_TOKEN",
  "SUPABASE_SERVICE_ROLE_KEY",
].join("|");
const clientSecret = new RegExp("\\b(?:" + sensitiveNames + ")\\b");
const publicSecret = new RegExp("\\bNEXT_PUBLIC_(?:" + sensitiveNames + ")\\b");

function location(source: ts.SourceFile, node: ts.Node) {
  const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
  return source.fileName + ":" + (line + 1);
}

function isClientModule(source: ts.SourceFile) {
  for (const statement of source.statements) {
    if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) return false;
    if (statement.expression.text === "use client") return true;
  }
  return false;
}

function expressionName(node: ts.Node): string | undefined {
  if (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) return node.text;
  if (ts.isPropertyAccessExpression(node)) return node.name.text;
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return node.argumentExpression.text;
  }
}

function* walk(node: ts.Node): Generator<ts.Node> {
  yield node;
  const children: ts.Node[] = [];
  node.forEachChild((child) => { children.push(child); });
  for (const child of children) yield* walk(child);
}

const serverOnlyModules = [
  "db/index",
  "lib/ai",
  "lib/billing",
  "lib/booking",
  "lib/coaches",
  "lib/dal",
  "lib/geo",
  "lib/stripe",
];

describe("source security guardrails", () => {
  it("does not commit recognizable credentials", () => {
    expect(scripts.length).toBeGreaterThan(0);
    const findings = files.flatMap(({ path, text }) =>
      text.split(/\r?\n/).flatMap((line, index) =>
        secretLiterals.some((pattern) => pattern.test(line)) ? [path + ":" + (index + 1)] : [],
      ),
    );
    expect(findings).toEqual([]);
  });

  it("keeps sensitive environment variables out of client modules and public configuration", () => {
    const findings = files.flatMap(({ path, text }) => (publicSecret.test(text) ? [path] : []));
    for (const source of scripts) {
      if (!isClientModule(source)) continue;
      for (const node of walk(source)) {
        if ((ts.isIdentifier(node) || ts.isStringLiteralLike(node)) && clientSecret.test(node.text)) {
          findings.push(location(source, node));
        }
      }
    }
    expect(findings).toEqual([]);
  });

  it("does not use unsafe HTML or dynamic code execution sinks", () => {
    const findings: string[] = [];
    for (const source of scripts) {
      for (const node of walk(source)) {
        if (
          ((ts.isJsxAttribute(node) || ts.isPropertyAssignment(node)) && expressionName(node.name) === "dangerouslySetInnerHTML") ||
          (ts.isCallExpression(node) && expressionName(node.expression) === "eval") ||
          (ts.isNewExpression(node) && expressionName(node.expression) === "Function")
        ) {
          findings.push(location(source, node));
        }
      }
    }
    expect(findings).toEqual([]);
  });

  it.each(serverOnlyModules)("marks %s as server-only", (module) => {
    const source = scripts.find(({ fileName }) => fileName === "apps/web/src/" + module + ".ts");
    const hasMarker = source?.statements.some(
      (statement) => ts.isImportDeclaration(statement) && !statement.importClause &&
        ts.isStringLiteral(statement.moduleSpecifier) && statement.moduleSpecifier.text === "server-only",
    );
    expect(hasMarker).toBe(true);
  });

  it("requires a provider signature verifier in Stripe and Twilio webhook routes", () => {
    const findings: string[] = [];
    for (const source of scripts) {
      if (!/^apps\/web\/src\/app\/api\/(?:.*\/)?route\.[cm]?[jt]sx?$/.test(source.fileName)) continue;
      const path = source.fileName.toLowerCase();
      for (const { provider, route, header, verifier } of [
        { provider: "Stripe", route: /stripe.*webhook|webhook.*stripe/, header: "stripe-signature", verifier: /^constructEvent(?:Async)?$/ },
        { provider: "Twilio", route: /twilio|webhooks?\/(?:sms|mms)|(?:sms|mms)\/webhooks?/, header: "x-twilio-signature", verifier: /^validateRequest(?:WithBody)?$/ },
      ]) {
        if (!route.test(path) && !source.text.toLowerCase().includes(header)) continue;
        let checksSignature = false;
        for (const node of walk(source)) {
          if (ts.isCallExpression(node) && verifier.test(expressionName(node.expression) ?? "")) {
            checksSignature = true;
            break;
          }
        }
        if (!checksSignature) findings.push(source.fileName + " (" + provider + ")");
      }
    }
    expect(findings).toEqual([]);
  });
});
