/**
 * Base URL for the backend API.
 * Local dev: unset -> "/api" (Vite proxies to the local Express server).
 * Production: set VITE_API_BASE in Amplify to the Lambda Function URL + "/api",
 * e.g. https://abc123.lambda-url.us-east-1.on.aws/api
 */
export const API_BASE = (import.meta.env.VITE_API_BASE || "/api").replace(/\/+$/, "");
