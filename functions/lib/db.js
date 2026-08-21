/**
 * DynamoDB client, environment-aware.
 *
 * Local dev (LocalStack): set AWS_ENDPOINT_URL=http://localhost:4566
 * Production (real AWS via Lambda): leave AWS_ENDPOINT_URL unset — the
 * SDK talks to real DynamoDB and picks up credentials from the Lambda
 * execution role automatically. No code change needed between the two;
 * only the environment differs.
 */

const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient } = require("@aws-sdk/lib-dynamodb");

function buildClient() {
  const isLocal = Boolean(process.env.AWS_ENDPOINT_URL);
  const raw = new DynamoDBClient({
    region: process.env.AWS_REGION || "us-east-1",
    ...(isLocal && {
      endpoint: process.env.AWS_ENDPOINT_URL,
      credentials: { accessKeyId: "test", secretAccessKey: "test" },
    }),
  });
  return DynamoDBDocumentClient.from(raw);
}

let cached = null;
function getDb() {
  if (!cached) cached = buildClient();
  return cached;
}

module.exports = { getDb };
