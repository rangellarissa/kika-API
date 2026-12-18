jest.mock("../client/database", () => ({
  supabase: { auth: { getUser: jest.fn() } },
}));

const { requireAdmin } = require("../api/auth");
const { supabase } = require("../client/database");

const run = async (authorization) => {
  const req = { headers: authorization === undefined ? {} : { authorization } };
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const next = jest.fn();
  await requireAdmin(req, res, next);
  return { req, res, next };
};

const answer = (user, error = null) => supabase.auth.getUser.mockResolvedValue({ data: { user }, error });

const expectRefused = ({ res, next }, status, message) => {
  expect(res.status).toHaveBeenCalledWith(status);
  expect(res.json).toHaveBeenCalledWith({ message });
  expect(next).not.toHaveBeenCalled();
};

beforeEach(() => jest.resetAllMocks());

test.each([
  ["no header", undefined],
  ["another scheme", "Basic abc"],
  ["a token without Bearer", "abc"],
  ["an empty token", "Bearer "],
])("answers 401 for %s without asking Supabase", async (_, header) => {
  expectRefused(await run(header), 401, "Não autenticado");
  expect(supabase.auth.getUser).not.toHaveBeenCalled();
});

test("answers 401 when Supabase refuses the token", async () => {
  answer(null, { message: "expired" });

  expectRefused(await run("Bearer abc"), 401, "Token inválido");
  expect(supabase.auth.getUser).toHaveBeenCalledWith("abc");
});

test("answers 401 when there is no user", async () => {
  answer(null);

  expectRefused(await run("Bearer abc"), 401, "Token inválido");
});

test.each([
  ["without app_metadata", {}],
  ["with another role", { app_metadata: { role: "editor" } }],
  // Users can edit user_metadata themselves, so it must never grant access.
  ["with admin only in user_metadata", { app_metadata: {}, user_metadata: { role: "admin" } }],
])("answers 403 for a user %s", async (_, user) => {
  answer(user);

  expectRefused(await run("Bearer abc"), 403, "Acesso negado");
});

test("lets an admin through", async () => {
  const user = { id: "1", app_metadata: { role: "admin" } };
  answer(user);

  const { req, res, next } = await run("Bearer abc");

  expect(next).toHaveBeenCalledTimes(1);
  expect(req.user).toBe(user);
  expect(res.status).not.toHaveBeenCalled();
});

// Current behaviour, a known problem: Express 4 does not catch this rejection,
// so the request never gets an answer.
test("rejects without answering when getUser throws", async () => {
  supabase.auth.getUser.mockRejectedValue(new Error("boom"));
  const res = { status: jest.fn(), json: jest.fn() };
  const next = jest.fn();

  await expect(requireAdmin({ headers: { authorization: "Bearer abc" } }, res, next)).rejects.toThrow("boom");

  expect(res.status).not.toHaveBeenCalled();
  expect(next).not.toHaveBeenCalled();
});
