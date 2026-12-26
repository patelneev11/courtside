#!/usr/bin/env bash
set -euo pipefail

die() { printf '%s\n' "$*" >&2; exit 1; }

environment=
release=
dry_run=false
founder_approved=false

while (( $# )); do
  case "$1" in
    --env|--release)
      (( $# >= 2 )) || die "Missing value for $1"
      case "$1" in
        --env) environment=$2 ;;
        --release) release=$2 ;;
      esac
      shift 2 ;;
    --dry-run) dry_run=true; shift ;;
    --founder-approved) founder_approved=true; shift ;;
    *) die "Unknown argument: $1" ;;
  esac
done

[[ "$environment" == staging || "$environment" == prod ]] &&
  [[ -n "$release" && "$release" != -* && ! "$release" =~ [[:space:][:cntrl:]] ]] ||
  die "Usage: rollback.sh --env <staging|prod> --release <sha-or-tag> [--dry-run] [--founder-approved]"

if [[ "$environment" == prod && "$founder_approved" == false ]]; then
  [[ -t 0 ]] || die "Production rollback requires recorded founder approval and --founder-approved."
  read -r -p "Type founder-approved only if founder approval has been recorded: " answer
  [[ "$answer" == founder-approved ]] || die "Founder approval not confirmed."
fi

if [[ "$dry_run" == true ]]; then
  printf 'Dry run: verify release %s for %s, update the ECS service, wait for stability, and smoke-test. No AWS or Supabase changes.\n' "$release" "$environment"
  exit 0
fi

prefix="ROLLBACK_$(printf '%s' "$environment" | tr '[:lower:]' '[:upper:]')"
region_var=${prefix}_REGION
cluster_var=${prefix}_CLUSTER
service_var=${prefix}_SERVICE
task_var=${prefix}_TASK_DEFINITION
region=${!region_var:?Set $region_var from the release record}
task=${!task_var:?Set $task_var from the release record}

staging_account=${COURTSIDE_STAGING_AWS_ACCOUNT_ID:?Set the trusted staging AWS account ID}
prod_account=${COURTSIDE_PROD_AWS_ACCOUNT_ID:?Set the trusted production AWS account ID}
[[ "$staging_account" =~ ^[0-9]{12}$ && "$prod_account" =~ ^[0-9]{12}$ && "$staging_account" != "$prod_account" ]] ||
  die "Staging and production must have distinct 12-digit AWS account IDs."
account=$staging_account
if [[ "$environment" == prod ]]; then account=$prod_account; fi

cluster_name="courtside-$environment"
service_name="$cluster_name-web"
[[ "${!cluster_var-$cluster_name}" == "$cluster_name" && "${!service_var-$service_name}" == "$service_name" ]] ||
  die "ECS cluster/service overrides must match $cluster_name/$service_name."

ecs_arn="arn:aws:ecs:$region:$account"
cluster="$ecs_arn:cluster/$cluster_name"
service="$ecs_arn:service/$cluster_name/$service_name"
task_prefix="$ecs_arn:task-definition/"
[[ "$task" == "$task_prefix"* && "$task" =~ :[0-9]+$ ]] ||
  die "$task_var must be a revision ARN in the selected account and region."

aws_cli() { AWS_PAGER="" aws --region "$region" "$@"; }

actual_account=$(aws_cli sts get-caller-identity --query Account --output text)
[[ "$actual_account" == "$account" ]] || die "AWS credentials are for the wrong account."
current=$(aws_cli ecs describe-services --cluster="$cluster" --services="$service" \
  --query 'services[?status==`ACTIVE`].taskDefinition | [0]' --output text)
[[ "$current" == "$task_prefix"* && "${current%:*}" == "${task%:*}" ]] ||
  die "Target task definition is not in the service's current task family."

target_release=$(aws_cli ecs describe-task-definition --task-definition="$task" --include TAGS \
  --query 'tags[?key==`courtside:release`].value | [0]' --output text)
[[ "$target_release" == "$release" ]] || die "Task definition release tag does not match --release."

aws_cli ecs update-service --cluster="$cluster" --service="$service" --task-definition="$task" \
  --query 'service.taskDefinition' --output text
aws_cli ecs wait services-stable --cluster="$cluster" --services="$service"
deployed=$(aws_cli ecs describe-services --cluster="$cluster" --services="$service" \
  --query 'services[0].taskDefinition' --output text)
[[ "$deployed" == "$task" ]] || die "ECS stabilized on a different task definition."
printf 'ECS stabilized on %s. Smoke-test %s and verify Supabase compatibility per RUNBOOK.md.\n' "$task" "$environment"
