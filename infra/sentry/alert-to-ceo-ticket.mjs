#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

const config = JSON.parse(readFileSync(new URL("./alert-rules.json", import.meta.url), "utf8"));
const spikeRule = config.rules.find((rule) => rule.metric === "error_count");

function httpsUrl(value) {
  const url = typeof value === "string" && URL.parse(value);
  return url && url.protocol === "https:" && !url.username && !url.password ? url : null;
}

function ticketFor(payload) {
  const action = payload?.action;
  if (action === "resolved") return null;
  if (action !== "warning" && action !== "critical") {
    throw new Error("Expected a Sentry metric alert with warning, critical, or resolved action");
  }

  const data = payload.data;
  const incident = data?.metric_alert;
  const rule = incident?.alert_rule;
  const projects = incident?.projects;
  const project = projects?.[0];
  const environment = rule?.environment;
  const link = httpsUrl(data?.web_url);
  const countText = typeof data?.description_text === "string"
    ? data.description_text.match(/^(?:count\(\) of errors was )?(\d+(?:,\d{3})*(?:\.\d+)?)(?: events?)? in the last \d+ minutes?\b/)?.[1]
    : undefined;
  const eventCount = Number(countText?.replaceAll(",", ""));
  if (rule?.name !== spikeRule.name || rule.aggregate !== "count()" || rule.time_window !== spikeRule.windowMinutes
      || !Array.isArray(projects) || projects.length !== 1 || !config.projects.includes(project)
      || !config.environments.includes(environment) || !link || !Number.isFinite(eventCount)) {
    throw new Error("Expected a configured single-project, single-environment Sentry Error spike metric alert with an event count and HTTPS incident link");
  }
  if (eventCount <= spikeRule.threshold) return null;

  return {
    type: spikeRule.action.type,
    assignee: spikeRule.action.assignee,
    title: "[" + environment + "] " + project + ": " + spikeRule.name,
    project,
    environment,
    eventCount,
    link: link.href,
    severity: action,
  };
}

try {
  const { values } = parseArgs({ options: { payload: { type: "string" }, "dry-run": { type: "boolean" } } });
  let payload;
  try {
    payload = JSON.parse(readFileSync(values.payload ?? 0, "utf8"));
  } catch {
    throw new Error("Could not read Sentry webhook JSON from --payload or stdin");
  }
  const ticket = ticketFor(payload);
  if (!ticket) {
    console.log("No CEO ticket needed for this Sentry alert.");
  } else if (values["dry-run"]) {
    console.log(JSON.stringify(ticket, null, 2));
  } else {
    const webhook = httpsUrl(process.env.CEO_TICKET_WEBHOOK_URL);
    if (!webhook) throw new Error("Set CEO_TICKET_WEBHOOK_URL to an HTTPS webhook URL or use --dry-run");
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(ticket),
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("CEO ticket webhook returned HTTP " + response.status);
    console.log("CEO bug ticket submitted.");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
