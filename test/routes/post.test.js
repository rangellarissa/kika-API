jest.mock("../../client/database", () => require("../helpers/database")());

const app = require("../../api/index");
const database = require("../../client/database");
const { getUser } = require("../helpers/users");
const { send } = require("../helpers/client");
const { internalError, silenceLog, expectLogged } = require("../helpers/errors");
const { WritableTables } = require("../../utils/constants");

beforeEach(() => {
  jest.resetAllMocks();
  silenceLog();
  database.supabase.auth.getUser.mockImplementation(getUser);
});

const post = (path, body, token = "admin-token") => send(app, "post", path, { token, body });

describe("POST /api/:table", () => {
  test.each(WritableTables)("creates in %s and answers 201 with the rows", async (table) => {
    database.create.mockResolvedValue([{ id: 1, titulo: "A" }]);

    const response = await post(`/api/${table}`, { titulo: "A" });

    expect(response.status).toBe(201);
    expect(response.body).toEqual([{ id: 1, titulo: "A" }]);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(database.create).toHaveBeenCalledWith(table, { titulo: "A" });
  });

  test.each([
    ["no token", null, 401],
    ["an invalid token", "bad-token", 401],
    ["a user who is not admin", "user-token", 403],
  ])("refuses %s", async (_, token, status) => {
    const response = await post("/api/obra", { titulo: "A" }, token);

    expect(response.status).toBe(status);
    expect(database.create).not.toHaveBeenCalled();
  });

  test("answers 500 when the token can't be checked", async () => {
    database.supabase.auth.getUser.mockRejectedValue(new Error("auth down"));

    const response = await post("/api/obra", {});

    expect(response.status).toBe(500);
    expect(response.body).toEqual(internalError);
    expect(database.create).not.toHaveBeenCalled();
    expectLogged("auth down");
  });

  test.each(["usuario", "nada"])("answers 400 for %s, which can't be written", async (table) => {
    const response = await post(`/api/${table}`, {});

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: "Tabela inválida" });
    expect(database.create).not.toHaveBeenCalled();
  });

  test("answers 400 for malformed JSON", async () => {
    const response = await post("/api/obra", "{oops").set("Content-Type", "application/json");

    expect(response.status).toBe(400);
    expect(database.create).not.toHaveBeenCalled();
  });

  test("answers 500 when the insert fails", async () => {
    database.create.mockRejectedValue(new Error("duplicate key"));

    const response = await post("/api/obra", {});

    expect(response.status).toBe(500);
    expect(response.body).toEqual(internalError);
    expectLogged("duplicate key");
  });
});
