terraform {
  required_version = ">= 1.10.0"

  backend "s3" {}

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

provider "aws" {
  alias               = "cloudfront"
  region              = "us-east-1"
  allowed_account_ids = [var.aws_account_id]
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

resource "aws_cloudfront_origin_request_policy" "web" {
  name = "courtside-${var.environment}-web"

  headers_config {
    header_behavior = "allViewer"
  }

  cookies_config {
    cookie_behavior = "all"
  }

  query_strings_config {
    query_string_behavior = "all"
  }
}

resource "aws_wafv2_web_acl" "web" {
  provider = aws.cloudfront
  name     = "courtside-${var.environment}-web"
  scope    = "CLOUDFRONT"

  default_action {
    allow {}
  }

  rule {
    name     = "rate-limit-sign-in-posts"
    priority = 0

    action {
      block {}
    }

    statement {
      rate_based_statement {
        aggregate_key_type    = "IP"
        limit                 = var.sign_in_requests_per_5_minutes
        evaluation_window_sec = 300

        scope_down_statement {
          and_statement {
            statement {
              byte_match_statement {
                positional_constraint = "EXACTLY"
                search_string         = "POST"

                field_to_match {
                  method {}
                }

                text_transformation {
                  priority = 0
                  type     = "NONE"
                }
              }
            }

            statement {
              regex_match_statement {
                regex_string = "^(/login/?|/api/auth/signin(/[^/]*)?)$"

                field_to_match {
                  uri_path {}
                }

                text_transformation {
                  priority = 0
                  type     = "NORMALIZE_PATH"
                }
              }
            }
          }
        }
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "courtside-${var.environment}-sign-in-rate-limit"
      sampled_requests_enabled   = false
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "courtside-${var.environment}-web-acl"
    sampled_requests_enabled   = false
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
    origin_request_policy_id = aws_cloudfront_origin_request_policy.web.id
    cloudfront_web_acl_arn   = aws_wafv2_web_acl.web.arn
    server_actions           = "Attach the origin request policy to the uncached web behavior and enable routing.http.preserve_host_header.enabled on its origin ALB."
    sign_in_emails           = "Attach the web ACL to the CloudFront distribution; throttle by normalized email address in the application."
  }
}
