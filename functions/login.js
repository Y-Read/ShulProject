const { login } = require("./lib/auth");

/** Plain function, used directly by the local Express dev server. */
async function loginApi(body) {
  const { email, password } = body || {};
  if (!email || !password) {
    return { ok: false, status: 400, error: "email and password are required" };
  }
  return login(email, password);
}

/** Lambda handler (API Gateway proxy integration shape), for prod. */
async function handler(event) {
  const body = JSON.parse(event.body || "{}");
  const result = await loginApi(body);
  return {
    statusCode: result.ok ? 200 : result.status,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(result.ok ? { token: result.token } : { error: result.error }),
  };
}

module.exports = { loginApi, handler };
