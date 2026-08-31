#!/bin/bash
# Provisions all shul website resources inside LocalStack (Community edition).
# Requires: awslocal CLI (`pip install awscli-local`) and LocalStack running
# (`docker compose up -d` using the accompanying docker-compose.yml).

set -e

echo "== Waiting for LocalStack to be ready =="
until curl -s http://localhost:4566/_localstack/health | grep -q '"s3": "available"'; do
  sleep 1
done

echo "== Creating S3 bucket for static site hosting =="
awslocal s3 mb s3://shul-website
awslocal s3 website s3://shul-website --index-document index.html --error-document error.html
awslocal s3api put-bucket-policy --bucket shul-website --policy '{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "PublicReadGetObject",
    "Effect": "Allow",
    "Principal": "*",
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::shul-website/*"
  }]
}'

echo "== Creating DynamoDB table: Events =="
awslocal dynamodb create-table \
  --table-name Events \
  --attribute-definitions AttributeName=eventId,AttributeType=S \
  --key-schema AttributeName=eventId,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST

echo "== Creating DynamoDB table: Pages =="
# One item per editable content section (about-intro, about-history,
# about-leadership, nashei-intro, nashei-committee, etc). Keyed by
# sectionKey so the admin panel and public pages can read/write a
# single section without touching the rest.
awslocal dynamodb create-table \
  --table-name Pages \
  --attribute-definitions AttributeName=sectionKey,AttributeType=S \
  --key-schema AttributeName=sectionKey,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST

echo "== Creating DynamoDB table: AdminUsers =="
awslocal dynamodb create-table \
  --table-name AdminUsers \
  --attribute-definitions AttributeName=email,AttributeType=S \
  --key-schema AttributeName=email,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST

echo "== Creating DynamoDB table: ScheduleRules =="
awslocal dynamodb create-table \
  --table-name ScheduleRules \
  --attribute-definitions AttributeName=ruleId,AttributeType=S \
  --key-schema AttributeName=ruleId,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST

echo "== Creating DynamoDB table: Shiurim =="
awslocal dynamodb create-table \
  --table-name Shiurim \
  --attribute-definitions AttributeName=shiurId,AttributeType=S \
  --key-schema AttributeName=shiurId,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST

echo "== Creating DynamoDB table: YomTovSchedules =="
awslocal dynamodb create-table \
  --table-name YomTovSchedules \
  --attribute-definitions AttributeName=yomTovId,AttributeType=S \
  --key-schema AttributeName=yomTovId,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST

echo "== Creating Route 53 hosted zone =="
awslocal route53 create-hosted-zone \
  --name shul-website.local \
  --caller-reference "$(date +%s)"

echo "== Verifying SES sender identity (for future donation receipts) =="
awslocal ses verify-email-identity --email-address donations@bmfshul.org

echo ""
echo "== Done. Resources created: =="
echo "  - S3 bucket:        shul-website (static hosting)"
echo "  - DynamoDB tables:   Events, Pages, AdminUsers"
echo "  - Route 53 zone:     shul-website.local"
echo "  - SES identity:      donations@bmfshul.org"
echo ""
echo "Next steps:"
echo "  1. Seed an admin user:  node functions/seed-admin.js you@bmfshul.org yourpassword"
echo "  2. Start the local API: npm run dev:api"
echo "  3. Start the site:      npm run dev"
