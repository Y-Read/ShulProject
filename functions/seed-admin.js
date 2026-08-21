/**
 * One-time helper to create an admin login.
 *
 * Usage (against LocalStack, for local dev):
 *   AWS_ENDPOINT_URL=http://localhost:4566 node functions/seed-admin.js you@bmfshul.org somepassword
 *
 * Usage (against real AWS, once deployed):
 *   node functions/seed-admin.js you@bmfshul.org somepassword
 *   (requires AWS credentials configured normally, e.g. via `aws configure`)
 */

const bcrypt = require("bcryptjs");
const { PutCommand } = require("@aws-sdk/lib-dynamodb");
const { getDb } = require("./lib/db");

async function main() {
  const [, , email, password, role = "admin"] = process.argv;
  if (!email || !password) {
    console.error("Usage: node functions/seed-admin.js <email> <password> [role]");
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const db = getDb();
  await db.send(
    new PutCommand({
      TableName: "AdminUsers",
      Item: { email, passwordHash, role },
    })
  );

  console.log(`Created admin user: ${email} (role: ${role})`);
}

main().catch((err) => {
  console.error("Failed to seed admin user:", err.message);
  process.exit(1);
});
