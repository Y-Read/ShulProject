output "api_base" {
  description = "Set this as VITE_API_BASE in Amplify."
  value       = "${trimsuffix(aws_lambda_function_url.api.function_url, "/")}/api"
}
