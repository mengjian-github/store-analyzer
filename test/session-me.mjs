// Offline session check for /api/auth/me (no network, no credentials).
// Run: node test/session-me.mjs
//
// Stands up the standard shipsite_sessions row (id, token_hash = SHA-256 hex
// of the shipsite_session cookie token, user_sub, user_email, expires_at ISO)
// and calls the site's own /api/auth/me handler through handleApi, asserting
// signed-in and signed-out answers.
import assert from "node:assert/strict";
import { handleApi } from "../backend/api.mjs";

const enc = new TextEncoder();
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(String(value)));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

const TOKEN = "qa_session_token_abc123";
const HINT = "qa@example.com";
const USER_SUB = "google-oauth2|qa-user-1";

function makeDb(sessionRow) {
  const sessions = sessionRow ? [sessionRow] : [];
  const db = {
    prepare(sql) {
      const s = sql.replace(/\s+/g, " ").trim();
      const binds = [];
      const stmt = {
        bind(...a) { binds.push(...a); return stmt; },
        async run() { return { success: true }; },
        async first() {
          if (/^CREATE TABLE/i.test(s)) return null;
          if (/^SELECT \* FROM shipsite_sessions WHERE token_hash/i.test(s)) {
            return sessions.find((r) => r.token_hash === binds[0]) || null;
          }
          if (/^SELECT \* FROM shipsite_sessions WHERE id/i.test(s)) {
            return sessions.find((r) => r.id === binds[0]) || null;
          }
          return null;
        },
        async run() {
          if (/^DELETE FROM shipsite_sessions/i.test(s)) {
            const i = sessions.findIndex((r) => r.token_hash === binds[0] || r.id === binds[0]);
            if (i >= 0) sessions.splice(i, 1);
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };
  return { db, sessions };
}

const env = { SHIPSITE_PROJECT_ID: "01KZPQZVJ2N6Z7VX0V2Q8P4M9T" };
let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok ${passed} - ${name}`); };

// 1. A standard, unexpired session row answers signed in.
{
  const row = {
    id: "sess_1",
    token_hash: await sha256Hex(TOKEN),
    user_sub: USER_SUB,
    user_email: HINT,
    expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  };
  const { db } = makeDb(row);
  const res = await handleApi(new Request("https://example.com/api/auth/me", {
    headers: { Cookie: `shipsite_session=${TOKEN}; shipsite_session_hint=${encodeURIComponent(HINT)}` },
  }), { ...env, DB: db });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.signedIn, true);
  assert.equal(body.user.email, HINT);
  assert.equal(typeof body.user.name, "string");
  assert.equal(body.plan, "free");
  assert.equal(body.subscription, false);
  ok("/api/auth/me answers signed in from a standard shipsite_sessions row");
}

// 2. No session: 401 with {signedIn:false}.
{
  const { db } = makeDb(null);
  const res = await handleApi(new Request("https://example.com/api/auth/me"), { ...env, DB: db });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.signedIn, false);
  ok("/api/auth/me answers 401 {signedIn:false} with no session");
}

// 3. Expired session: treated as signed out (and cleared).
{
  const row = {
    id: "sess_2",
    token_hash: await sha256Hex(TOKEN),
    user_sub: USER_SUB,
    user_email: HINT,
    expires_at: new Date(Date.now() - 1000).toISOString(),
  };
  const { db } = makeDb(row);
  const res = await handleApi(new Request("https://example.com/api/auth/me", {
    headers: { Cookie: `shipsite_session=${TOKEN}` },
  }), { ...env, DB: db });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.signedIn, false);
  ok("/api/auth/me treats an expired session as signed out");
}

// 4. Logout revokes the row and clears both cookies (303 for navigation).
{
  const row = {
    id: "sess_3",
    token_hash: await sha256Hex(TOKEN),
    user_sub: USER_SUB,
    user_email: HINT,
    expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  };
  const { db, sessions } = makeDb(row);
  const res = await handleApi(new Request("https://example.com/api/auth/logout", {
    method: "POST",
    headers: { Cookie: `shipsite_session=${TOKEN}; shipsite_session_hint=${encodeURIComponent(HINT)}` },
  }), { ...env, DB: db });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/");
  const setCookie = res.headers.getSetCookie().join(" ; ");
  assert.match(setCookie, /shipsite_session=;/);
  assert.match(setCookie, /shipsite_session_hint=;/);
  assert.equal(sessions.length, 0);
  ok("/api/auth/logout revokes the shipsite_sessions row and clears both cookies");
}

console.log(`\n# session harness: ${passed} assertion groups passed (offline)`);
