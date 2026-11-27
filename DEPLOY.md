# Deploying BMF to AWS (Amplify Hosting + Terraform backend)

Frontend = Amplify Hosting (builds from GitHub). Backend = Terraform: 6 DynamoDB tables,
one Lambda (`functions/router.js`) behind a public Lambda Function URL, a budget alert.
All commands are Windows PowerShell, run from the project root unless noted.

## 0. One-time installs
```powershell
winget install Hashicorp.Terraform
winget install Amazon.AWSCLI
# close and reopen PowerShell, then:
terraform -version
aws --version
```

## 1. AWS credentials (NOT the root user)
In the AWS console: IAM -> Users -> create a user (e.g. `terraform-admin`) with
`AdministratorAccess` -> Security credentials -> create an access key (CLI use). Then:
```powershell
aws configure          # paste key, secret; region us-east-1; output json
aws sts get-caller-identity
```
Important: `AWS_ENDPOINT_URL` must NOT be set in this shell (it points tools at LocalStack):
```powershell
Remove-Item Env:AWS_ENDPOINT_URL -ErrorAction SilentlyContinue
```

## 2. Build the Lambda bundle and deploy the backend
```powershell
npm install
npm run build:lambda
cd infra
Copy-Item terraform.tfvars.example terraform.tfvars   # edit budget_email if needed
$env:TF_VAR_jwt_secret = -join ((48..57)+(65..90)+(97..122) | Get-Random -Count 48 | % {[char]$_})
terraform init
terraform plan
terraform apply
```
Keep the same PowerShell window (or save the secret somewhere safe): re-running
`terraform apply` later needs the SAME `TF_VAR_jwt_secret`, or every admin is logged out.

Copy the `api_base` output (https://xxxx.lambda-url.us-east-1.on.aws/api).
Confirm an empty list comes back:
```powershell
curl.exe (terraform output -raw api_base)/events
```
Expected: `[]`

## 3. Seed the real database (admin user + schedule rules)
```powershell
cd ..
$env:AWS_REGION = "us-east-1"
node functions/seed-admin.js you@bmfshul.org "a-strong-password"
npm run seed:schedule-rules
```
(Review the schedule rules afterwards in the admin panel: the Friday-summer dates are
fixed to the seed year, and Late Weekday Ma'ariv needs a winter date range.)

## 4. Amplify Hosting
1. Push this branch to GitHub (`git push -u origin feature/init`).
2. AWS console -> AWS Amplify -> Create new app -> GitHub -> authorize -> pick
   `Y-Read/ShulProject` and the branch to deploy.
3. Amplify detects `amplify.yml` (build `npm run build`, output `dist`).
4. Before the first build: App settings -> Environment variables -> add
   `VITE_API_BASE` = the `api_base` value from step 2. Save.
5. Deploy. You get a `https://<branch>.<id>.amplifyhosting.com`-style URL with HTTPS.
6. Do NOT add the SPA catch-all rewrite; this site has real .html pages.

Any change to `VITE_API_BASE` needs a redeploy (it is baked in at build time).

## 5. Verify
Open the Amplify URL: zmanim page loads schedule; `/admin.html` -> log in with the
seeded user -> add an event -> refresh events page.

## 6. Cost guard rails
- Budget alert is created by Terraform (confirm the subscription email AWS sends).
- Account -> Billing -> turn on "Free tier usage alerts".
- The API is public: anyone with the URL can call it (reads are public by design;
  writes need a JWT). If traffic ever spikes, set `reserved_concurrency` in
  `terraform.tfvars` (only works once the account's Lambda concurrency limit is above 10).

## Updating later
- Frontend: push to GitHub; Amplify rebuilds.
- Backend code: `npm run build:lambda; cd infra; terraform apply`.

## Tear down
`cd infra; terraform destroy` (deletes the tables and their data) and delete the Amplify app.
