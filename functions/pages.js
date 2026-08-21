const { GetCommand, PutCommand, ScanCommand } = require("@aws-sdk/lib-dynamodb");
const { getDb } = require("./lib/db");
const { verifyToken } = require("./lib/auth");

const TABLE = "Pages";

async function getPage(sectionKey) {
  if (!sectionKey) return { ok: false, status: 400, error: "sectionKey is required" };
  const db = getDb();
  const result = await db.send(
    new GetCommand({ TableName: TABLE, Key: { sectionKey } })
  );
  // Not found isn't an error here — the calling page falls back to its
  // own static default content until an admin sets this section.
  return { ok: true, section: result.Item || null };
}

async function listPages() {
  const db = getDb();
  const result = await db.send(new ScanCommand({ TableName: TABLE }));
  return { ok: true, sections: result.Items || [] };
}

async function updatePage(authHeader, sectionKey, content) {
  const admin = verifyToken(authHeader);
  if (!admin) return { ok: false, status: 401, error: "Unauthorized" };
  if (!sectionKey) return { ok: false, status: 400, error: "sectionKey is required" };
  if (typeof content !== "string") {
    return { ok: false, status: 400, error: "content must be a string" };
  }

  const item = {
    sectionKey,
    content,
    updatedAt: new Date().toISOString(),
    updatedBy: admin.email,
  };

  const db = getDb();
  await db.send(new PutCommand({ TableName: TABLE, Item: item }));
  return { ok: true, section: item };
}

/** Lambda handler (API Gateway proxy integration shape), for prod.
 *  GET /pages           -> listPages
 *  GET /pages/{key}      -> getPage
 *  PUT /pages/{key}      -> updatePage */
async function handler(event) {
  const method = event.httpMethod;
  const key = event.pathParameters && event.pathParameters.key;
  const authHeader = (event.headers && (event.headers.Authorization || event.headers.authorization)) || "";
  const body = event.body ? JSON.parse(event.body) : {};

  let result;
  if (method === "GET" && key) {
    result = await getPage(key);
  } else if (method === "GET") {
    result = await listPages();
  } else if (method === "PUT" && key) {
    result = await updatePage(authHeader, key, body.content);
  } else {
    result = { ok: false, status: 405, error: "Method not allowed" };
  }

  return {
    statusCode: result.ok ? 200 : result.status,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(result.ok ? result : { error: result.error }),
  };
}

module.exports = { getPage, listPages, updatePage, handler };
