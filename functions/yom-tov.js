const { randomUUID } = require("crypto");
const {
  ScanCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
} = require("@aws-sdk/lib-dynamodb");
const { getDb } = require("./lib/db");
const { verifyToken } = require("./lib/auth");

const TABLE = "YomTovSchedules";

/**
 * Kept intentionally simple: Yom Tov davening times shift every year
 * and vary a lot in structure (Rosh Hashana has two days and Musaf;
 * Yom Kippur has Kol Nidrei and Neilah; Sukkot has Hoshana Rabbah;
 * etc.) so rather than modeling every holiday's service structure,
 * each entry is just a holiday name + date range + free-form
 * multi-line schedule text the admin writes out directly (one
 * "Label: Time" per line is the natural way to use it, but nothing
 * enforces that format).
 */

async function listSchedules() {
  const db = getDb();
  const result = await db.send(new ScanCommand({ TableName: TABLE }));
  const items = (result.Items || []).sort((a, b) =>
    (a.sortDate || "").localeCompare(b.sortDate || "")
  );
  return { ok: true, schedules: items };
}

async function createSchedule(authHeader, data) {
  const admin = verifyToken(authHeader);
  if (!admin) return { ok: false, status: 401, error: "Unauthorized" };

  const { holidayName, dateRangeLabel, sortDate, scheduleText } = data || {};
  if (!holidayName) {
    return { ok: false, status: 400, error: "holidayName is required" };
  }

  const item = {
    yomTovId: randomUUID(),
    holidayName,
    dateRangeLabel: dateRangeLabel || "",
    sortDate: sortDate || "", // ISO yyyy-mm-dd, used only to order the list
    scheduleText: scheduleText || "",
    createdAt: new Date().toISOString(),
  };

  const db = getDb();
  await db.send(new PutCommand({ TableName: TABLE, Item: item }));
  return { ok: true, schedule: item };
}

async function updateSchedule(authHeader, yomTovId, data) {
  const admin = verifyToken(authHeader);
  if (!admin) return { ok: false, status: 401, error: "Unauthorized" };
  if (!yomTovId) return { ok: false, status: 400, error: "yomTovId is required" };

  const fields = ["holidayName", "dateRangeLabel", "sortDate", "scheduleText"];
  const updates = [];
  const names = {};
  const values = {};
  for (const f of fields) {
    if (data[f] !== undefined) {
      updates.push(`#${f} = :${f}`);
      names[`#${f}`] = f;
      values[`:${f}`] = data[f];
    }
  }
  if (updates.length === 0) {
    return { ok: false, status: 400, error: "No fields to update" };
  }

  const db = getDb();
  const result = await db.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: { yomTovId },
      UpdateExpression: `SET ${updates.join(", ")}`,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ReturnValues: "ALL_NEW",
    })
  );
  return { ok: true, schedule: result.Attributes };
}

async function deleteSchedule(authHeader, yomTovId) {
  const admin = verifyToken(authHeader);
  if (!admin) return { ok: false, status: 401, error: "Unauthorized" };
  if (!yomTovId) return { ok: false, status: 400, error: "yomTovId is required" };

  const db = getDb();
  await db.send(new DeleteCommand({ TableName: TABLE, Key: { yomTovId } }));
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
    result = await listSchedules();
  } else if (method === "POST") {
    result = await createSchedule(authHeader, body);
  } else if (method === "PUT") {
    result = await updateSchedule(authHeader, id, body);
  } else if (method === "DELETE") {
    result = await deleteSchedule(authHeader, id);
  } else {
    result = { ok: false, status: 405, error: "Method not allowed" };
  }

  return {
    statusCode: result.ok ? 200 : result.status,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(result.ok ? result : { error: result.error }),
  };
}

module.exports = { listSchedules, createSchedule, updateSchedule, deleteSchedule, handler };
