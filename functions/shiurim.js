const { randomUUID } = require("crypto");
const {
  ScanCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
} = require("@aws-sdk/lib-dynamodb");
const { getDb } = require("./lib/db");
const { verifyToken } = require("./lib/auth");

const TABLE = "Shiurim";

async function listShiurim() {
  const db = getDb();
  const result = await db.send(new ScanCommand({ TableName: TABLE }));
  return { ok: true, shiurim: result.Items || [] };
}

async function createShiur(authHeader, data) {
  const admin = verifyToken(authHeader);
  if (!admin) return { ok: false, status: 401, error: "Unauthorized" };

  const { title, schedule, maggidShiur, location, notes } = data || {};
  if (!title || !schedule) {
    return { ok: false, status: 400, error: "title and schedule are required" };
  }

  const item = {
    shiurId: randomUUID(),
    title,
    schedule, // free text, e.g. "Sunday 8:00 AM" or "Nightly after Maariv"
    maggidShiur: maggidShiur || "",
    location: location || "",
    notes: notes || "",
    createdAt: new Date().toISOString(),
  };

  const db = getDb();
  await db.send(new PutCommand({ TableName: TABLE, Item: item }));
  return { ok: true, shiur: item };
}

async function updateShiur(authHeader, shiurId, data) {
  const admin = verifyToken(authHeader);
  if (!admin) return { ok: false, status: 401, error: "Unauthorized" };
  if (!shiurId) return { ok: false, status: 400, error: "shiurId is required" };

  const fields = ["title", "schedule", "maggidShiur", "location", "notes"];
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
      Key: { shiurId },
      UpdateExpression: `SET ${updates.join(", ")}`,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ReturnValues: "ALL_NEW",
    })
  );
  return { ok: true, shiur: result.Attributes };
}

async function deleteShiur(authHeader, shiurId) {
  const admin = verifyToken(authHeader);
  if (!admin) return { ok: false, status: 401, error: "Unauthorized" };
  if (!shiurId) return { ok: false, status: 400, error: "shiurId is required" };

  const db = getDb();
  await db.send(new DeleteCommand({ TableName: TABLE, Key: { shiurId } }));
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
    result = await listShiurim();
  } else if (method === "POST") {
    result = await createShiur(authHeader, body);
  } else if (method === "PUT") {
    result = await updateShiur(authHeader, id, body);
  } else if (method === "DELETE") {
    result = await deleteShiur(authHeader, id);
  } else {
    result = { ok: false, status: 405, error: "Method not allowed" };
  }

  return {
    statusCode: result.ok ? 200 : result.status,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(result.ok ? result : { error: result.error }),
  };
}

module.exports = { listShiurim, createShiur, updateShiur, deleteShiur, handler };
