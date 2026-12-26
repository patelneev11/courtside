variable "environment" {
  type = string
  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "Use dev, staging, or prod."
  }
}

variable "aws_region" {
  type = string
}

variable "aws_account_id" {
  type = string
  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "Supply the intended environment's 12-digit AWS account ID."
  }
}

variable "monthly_budget_usd" {
  type = number
  validation {
    condition     = var.monthly_budget_usd > 0
    error_message = "Supply a positive monthly AWS budget in USD."
  }
}

variable "budget_alert_email" {
  type = string
}

variable "sign_in_requests_per_5_minutes" {
  type = number
  validation {
    condition     = var.sign_in_requests_per_5_minutes >= 10 && var.sign_in_requests_per_5_minutes <= 2000000000 && floor(var.sign_in_requests_per_5_minutes) == var.sign_in_requests_per_5_minutes
    error_message = "Supply a whole-number rate limit from 10 to 2000000000 requests per IP."
  }
}
