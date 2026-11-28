import { verifyLogin, startSession, endSession, permitLogin, cookieOptions, SESSION_COOKIE } from "../../../../src/server/auth";
import { USERNAME_RE } from "../../../../src/server/users";
import { json, fail, handle, readBody } from "../../../../src/server/http";

export const dynamic = "force-dynamic";

export const POST = handle(async (request) => {
  const [data, error] = await readBody(request, 4096);
  if (error) return error;
  const body = data.value || {};
  if (body.remember !== undefined && typeof body.remember !== "boolean") {
    return fail(400, "Remember me must be true or false");
  }
  const remember = body.remember === true;
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!USERNAME_RE.test(username) || !password || Buffer.byteLength(password, "utf8") > 72) {
    return fail(400, "Provide a valid username and password");
  }
  if (!await permitLogin(username)) return fail(429, "Too many sign-in attempts. Try again later.");

  const user = await verifyLogin(username, password);
  if (!user) return fail(401, "Invalid username or password");

  const res = json({ user });
  await endSession(request);
  res.cookies.set(SESSION_COOKIE, await startSession(user.username, remember), cookieOptions(remember));
  return res;
});
