import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { basename, join, posix } from "node:path";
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

const scriptExtensions = [".ts", ".tsx", ".js", ".jsx", ".mts", ".cts", ".mjs", ".cjs"];
const scripts = files
  .filter(({ path }) => scriptExtensions.includes(posix.extname(path)))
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
  "GOOGLE_MAPS_API_KEY",
  "TWILIO_AUTH_TOKEN",
  "SUPABASE_SERVICE_ROLE_KEY",
].join("|");
const clientSecret = new RegExp("\\b(?:" + sensitiveNames + ")\\b");
const publicSecret = new RegExp("\\bNEXT_PUBLIC_(?:" + sensitiveNames + ")\\b");

function location(source: ts.SourceFile, node: ts.Node) {
  const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
  return source.fileName + ":" + (line + 1);
}

function hasDirective(source: ts.SourceFile, directive: string) {
  for (const statement of source.statements) {
    if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) return false;
    if (statement.expression.text === directive) return true;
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

function runtimeImport(node: ts.Node): string | undefined {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
    if (!node.moduleSpecifier || !ts.isStringLiteral(node.moduleSpecifier)) return;
    const clause = ts.isImportDeclaration(node) ? node.importClause : undefined;
    if (clause?.isTypeOnly || (ts.isExportDeclaration(node) && node.isTypeOnly)) return;
    const bindings = ts.isExportDeclaration(node) ? node.exportClause : clause?.namedBindings;
    if (bindings && (ts.isNamedImports(bindings) || ts.isNamedExports(bindings)) &&
        bindings.elements.length && bindings.elements.every((element) => element.isTypeOnly) &&
        !clause?.name) return;
    return node.moduleSpecifier.text;
  }
  if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
    const [specifier] = node.arguments;
    if (specifier && ts.isStringLiteralLike(specifier)) return specifier.text;
  }
}

function resolveLocal(specifier: string, importer: string, sources: Map<string, ts.SourceFile>) {
  let base: string;
  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    base = posix.join(posix.dirname(importer), specifier);
  } else if (specifier.startsWith("@/") && importer.startsWith("apps/web/")) {
    base = posix.join("apps/web/src", specifier.slice(2));
  } else if (specifier === "@courtside/shared") {
    base = "packages/shared/src/index";
  } else {
    return;
  }
  return [base, ...scriptExtensions.map((ext) => base + ext), ...scriptExtensions.map((ext) => posix.join(base, "index" + ext))]
    .find((candidate) => sources.has(candidate));
}

function clientBoundaryFindings(sources: ts.SourceFile[]) {
  const byPath = new Map(sources.map((source) => [source.fileName, source]));
  const visited = new Set<string>();
  const findings: string[] = [];

  function visit(source: ts.SourceFile, parents: string[]) {
    if (visited.has(source.fileName)) return;
    visited.add(source.fileName);
    const report = (node: ts.Node) => findings.push([...parents, location(source, node)].join(" -> "));
    for (const node of walk(source)) {
      if ((ts.isIdentifier(node) || ts.isStringLiteralLike(node)) && clientSecret.test(node.text)) {
        report(node);
      }
      const specifier = runtimeImport(node);
      if (!specifier) continue;
      if (specifier === "server-only") report(node);
      const resolved = resolveLocal(specifier, source.fileName, byPath);
      const dependency = resolved && byPath.get(resolved);
      // Next.js imports module-level server actions as references, not client code.
      if (dependency && !hasDirective(dependency, "use server")) visit(dependency, [...parents, source.fileName]);
    }
  }

  for (const source of sources) {
    if (hasDirective(source, "use client")) visit(source, []);
  }
  return findings;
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
    expect([...findings, ...clientBoundaryFindings(scripts)]).toEqual([]);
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

describe("client boundary scanner", () => {
  function fixture(files: Record<string, string>) {
    return clientBoundaryFindings(Object.entries(files).map(([path, text]) =>
      ts.createSourceFile(path, text, ts.ScriptTarget.Latest),
    ));
  }

  it("reports a local re-export chain into a module with a server secret", () => {
    expect(fixture({
      "apps/web/src/client.tsx": '"use client"; import { value } from "./bridge";',
      "apps/web/src/bridge/index.ts": 'export { value } from "@/maps";',
      "apps/web/src/maps.ts": 'import "server-only";\nexport const value = process.env.GOOGLE_MAPS_API_KEY;',
    })).toEqual([
      "apps/web/src/client.tsx -> apps/web/src/bridge/index.ts -> apps/web/src/maps.ts:1",
      "apps/web/src/client.tsx -> apps/web/src/bridge/index.ts -> apps/web/src/maps.ts:2",
    ]);
  });

  it("follows workspace imports and literal dynamic imports", () => {
    expect(fixture({
      "apps/web/src/client.tsx": '"use client"; import("@courtside/shared");',
      "packages/shared/src/index.ts": 'export * from "./env";',
      "packages/shared/src/env.ts": 'export const value = process.env["GOOGLE_MAPS_API_KEY"];',
    })).toEqual(["apps/web/src/client.tsx -> packages/shared/src/index.ts -> packages/shared/src/env.ts:1"]);
  });

  it("handles a cycle without following type-only imports or Next.js server actions", () => {
    expect(fixture({
      "apps/web/src/client.tsx": '"use client"; import { type Row } from "./private"; import { action } from "@/actions"; import "./cycle";',
      "apps/web/src/cycle.ts": 'import "./client"; export type { Row } from "./private";',
      "apps/web/src/actions.ts": '"use server"; import "./private";',
      "apps/web/src/private.ts": 'import "server-only"; export const value = process.env.GOOGLE_MAPS_API_KEY;',
    })).toEqual([]);
  });

  it("has no client findings when there is no client entry", () => {
    expect(fixture({ "apps/web/src/server.ts": 'const value = process.env.GOOGLE_MAPS_API_KEY;' })).toEqual([]);
  });
});
