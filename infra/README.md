# Courtside infrastructure

- [Environments](environments/): copy the matching example into an ignored local `.env` or populate the runtime environment from its own secret store. Use separate Supabase projects and service credentials for dev, staging and prod. Publishable Sentry DSNs may reach clients; the auth token is for release tooling only.
- [AWS](aws/): use Terraform 1.10+ and one AWS account and profile per environment. Replace the placeholder bucket/region in that environment's backend config with a pre-provisioned, versioned private S3 bucket, and grant the Terraform role access to its state key and lockfile only. The budget alerts at 80% and 100%; it does not cap usage or shut down resources. Supply secret values out of band, never in Terraform or Git. This stack supplies a CloudFront origin request policy and web ACL; attach them to the uncached web behavior and distribution respectively, enable Host preservation on the ALB, and restrict origin access to the intended CloudFront distribution so it cannot bypass WAF. The ACL rate-limits POSTs to the Auth.js sign-in endpoint and the Next.js Server Action path at `/login`. Per-address throttling is an application handoff.
- [Sentry](sentry/): Web, Mobile and Backend owners wire their SDKs with PII disabled, tag releases with the Git SHA and environment, and upload matching source maps. Create one `Error spike` error-count metric alert per project/environment using the manifest. Route signed metric-alert webhooks through trusted ingress that verifies the Sentry signature and deduplicates deliveries before passing the original JSON to `node infra/sentry/alert-to-ceo-ticket.mjs` on stdin. The relay POSTs a CEO-assigned bug to the HTTPS issue-tracker adapter configured in `CEO_TICKET_WEBHOOK_URL`. Use `node infra/sentry/alert-to-ceo-ticket.mjs --dry-run --payload alert.json` to preview offline. Configure and exercise the receiver, adapter and routing before launch.
- [Rollback](rollback/RUNBOOK.md): rehearse in staging; use the [release checklist](rollback/release-checklist.md) for every production release.
- [Spend](spend/weekly-spend-report.mjs): run weekly with AWS CLI v2 and Cost Explorer read access in the AWS Organizations management account. Set `AWS_LINKED_ACCOUNTS` to a comma-separated list of approved account IDs, or leave it unset to report all accounts visible to Cost Explorer; a member-account profile may see only its own spend. Live mode also needs the Anthropic organization admin key in `ANTHROPIC_ADMIN_API_KEY` and `SPEND_MONTHLY_BUDGET_USD`, the combined limit for the selected AWS scope and the entire Anthropic organization. The report covers completed UTC days; billing data can lag. Keep the admin key out of the app environment.

From `infra/aws`, use the same environment for the backend, AWS profile, and plan variables:

```sh
env=staging # dev, staging, or prod
export AWS_PROFILE="courtside-$env"
export TF_DATA_DIR=".terraform/$env"
terraform init -backend-config="environments/$env.backend.hcl"
terraform plan -var-file="environments/$env.tfvars"
```

Set `TF_VAR_aws_region`, `TF_VAR_aws_account_id`, `TF_VAR_monthly_budget_usd`, `TF_VAR_budget_alert_email`, and `TF_VAR_sign_in_requests_per_5_minutes` to approved values for that environment before planning. Keep each environment's backend credentials scoped to its own state.

Verify locally with Node.js 22.2+:

```sh
node infra/environments/validate-env.mjs --env staging --file path/to/staging.env
node infra/spend/weekly-spend-report.mjs --dry-run
node infra/scripts/test-infra.mjs
```

The validator checks presence and environment conventions, not whether credentials are real or usable. Without `--file` it reads the process environment.

**Human gates:** Use approved accounts and budgets, have a human review the Terraform plan, and record founder approval before deploying or rolling back production. Never run live changes to test this scaffold.
