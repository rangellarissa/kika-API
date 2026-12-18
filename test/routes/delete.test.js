jest.mock("../../client/database", () => require("../helpers/database")());

const app = require("../../api/index");
const database = require("../../client/database");
const { getUser } = require("../helpers/users");
const { send } = require("../helpers/client");
const { internalError, silenceLog, expectLogged } = require("../helpers/errors");

beforeEach(() => {
  jest.resetAllMocks();
  silenceLog();
  database.supabase.auth.getUser.mockImplementation(getUser);
});

const del = (path, token = "admin-token") => send(app, "delete", path, { token });

describe("DELETE /api/:table/:id", () => {
  test("deletes and answers 204 without a body", async () => {
    database.remove.mockResolvedValue([{ id: 7 }]);

    const response = await del("/api/obra/7");

    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    expect(database.remove).toHaveBeenCalledWith("obra", "7");
  });

  // Current behaviour: deleting something that is not there also succeeds.
  test("answers 204 for a missing id", async () => {
    database.remove.mockResolvedValue([]);

    expect((await del("/api/obra/999")).status).toBe(204);
  });

  test.each([
    ["no token", null, 401],
    ["a user who is not admin", "user-token", 403],
  ])("refuses %s", async (_, token, status) => {
    expect((await del("/api/obra/7", token)).status).toBe(status);
    expect(database.remove).not.toHaveBeenCalled();
  });

  test("answers 400 for a table that can't be written", async () => {
    expect((await del("/api/usuario/1")).status).toBe(400);
    expect(database.remove).not.toHaveBeenCalled();
  });

  test("answers 500 when the delete fails", async () => {
    database.remove.mockRejectedValue(new Error("still referenced"));

    const response = await del("/api/imagem/1");

    expect(response.status).toBe(500);
    expect(response.body).toEqual(internalError);
    expectLogged("still referenced");
  });
});

describe("other methods", () => {
  test("answers the CORS preflight", async () => {
    const response = await send(app, "options", "/api/obra/1").set("Origin", "https://example.com");

    expect(response.status).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe("*");
    expect(response.headers["access-control-allow-methods"]).toContain("DELETE");
  });

  test("has no PATCH route", async () => {
    const response = await send(app, "patch", "/api/obra/1", { token: "admin-token", body: {} });

    expect(response.status).toBe(404);
    expect(database.update).not.toHaveBeenCalled();
  });
});
