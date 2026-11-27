variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "jwt_secret" {
  description = "Secret used to sign admin JWTs. Pass via TF_VAR_jwt_secret, never commit it."
  type        = string
  sensitive   = true
}

variable "allowed_origins" {
  description = "Origins allowed by CORS on the API. Auth uses a Bearer header (no cookies), so '*' is safe; tighten to your Amplify/custom domain once known."
  type        = list(string)
  default     = ["*"]
}

variable "table_capacity" {
  description = "Provisioned RCU and WCU per table. 6 tables x 4 = 24 of the 25 always-free units."
  type        = number
  default     = 4
}

variable "reserved_concurrency" {
  description = "Cap on parallel Lambda executions (cost guard). -1 = unreserved. Brand-new accounts often have a total limit of 10, which blocks reserving; leave -1 in that case."
  type        = number
  default     = -1
}

variable "budget_email" {
  description = "Email that receives AWS Budgets alerts."
  type        = string
}

variable "monthly_budget_usd" {
  type    = number
  default = 5
}
