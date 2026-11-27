/**
 * Production entry point: ONE Lambda behind ONE Lambda Function URL.
 * Mirrors server/local-server.js route-for-route, but reads the Function URL
 * (payload format v2) event instead of Express req/res.
 *
 * CORS is configured on the Function URL itself (infra/main.tf), so this
 * handler deliberately sets no CORS headers (duplicates would break browsers).
 */
const loginFn = require("./login");
const eventsFn = require("./events");
const pagesFn = require("./pages");
const scheduleRulesFn = require("./schedule-rules");
const shiurimFn = require("./shiurim");
const yomTovFn = require("./yom-tov");

function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

// Same response shaping as local-server.js for the {ok,status,error} results.
function respond(result) {
  return result.ok ? json(200, result) : json(result.status || 500, { error: result.error });
}

// CRUD resources that share the same shape (list public; writes need auth).
const RESOURCES = {
  events: { list: eventsFn.listEvents, create: eventsFn.createEvent, update: eventsFn.updateEvent, remove: eventsFn.deleteEvent },
  "schedule-rules": { list: scheduleRulesFn.listRules, create: scheduleRulesFn.createRule, update: scheduleRulesFn.updateRule, remove: scheduleRulesFn.deleteRule },
  shiurim: { list: shiurimFn.listShiurim, create: shiurimFn.createShiur, update: shiurimFn.updateShiur, remove: shiurimFn.deleteShiur },
  "yom-tov": { list: yomTovFn.listSchedules, create: yomTovFn.createSchedule, update: yomTovFn.updateSchedule, remove: yomTovFn.deleteSchedule },
};

async function route(method, segments, auth, body) {
  const [resource, id] = segments;

  if (resource === "login" && method === "POST" && !id) {
    const r = await loginFn.loginApi(body);
    return r.ok ? json(200, { token: r.token }) : json(r.status || 401, { error: r.error });
  }

  if (resource === "pages") {
    if (method === "GET" && !id) return json(200, await pagesFn.listPages());
    if (method === "GET") return respond(await pagesFn.getPage(id));
    if (method === "PUT" && id) return respond(await pagesFn.updatePage(auth, id, body && body.content));
    return null;
  }

  const r = RESOURCES[resource];
  if (!r) return null;
  if (method === "GET" && !id) return json(200, await r.list());
  if (method === "POST" && !id) return respond(await r.create(auth, body));
  if (method === "PUT" && id) return respond(await r.update(auth, id, body));
  if (method === "DELETE" && id) return respond(await r.remove(auth, id));
  return null;
}

async function handler(event) {
  try {
    const method = event.requestContext.http.method;
    if (method === "OPTIONS") return { statusCode: 204 }; // normally answered by the Function URL CORS layer

    const segments = (event.rawPath || "/")
      .replace(/^\/api(\/|$)/, "/")
      .split("/")
      .filter(Boolean)
      .map(decodeURIComponent);

    let body = {};
    if (event.body) {
      const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
      try { body = JSON.parse(raw); } catch { return json(400, { error: "Invalid JSON body" }); }
    }

    const auth = (event.headers && (event.headers.authorization || event.headers.Authorization)) || "";
    const res = await route(method, segments, auth, body);
    return res || json(404, { error: "Not found" });
  } catch (err) {
    console.error(err);
    return json(500, { error: "Internal server error" });
  }
}

module.exports = { handler };
