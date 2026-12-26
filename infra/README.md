# Courtside infrastructure

- [Environments](environments/): copy the matching example into an ignored local `.env` or populate the runtime environment from its own secret store. Use separate Supabase projects and service credentials for dev, staging and prod. Publishable Sentry DSNs may reach clients; the auth token is for release tooling only.
- [AWS](aws/): provision one account, state backend/key and provider profile per environment. Run Terraform from `infra/aws` in a separate working directory or with distinct backend/state configuration for each environment; never reuse state across environments. Pass the environment with `-var-file=environments/<env>.tfvars` and set `TF_VAR_aws_region`, `TF_VAR_aws_account_id`, `TF_VAR_monthly_budget_usd` and `TF_VAR_budget_alert_email`. The budget alerts at 80% and 100%; it does not cap usage or shut down resources. Supply secret values out of band, never in Terraform or Git. This stack does not provision compute or edge services; meet the Host and rate-limit requirements in the Terraform output before launch.
- [Sentry](sentry/): the JSON files are setup manifests, not SDK or Sentry API payloads. Wire the SDK projects with PII disabled, tag deployments with the Git SHA and environment, and upload matching source maps. Configure and exercise the issue-tracker integration so each error-spike alert creates a bug assigned to the CEO before relying on alerts.
- [Rollback](rollback/RUNBOOK.md): rehearse in staging; use the [release checklist](rollback/release-checklist.md) for every production release.
- [Spend](spend/weekly-spend-report.mjs): run weekly. Live mode needs AWS CLI v2 and Cost Explorer read access, `SPEND_AWS_ACCOUNT_ID`, an Anthropic organization admin key in `ANTHROPIC_ADMIN_API_KEY`, and the separate combined USD limit in `SPEND_MONTHLY_BUDGET_USD`. It reports account-level AWS and org-wide Anthropic costs for completed UTC days; billing data can lag. Keep the admin key out of the app environment.

Verify locally with Node.js 22.2+:

```sh
node infra/environments/validate-env.mjs --env staging --file path/to/staging.env
node infra/spend/weekly-spend-report.mjs --dry-run
node infra/scripts/test-infra.mjs
```

The validator checks presence and environment conventions, not whether credentials are real or usable. Without `--file` it reads the process environment.

**Human gates:** Use approved accounts and budgets, have a human review the Terraform plan, and record founder approval before deploying or rolling back production. Never run live changes to test this scaffold.
