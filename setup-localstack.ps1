<#
.SYNOPSIS
  Provisions all shul website resources inside LocalStack (Community
  edition), using the lstk CLI. PowerShell equivalent of
  setup-localstack.sh - no bash or WSL required.

.DESCRIPTION
  Requires:
    - lstk installed and authenticated (lstk login already run) -
      https://docs.localstack.cloud/aws/tooling/lstk/
    - LocalStack already started: run 'lstk start' first
    - AWS CLI v2 installed and on PATH - lstk aws proxies to it, it
      doesn't replace it: https://awscli.amazonaws.com/AWSCLIV2.msi

  This uses 'lstk aws <command>' instead of 'aws --endpoint-url=...'
  with manually-set dummy credentials - lstk handles the endpoint,
  region, and auth automatically since it's already logged in.

.EXAMPLE
  .\setup-localstack.ps1
#>

$ErrorActionPreference = "Stop"

$Endpoint = "http://localhost:4566"

function Write-Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }
function Write-Warn2($msg) { Write-Host "!! $msg" -ForegroundColor Yellow }

# --- Check lstk and aws are both installed ---
# (lstk proxies to the host aws CLI - it doesn't replace it.)
if (-not (Get-Command lstk -ErrorAction SilentlyContinue)) {
    throw "lstk not found. Install it (brew install localstack/tap/lstk, or via npm) then run 'lstk login'."
}
if (-not (Get-Command aws -ErrorAction SilentlyContinue)) {
    throw "AWS CLI not found. lstk aws proxies to the host aws CLI, so it's still required. Install it from https://awscli.amazonaws.com/AWSCLIV2.msi"
}

# --- Wait for LocalStack to be ready ---
# NOTE: earlier versions of this script checked $health.services.s3
# specifically, but LocalStack lazy-loads services on first use, so s3
# may not show "available" in the health JSON even when the container
# itself is genuinely up and ready. Checking for any successful HTTP
# response is more reliable across versions.
# --- Wait for LocalStack to be ready ---
# NOTE: earlier versions of this check used $health.services.s3, which
# doesn't work reliably since LocalStack lazy-loads services. It was
# then switched to Invoke-WebRequest, but that can hang/fail on some
# Windows setups (proxy auto-detection, IPv6-first resolution, WinINet
# quirks) even when the endpoint is genuinely reachable - confirmed by
# curl.exe succeeding on the same URL where Invoke-WebRequest didn't.
# Using curl.exe directly (the real binary, not PowerShell's `curl`
# alias for Invoke-WebRequest) sidesteps that entirely.
Write-Step "Waiting for LocalStack to be ready (run 'lstk start' first if this hangs)..."
$curlExe = Get-Command curl.exe -ErrorAction SilentlyContinue
if (-not $curlExe) {
    throw "curl.exe not found on PATH. It ships with Windows 10/11 by default - if it's missing, something unusual is going on with this machine's PATH."
}

$ready = $false
for ($i = 0; $i -lt 60; $i++) {
    $statusCode = & curl.exe -s -o NUL -w "%{http_code}" --max-time 2 "$Endpoint/_localstack/health" 2>$null
    if ($statusCode -eq "200") { $ready = $true; break }
    Start-Sleep -Seconds 1
}
if (-not $ready) {
    throw "LocalStack didn't become ready in time. Run 'lstk start' first, then re-run this script."
}

# --- S3 bucket for static site hosting ---
Write-Step "Creating S3 bucket for static site hosting..."
lstk aws s3 mb s3://shul-website 2>&1 | Out-Null
lstk aws s3 website s3://shul-website --index-document index.html --error-document error.html

# Passed inline (not via a temp file) deliberately: Out-File -Encoding
# utf8 on Windows PowerShell writes a UTF-8 BOM by default, which lands
# before the opening brace and makes AWS's JSON parser reject the
# policy with "first byte must be an opening brace". Inner quotes are
# backslash-escaped for the same reason as the DynamoDB calls below -
# PowerShell can strip plain embedded double-quotes when passing args
# to a native executable.
$bucketPolicyJson = '{\"Version\":\"2012-10-17\",\"Statement\":[{\"Sid\":\"PublicReadGetObject\",\"Effect\":\"Allow\",\"Principal\":\"*\",\"Action\":\"s3:GetObject\",\"Resource\":\"arn:aws:s3:::shul-website/*\"}]}'
lstk aws s3api put-bucket-policy --bucket shul-website --policy $bucketPolicyJson

