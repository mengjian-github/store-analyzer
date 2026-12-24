// SHA-256 helpers shared by the auth module and fulfillment: the session
// table stores only hashes of the cookie token, so nothing that can be read
// from the browser ever lands in the database.
export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
