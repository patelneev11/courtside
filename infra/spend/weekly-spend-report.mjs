import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";

function required(key) {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(key + " is required in live mode");
  return value;
}

function awsSpend(account, start, end) {
  if (start === end) return 0;
  let totals;
  try {
    totals = JSON.parse(execFileSync("aws", [
      "ce", "get-cost-and-usage", "--region", "us-east-1", "--no-cli-pager", "--output", "json",
      "--time-period", "Start=" + start + ",End=" + end, "--granularity", "DAILY",
      "--metrics", "UnblendedCost", "--filter",
      JSON.stringify({ Dimensions: { Key: "LINKED_ACCOUNT", Values: [account] } }),
    ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30000 })).ResultsByTime;
  } catch {
    throw new Error("AWS Cost Explorer query failed; check AWS CLI, credentials and billing permissions");
  }

  return totals.reduce((sum, { Total }) => {
    const amount = Number(Total.UnblendedCost.Amount);
    if (Total.UnblendedCost.Unit !== "USD" || !Number.isFinite(amount)) {
      throw new Error("AWS Cost Explorer returned an invalid USD amount");
    }
    return sum + amount;
  }, 0);
}

async function anthropicSpend(key, start, end) {
  const byModel = new Map();
  if (start === end) return byModel;
  const url = new URL("https://api.anthropic.com/v1/organizations/cost_report");
  url.search = new URLSearchParams({
    starting_at: start + "T00:00:00Z", ending_at: end + "T00:00:00Z",
    bucket_width: "1d", "group_by[]": "description",
  });

  while (true) {
    const response = await fetch(url, {
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error("Anthropic Cost Report failed (HTTP " + response.status + ")");
    const report = await response.json();
    for (const bucket of report.data) {
      for (const item of bucket.results) {
        const amount = Number(item.amount);
        if (item.currency !== "USD" || !Number.isFinite(amount)) {
          throw new Error("Anthropic Cost Report returned an invalid USD amount");
        }
        const model = item.model ?? "Non-model costs";
        byModel.set(model, (byModel.get(model) ?? 0) + amount / 100);
      }
    }
    if (!report.has_more) return byModel;
    if (!report.next_page || report.next_page === url.searchParams.get("page")) {
      throw new Error("Anthropic Cost Report returned an invalid pagination cursor");
    }
    url.searchParams.set("page", report.next_page);
  }
}

const dollars = (value) => "$" + value.toFixed(2);
const day = (date) => date.toISOString().slice(0, 10);
const sum = (byModel) => [...byModel.values()].reduce((total, amount) => total + amount, 0);

try {
  const { values } = parseArgs({ options: { "dry-run": { type: "boolean" } } });
  const end = new Date();
  const endDay = day(end);
  const weekStart = day(new Date(end.getTime() - 7 * 86400000));
  const monthStart = endDay.slice(0, 7) + "-01";
  let budget = 100;
  let awsWeek = 25;
  let aiWeek = new Map([["Example model", 10]]);
  let monthTotal = 85;
  const dryRun = values["dry-run"];

  if (!dryRun) {
    budget = Number(required("SPEND_MONTHLY_BUDGET_USD"));
    if (!Number.isFinite(budget) || budget <= 0) throw new Error("SPEND_MONTHLY_BUDGET_USD must be positive");
    const account = required("SPEND_AWS_ACCOUNT_ID");
    if (!/^[0-9]{12}$/.test(account)) throw new Error("SPEND_AWS_ACCOUNT_ID must be a 12-digit account ID");
    const key = required("ANTHROPIC_ADMIN_API_KEY");

    awsWeek = awsSpend(account, weekStart, endDay);
    const awsMonth = awsSpend(account, monthStart, endDay);
    const aiMonth = await anthropicSpend(key, monthStart, endDay);
    aiWeek = await anthropicSpend(key, weekStart, endDay);
    monthTotal = awsMonth + sum(aiMonth);
  }

  const utilization = monthTotal / budget * 100;
  const budgetCents = Math.round(budget * 100) || budget * 100;
  const totalCents = Math.round(monthTotal * 100);
  const status = totalCents >= budgetCents ? "WARNING: 100% monthly budget threshold reached"
    : totalCents * 100 >= budgetCents * 80 ? "WARNING: 80% monthly budget threshold reached" : "Below 80% threshold";
  console.log([
    "# Courtside weekly spend" + (dryRun ? " (dry run; sample figures)" : ""),
    "",
    "Reporting window: " + weekStart + " to " + endDay + " (UTC, end exclusive)",
    "",
    "## AWS",
    "- Weekly cost: " + dollars(awsWeek),
    "",
    "## Anthropic",
    "- Weekly cost: " + dollars(sum(aiWeek)),
    ...[...aiWeek].map(([model, amount]) => "  - " + model + ": " + dollars(amount)),
    "",
    "## Budget status",
    "- Combined month-to-date cost (through yesterday): " + dollars(monthTotal) + " / " + dollars(budget),
    "- Utilization: " + utilization.toFixed(1) + "%",
    "- " + status,
  ].join("\n"));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
