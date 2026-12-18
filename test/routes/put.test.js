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

const put = (path, body, token = "admin-token") => send(app, "put", path, { token, body });

describe("PUT /api/:table/:id", () => {
  test("updates and answers with the record, not a list", async () => {
    database.update.mockResolvedValue([{ id: 7, titulo: "B" }]);

    const response = await put("/api/obra/7", { titulo: "B" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: 7, titulo: "B" });
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(database.update).toHaveBeenCalledWith("obra", "7", { titulo: "B" });
  });

  test.each([
    ["no token", null, 401],
    ["a user who is not admin", "user-token", 403],
  ])("refuses %s", async (_, token, status) => {
    expect((await put("/api/obra/7", {}, token)).status).toBe(status);
    expect(database.update).not.toHaveBeenCalled();
  });

  test("answers 400 for a table that can't be written", async () => {
    expect((await put("/api/usuario/1", {})).status).toBe(400);
    expect(database.update).not.toHaveBeenCalled();
  });

  test.each([[[]], [null]])("answers 404 when nothing changed (%j)", async (rows) => {
    database.update.mockResolvedValue(rows);

    const response = await put("/api/obra/999", {});

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: "Não existe" });
  });

  test("answers 500 when the update fails", async () => {
    database.update.mockRejectedValue(new Error("unknown column"));

    const response = await put("/api/obra/7", { nada: 1 });

    expect(response.status).toBe(500);
    expect(response.body).toEqual(internalError);
    expectLogged("unknown column");
  });
});
