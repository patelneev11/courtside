import { spawn } from "node:child_process";
import { appendFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../../apps/web/", import.meta.url));
const require = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const next = spawn(process.execPath, [
  require.resolve("next/dist/bin/next"), "dev", "--hostname", "localhost", "--port", "3100",
], { cwd, stdio: ["ignore", "pipe", "inherit"] });

let email;
createInterface({ input: next.stdout }).on("line", (line) => {
  if (email) {
    if (line.startsWith("http")) {
      appendFileSync(process.env.E2E_LINK_LOG, JSON.stringify({ email, link: line.trim() }) + "\n", { mode: 0o600 });
      email = undefined;
      return;
    }
    email = undefined;
  }
  const match = line.match(/\[dev\] Sign-in link for (.+):$/);
  if (match) {
    email = match[1];
    return;
  }
  console.log(line.replace(/(\/api\/auth\/callback\/resend)\?\S+/g, "$1?[redacted]"));
});

next.once("exit", (code) => { process.exitCode = code ?? 1; });
process.on("SIGTERM", () => next.kill());
process.on("SIGINT", () => next.kill("SIGINT"));
