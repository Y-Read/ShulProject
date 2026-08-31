/**
 * Local dev API server. Wraps the same handler logic that will run as
 * real Lambdas in production, exposing it over plain HTTP on
 * localhost so the Vite frontend can call it directly during
 * development. This is the "thin Express wrapper" mentioned in the
 * project plan — it exists because API Gateway isn't available on
 * LocalStack's free Community edition, not because the business logic
 * differs between local and prod.
 *
 * Run with: npm run dev:api
 * (requires LocalStack running — see docker-compose.yml / setup-localstack.sh)
 */

const express = require("express");
const cors = require("cors");

const loginFn = require("../functions/login");
const eventsFn = require("../functions/events");
const pagesFn = require("../functions/pages");
const scheduleRulesFn = require("../functions/schedule-rules");
const shiurimFn = require("../functions/shiurim");
const yomTovFn = require("../functions/yom-tov");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.API_PORT || 4000;

// --- Auth ---
app.post("/api/login", async (req, res) => {
  const result = await loginFn.loginApi(req.body);
  res.status(result.ok ? 200 : result.status).json(
    result.ok ? { token: result.token } : { error: result.error }
  );
});

// --- Events ---
app.get("/api/events", async (req, res) => {
  const result = await eventsFn.listEvents();
  res.status(200).json(result);
});

app.post("/api/events", async (req, res) => {
  const result = await eventsFn.createEvent(req.headers.authorization, req.body);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

app.put("/api/events/:id", async (req, res) => {
  const result = await eventsFn.updateEvent(req.headers.authorization, req.params.id, req.body);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

app.delete("/api/events/:id", async (req, res) => {
  const result = await eventsFn.deleteEvent(req.headers.authorization, req.params.id);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

// --- Pages ---
app.get("/api/pages", async (req, res) => {
  const result = await pagesFn.listPages();
  res.status(200).json(result);
});

app.get("/api/pages/:key", async (req, res) => {
  const result = await pagesFn.getPage(req.params.key);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

app.put("/api/pages/:key", async (req, res) => {
  const result = await pagesFn.updatePage(req.headers.authorization, req.params.key, req.body.content);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

// --- Schedule Rules ---
app.get("/api/schedule-rules", async (req, res) => {
  const result = await scheduleRulesFn.listRules();
  res.status(200).json(result);
});

app.post("/api/schedule-rules", async (req, res) => {
  const result = await scheduleRulesFn.createRule(req.headers.authorization, req.body);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

app.put("/api/schedule-rules/:id", async (req, res) => {
  const result = await scheduleRulesFn.updateRule(req.headers.authorization, req.params.id, req.body);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

app.delete("/api/schedule-rules/:id", async (req, res) => {
  const result = await scheduleRulesFn.deleteRule(req.headers.authorization, req.params.id);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

// --- Shiurim ---
app.get("/api/shiurim", async (req, res) => {
  const result = await shiurimFn.listShiurim();
  res.status(200).json(result);
});

app.post("/api/shiurim", async (req, res) => {
  const result = await shiurimFn.createShiur(req.headers.authorization, req.body);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

app.put("/api/shiurim/:id", async (req, res) => {
  const result = await shiurimFn.updateShiur(req.headers.authorization, req.params.id, req.body);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

app.delete("/api/shiurim/:id", async (req, res) => {
  const result = await shiurimFn.deleteShiur(req.headers.authorization, req.params.id);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

// --- Yom Tov Schedules ---
app.get("/api/yom-tov", async (req, res) => {
  const result = await yomTovFn.listSchedules();
  res.status(200).json(result);
});

app.post("/api/yom-tov", async (req, res) => {
  const result = await yomTovFn.createSchedule(req.headers.authorization, req.body);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

app.put("/api/yom-tov/:id", async (req, res) => {
  const result = await yomTovFn.updateSchedule(req.headers.authorization, req.params.id, req.body);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

app.delete("/api/yom-tov/:id", async (req, res) => {
  const result = await yomTovFn.deleteSchedule(req.headers.authorization, req.params.id);
  res.status(result.ok ? 200 : result.status).json(result.ok ? result : { error: result.error });
});

app.listen(PORT, () => {
  console.log(`Local API server running at http://localhost:${PORT}`);
  console.log(`Make sure LocalStack is running and AWS_ENDPOINT_URL is set, e.g.:`);
  console.log(`  AWS_ENDPOINT_URL=http://localhost:4566 npm run dev:api`);
});
