terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region              = var.aws_region
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = {
      Project     = "courtside"
      Environment = var.environment
    }
  }
}

resource "aws_secretsmanager_secret" "app" {
  name = "/courtside/${var.environment}/app"
}

resource "aws_cloudwatch_log_group" "app" {
  name              = "/courtside/${var.environment}/app"
  retention_in_days = 30
}

resource "aws_budgets_budget" "monthly" {
  name         = "courtside-${var.environment}-monthly"
  budget_type  = "COST"
  time_unit    = "MONTHLY"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"

  dynamic "notification" {
    for_each = toset([80, 100])
    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = notification.value
      threshold_type             = "PERCENTAGE"
      notification_type          = "ACTUAL"
      subscriber_email_addresses = [var.budget_alert_email]
    }
  }
}

output "app_secret_arn" {
  value = aws_secretsmanager_secret.app.arn
}

output "app_log_group" {
  value = aws_cloudwatch_log_group.app.name
}

output "edge_release_requirements" {
  value = {
    server_actions = "Preserve the viewer Host through CloudFront and ALB for Next.js Server Actions, or explicitly configure the allowed origins."
    sign_in_emails = "Rate-limit sign-in email requests per IP at AWS WAF and per normalized address in the application."
  }
}
