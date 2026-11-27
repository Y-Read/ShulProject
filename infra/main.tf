terraform {
  required_version = ">= 1.6"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 6.0" }
    archive = { source = "hashicorp/archive", version = "~> 2.4" }
  }
}

provider "aws" {
  region = var.aws_region
  default_tags { tags = { Project = "bmf-shul-website" } }
}

# ---------- DynamoDB (provisioned = covered by the always-free 25 RCU/WCU) ----------
locals {
  tables = {
    Events           = "eventId"
    Pages            = "sectionKey"
    AdminUsers       = "email"
    ScheduleRules    = "ruleId"
    Shiurim          = "shiurId"
    YomTovSchedules  = "yomTovId"
  }
}

resource "aws_dynamodb_table" "t" {
  for_each       = local.tables
  name           = each.key
  billing_mode   = "PROVISIONED"
  read_capacity  = var.table_capacity
  write_capacity = var.table_capacity
  hash_key       = each.value

  attribute {
    name = each.value
    type = "S"
  }

  point_in_time_recovery { enabled = false } # PITR is billed; keep off
}

# ---------- Lambda ----------
# Built by `npm run build:lambda` into infra/build/router/index.js
data "archive_file" "router" {
  type        = "zip"
  source_dir  = "${path.module}/build/router"
  output_path = "${path.module}/build/router.zip"
}

data "aws_iam_policy_document" "assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "lambda" {
  name               = "bmf-api-lambda"
  assume_role_policy = data.aws_iam_policy_document.assume.json
}

resource "aws_iam_role_policy_attachment" "logs" {
  role       = aws_iam_role.lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

data "aws_iam_policy_document" "ddb" {
  statement {
    actions   = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem", "dynamodb:Scan", "dynamodb:Query"]
    resources = [for t in aws_dynamodb_table.t : t.arn]
  }
}

resource "aws_iam_role_policy" "ddb" {
  name   = "dynamodb-access"
  role   = aws_iam_role.lambda.id
  policy = data.aws_iam_policy_document.ddb.json
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/aws/lambda/bmf-api"
  retention_in_days = 14
}

resource "aws_lambda_function" "api" {
  function_name    = "bmf-api"
  role             = aws_iam_role.lambda.arn
  runtime          = "nodejs22.x"
  handler          = "index.handler"
  filename         = data.archive_file.router.output_path
  source_code_hash = data.archive_file.router.output_base64sha256
  timeout          = 10
  memory_size      = 256
  reserved_concurrent_executions = var.reserved_concurrency

  environment {
    variables = {
      NODE_ENV   = "production"
      JWT_SECRET = var.jwt_secret # encrypted at rest; free (unlike Secrets Manager)
    }
  }

  depends_on = [aws_cloudwatch_log_group.api, aws_iam_role_policy_attachment.logs]
}

resource "aws_lambda_function_url" "api" {
  function_name      = aws_lambda_function.api.function_name
  authorization_type = "NONE"

  cors {
    allow_origins = var.allowed_origins
    allow_methods = ["GET", "POST", "PUT", "DELETE"]
    allow_headers = ["content-type", "authorization"]
    max_age       = 86400
  }
}

# Public Function URLs need BOTH permissions (AWS requirement for new URLs since late 2025).
resource "aws_lambda_permission" "url_public" {
  statement_id           = "AllowPublicInvokeFunctionUrl"
  action                 = "lambda:InvokeFunctionUrl"
  function_name          = aws_lambda_function.api.function_name
  principal              = "*"
  function_url_auth_type = "NONE"

  # Lambda allows only one permission change at a time: run after the URL
  # (which adds its own permission) and before the next permission.
  depends_on = [aws_lambda_function_url.api]
}

resource "aws_lambda_permission" "invoke_via_url" {
  statement_id             = "AllowPublicInvokeFunctionViaUrl"
  action                   = "lambda:InvokeFunction"
  function_name            = aws_lambda_function.api.function_name
  principal                = "*"
  invoked_via_function_url = true

  depends_on = [aws_lambda_permission.url_public]
}

# ---------- Budget alert ----------
resource "aws_budgets_budget" "monthly" {
  name         = "bmf-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.budget_email]
  }
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.budget_email]
  }
}
