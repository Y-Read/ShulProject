/**
 * Admin auth — JWT issued against the AdminUsers DynamoDB table.
 *
 * This is the real production auth approach (see project plan §3.4),
 * not a local-only mock: it was chosen specifically so admin login
 * stays fully testable on LocalStack's free Community edition, since
 * Cognito is a paid-tier feature there. The only prod-only addition
 * is API Gateway in front of these Lambdas for public HTTPS access.
 */

const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { GetCommand } = require("@aws-sdk/lib-dynamodb");
const { getDb } = require("./db");

const JWT_SECRET = process.env.JWT_SECRET || "local-dev-secret-change-me";
if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) {
  // Fail loudly rather than silently running production auth on a
  // guessable default secret.
  throw new Error("JWT_SECRET must be set in production.");
}

async function login(email, password) {
  const db = getDb();
  const result = await db.send(
    new GetCommand({ TableName: "AdminUsers", Key: { email } })
  );

  if (!result.Item) {
    return { ok: false, status: 401, error: "Invalid credentials" };
  }

  const valid = await bcrypt.compare(password, result.Item.passwordHash);
  if (!valid) {
    return { ok: false, status: 401, error: "Invalid credentials" };
  }

  const token = jwt.sign(
    { email, role: result.Item.role || "admin" },
    JWT_SECRET,
    { expiresIn: "8h" }
  );

  return { ok: true, token };
}

/** Verifies a Bearer token. Returns the decoded payload, or null. */
function verifyToken(authHeader) {
  const token = (authHeader || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

module.exports = { login, verifyToken };
