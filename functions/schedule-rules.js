const { randomUUID } = require("crypto");
const {
  ScanCommand,
  PutCommand,
  DeleteCommand,
} = require("@aws-sdk/lib-dynamodb");
const { getDb } = require("./lib/db");
const { verifyToken } = require("./lib/auth");

const TABLE = "ScheduleRules";

/**
 * Rule shape (see src/js/zmanim.js for the evaluation engine that
 * consumes these):
 *   ruleId, label, service, daysOfWeek: number[] (0=Sun..6=Sat),
 *   computeType: "fixed" | "offsetShkia" | "offsetCandleLighting" |
 *                "offsetEndOfShabbos" | "offsetLatestWeekdayShkia",
 *   fixedTime, offsetMinutes, roundToMinutes, roundDirection,
 *   maarivOffsetMinutes (only used on "offsetLatestWeekdayShkia" rules,
 *     the weekday Mincha/Maariv pairing),
 *   effective: { type: "always" } | { type: "gregorian", startMonth,
 *     startDay, endMonth, endDay } | { type: "hebrew", startHebrewMonth,
 *     endHebrewMonth }
 */

async function listRules() {
  const db = getDb();
  const result = await db.send(new ScanCommand({ TableName: TABLE }));
  return { ok: true, rules: result.Items || [] };
}

async function createRule(authHeader, data) {
  const admin = verifyToken(authHeader);
  if (!admin) return { ok: false, status: 401, error: "Unauthorized" };
  if (!data || !data.label || !data.service || !data.computeType) {
    return { ok: false, status: 400, error: "label, service, and computeType are required" };
  }

  const item = {
    ruleId: randomUUID(),
    label: data.label,
    service: data.service,
    daysOfWeek: Array.isArray(data.daysOfWeek) ? data.daysOfWeek : [],
    computeType: data.computeType,
    fixedTime: data.fixedTime || null,
    offsetMinutes: typeof data.offsetMinutes === "number" ? data.offsetMinutes : null,
    roundToMinutes: typeof data.roundToMinutes === "number" ? data.roundToMinutes : null,
    roundDirection: data.roundDirection || null,
    maarivOffsetMinutes:
      typeof data.maarivOffsetMinutes === "number" ? data.maarivOffsetMinutes : null,
    effective: data.effective || { type: "always" },
    updatedAt: new Date().toISOString(),
    updatedBy: admin.email,
  };

  const db = getDb();
  await db.send(new PutCommand({ TableName: TABLE, Item: item }));
  return { ok: true, rule: item };
}

async function updateRule(authHeader, ruleId, data) {
  const admin = verifyToken(authHeader);
  if (!admin) return { ok: false, status: 401, error: "Unauthorized" };
  if (!ruleId) return { ok: false, status: 400, error: "ruleId is required" };

  // Full-item overwrite (simpler and safer here than a partial
  // UpdateExpression, since effective/daysOfWeek are nested structures
  // that are easiest to just replace wholesale from the form).
  const item = {
    ruleId,
    label: data.label,
    service: data.service,
    daysOfWeek: Array.isArray(data.daysOfWeek) ? data.daysOfWeek : [],
    computeType: data.computeType,
    fixedTime: data.fixedTime || null,
    offsetMinutes: typeof data.offsetMinutes === "number" ? data.offsetMinutes : null,
    roundToMinutes: typeof data.roundToMinutes === "number" ? data.roundToMinutes : null,
    roundDirection: data.roundDirection || null,
    maarivOffsetMinutes:
      typeof data.maarivOffsetMinutes === "number" ? data.maarivOffsetMinutes : null,
    effective: data.effective || { type: "always" },
    updatedAt: new Date().toISOString(),
    updatedBy: admin.email,
  };

  const db = getDb();
  await db.send(new PutCommand({ TableName: TABLE, Item: item }));
  return { ok: true, rule: item };
}

async function deleteRule(authHeader, ruleId) {
  const admin = verifyToken(authHeader);
  if (!admin) return { ok: false, status: 401, error: "Unauthorized" };
  if (!ruleId) return { ok: false, status: 400, error: "ruleId is required" };

  const db = getDb();
  await db.send(new DeleteCommand({ TableName: TABLE, Key: { ruleId } }));
  return { ok: true };
}

/** Lambda handler (API Gateway proxy integration shape), for prod. */
async function handler(event) {
  const method = event.httpMethod;
  const id = event.pathParameters && event.pathParameters.id;
  const authHeader = (event.headers && (event.headers.Authorization || event.headers.authorization)) || "";
  const body = event.body ? JSON.parse(event.body) : {};

  let result;
  if (method === "GET") {
    result = await listRules();
  } else if (method === "POST") {
    result = await createRule(authHeader, body);
  } else if (method === "PUT") {
    result = await updateRule(authHeader, id, body);
  } else if (method === "DELETE") {
    result = await deleteRule(authHeader, id);
  } else {
    result = { ok: false, status: 405, error: "Method not allowed" };
  }

  return {
    statusCode: result.ok ? 200 : result.status,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(result.ok ? result : { error: result.error }),
  };
}

module.exports = { listRules, createRule, updateRule, deleteRule, handler };
