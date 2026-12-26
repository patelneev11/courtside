# Release rollback

**Roll back first, investigate after.** Announce the rollback, identify the last known-good release, and use its tested rollback plan. Record founder approval before any production rollback.

1. In the release record, identify the environment's AWS region and known-good **task-definition revision ARN**. The revision must use a retained immutable image and be tagged `courtside:release=<sha-or-tag>`. Confirm that it remains compatible with the current Supabase schema and secrets. If not, stop and follow the reviewed migration recovery plan; do not automatically reverse a migration.
2. Select the matching AWS profile. Load `COURTSIDE_STAGING_AWS_ACCOUNT_ID` and `COURTSIDE_PROD_AWS_ACCOUNT_ID` from protected operator configuration, not from the release record. The script targets only `courtside-<env>` / `courtside-<env>-web` in that account; scope each environment's IAM role to its service and restrict production role access to approved operators. Set `ROLLBACK_STAGING_REGION` and `ROLLBACK_STAGING_TASK_DEFINITION` from the release record. For production use the same suffixes under `ROLLBACK_PROD_`. First run:
   ```sh
   infra/rollback/rollback.sh --env staging --release v0.1.0 --dry-run
   ```
   Remove `--dry-run` for the actual rollback. In prod, confirm the recorded approval at the interactive prompt; use `--founder-approved` in noninteractive shells only after recording the approval.
3. The script verifies the AWS caller account and ECS task family and release tag, runs `aws ecs update-service --task-definition <revision-arn>`, waits with `aws ecs wait services-stable`, and verifies which revision stabilized. This is for ECS rolling deployments. Smoke-test the environment's sign-in and critical flows and monitor CloudWatch and Sentry.
4. Supabase is unchanged by the script. For a schema incompatibility, use the release's tested forward repair against the affected Supabase project, or, only with approval for the data loss and downtime, use that project's Dashboard → Database → Backups to restore the recorded verified backup or point in time. Verify the schema, data and application against the recovered database before resuming traffic. Do not restore to a guessed timestamp or target project.
5. Record the resulting revision, timestamps, health checks and any recovery actions in the incident ticket; then investigate.
