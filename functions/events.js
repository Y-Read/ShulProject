const { randomUUID } = require("crypto");
const {
  ScanCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
} = require("@aws-sdk/lib-dynamodb");
const { getDb } = require("./lib/db");
const { verifyToken } = require("./lib/auth");

const TABLE = "Events";

async function listEvents() {
  const db = getDb();
  const result = await db.send(new ScanCommand({ TableName: TABLE }));
  const items = (result.Items || []).sort((a, b) =>
    (a.date || "").localeCompare(b.date || "")
  );
  return { ok: true, events: items };
}

async function createEvent(authHeader, data) {
  const admin = verifyToken(authHeader);
  if (!admin) return { ok: false, status: 401, error: "Unauthorized" };

  const { title, date, time, category, description, audienceNashei } = data || {};
  if (!title || !date) {
    return { ok: false, status: 400, error: "title and date are required" };
  }

  const item = {
    eventId: randomUUID(),
    title,
    date, // ISO yyyy-mm-dd
    time: time || "",
    category: category || "General",
    description: description || "",
    audienceNashei: Boolean(audienceNashei),
    createdAt: new Date().toISOString(),
  };

  const db = getDb();
  await db.send(new PutCommand({ TableName: TABLE, Item: item }));
  return { ok: true, event: item };
}

async function updateEvent(authHeader, eventId, data) {
  const admin = verifyToken(authHeader);
  if (!admin) return { ok: false, status: 401, error: "Unauthorized" };
  if (!eventId) return { ok: false, status: 400, error: "eventId is required" };

  const fields = ["title", "date", "time", "category", "description", "audienceNashei"];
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
      Key: { eventId },
      UpdateExpression: `SET ${updates.join(", ")}`,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ReturnValues: "ALL_NEW",
    })
  );
  return { ok: true, event: result.Attributes };
}

async function deleteEvent(authHeader, eventId) {
  const admin = verifyToken(authHeader);
  if (!admin) return { ok: false, status: 401, error: "Unauthorized" };
  if (!eventId) return { ok: false, status: 400, error: "eventId is required" };

  const db = getDb();
  await db.send(new DeleteCommand({ TableName: TABLE, Key: { eventId } }));
  return { ok: true };
}

/** Lambda handler (API Gateway proxy integration shape), for prod.
 *  Routes on event.httpMethod + event.pathParameters.id. */
async function handler(event) {
  const method = event.httpMethod;
  const id = event.pathParameters && event.pathParameters.id;
  const authHeader = (event.headers && (event.headers.Authorization || event.headers.authorization)) || "";
  const body = event.body ? JSON.parse(event.body) : {};

  let result;
  if (method === "GET") {
    result = await listEvents();
  } else if (method === "POST") {
    result = await createEvent(authHeader, body);
  } else if (method === "PUT") {
    result = await updateEvent(authHeader, id, body);
  } else if (method === "DELETE") {
    result = await deleteEvent(authHeader, id);
  } else {
    result = { ok: false, status: 405, error: "Method not allowed" };
  }

  return {
    statusCode: result.ok ? 200 : result.status,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(result.ok ? result : { error: result.error }),
  };
}

module.exports = { listEvents, createEvent, updateEvent, deleteEvent, handler };