# --- DynamoDB tables ---
# NOTE: JSON args use backslash-escaped inner quotes (\"..\") rather
# than bare double quotes. Windows PowerShell can strip plain embedded
# double-quotes when reconstructing the command line for a native exe
# (here, the real aws CLI underneath lstk) - AWS's own docs recommend
# this exact backslash-escaping workaround for PowerShell users.
Write-Step "Creating DynamoDB table: Events..."
lstk aws dynamodb create-table `
    --table-name Events `
    --attribute-definitions '[{\"AttributeName\":\"eventId\",\"AttributeType\":\"S\"}]' `
    --key-schema '[{\"AttributeName\":\"eventId\",\"KeyType\":\"HASH\"}]' `
    --billing-mode PAY_PER_REQUEST | Out-Null

Write-Step "Creating DynamoDB table: Pages..."
lstk aws dynamodb create-table `
    --table-name Pages `
    --attribute-definitions '[{\"AttributeName\":\"sectionKey\",\"AttributeType\":\"S\"}]' `
    --key-schema '[{\"AttributeName\":\"sectionKey\",\"KeyType\":\"HASH\"}]' `
    --billing-mode PAY_PER_REQUEST | Out-Null

Write-Step "Creating DynamoDB table: AdminUsers..."
lstk aws dynamodb create-table `
    --table-name AdminUsers `
    --attribute-definitions '[{\"AttributeName\":\"email\",\"AttributeType\":\"S\"}]' `
    --key-schema '[{\"AttributeName\":\"email\",\"KeyType\":\"HASH\"}]' `
    --billing-mode PAY_PER_REQUEST | Out-Null

Write-Step "Creating DynamoDB table: ScheduleRules..."
lstk aws dynamodb create-table `
    --table-name ScheduleRules `
    --attribute-definitions '[{\"AttributeName\":\"ruleId\",\"AttributeType\":\"S\"}]' `
    --key-schema '[{\"AttributeName\":\"ruleId\",\"KeyType\":\"HASH\"}]' `
    --billing-mode PAY_PER_REQUEST | Out-Null

Write-Step "Creating DynamoDB table: Shiurim..."
lstk aws dynamodb create-table `
    --table-name Shiurim `
    --attribute-definitions '[{\"AttributeName\":\"shiurId\",\"AttributeType\":\"S\"}]' `
    --key-schema '[{\"AttributeName\":\"shiurId\",\"KeyType\":\"HASH\"}]' `
    --billing-mode PAY_PER_REQUEST | Out-Null

Write-Step "Creating DynamoDB table: YomTovSchedules..."
lstk aws dynamodb create-table `
    --table-name YomTovSchedules `
    --attribute-definitions '[{\"AttributeName\":\"yomTovId\",\"AttributeType\":\"S\"}]' `
    --key-schema '[{\"AttributeName\":\"yomTovId\",\"KeyType\":\"HASH\"}]' `
    --billing-mode PAY_PER_REQUEST | Out-Null

# --- Route 53 ---
Write-Step "Creating Route 53 hosted zone..."
$callerRef = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds().ToString()
lstk aws route53 create-hosted-zone --name shul-website.local --caller-reference $callerRef | Out-Null

# --- SES ---
Write-Step "Verifying SES sender identity (for future donation receipts)..."
lstk aws ses verify-email-identity --email-address donations@bmfshul.org | Out-Null

Write-Host ""
Write-Host "Done. Resources created:" -ForegroundColor Green
Write-Host "  - S3 bucket:        shul-website (static hosting)"
Write-Host "  - DynamoDB tables:  Events, Pages, AdminUsers"
Write-Host "  - Route 53 zone:    shul-website.local"
Write-Host "  - SES identity:     donations@bmfshul.org"
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Green
Write-Host '  1. Seed an admin user:'
Write-Host '     $env:AWS_ENDPOINT_URL = "http://localhost:4566"'
Write-Host '     npm run seed:admin -- you@bmfshul.org yourpassword'
Write-Host '  2. Start everything:'
Write-Host '     npm run dev:full'
Write-Host ""
Write-Warn2 "Re-running this script on an already-provisioned LocalStack will show 'already exists' errors for tables/bucket/zone - that's expected and harmless, everything else will still complete."
