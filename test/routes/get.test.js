const request = require("supertest");

jest.mock("../../client/database", () => ({
  supabase: { auth: { getUser: jest.fn() } },
  findAll: jest.fn(),
  findOne: jest.fn(),
  findBySlug: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
}));

const app = require("../../api/index");
const database = require("../../client/database");
const { PublicTables, PrivateTables } = require("../../utils/constants");
const { getUser, bearer } = require("../helpers/users");
const { internalError, silenceLog, expectLogged } = require("../helpers/errors");

const get = (path, token) => {
  const call = request(app).get(path);
  return token ? call.set(bearer(token)) : call;
};

beforeEach(() => {
  jest.resetAllMocks();
  silenceLog();
  database.supabase.auth.getUser.mockImplementation(getUser);
});

describe("GET /api/:table", () => {
  test.each(PublicTables)("lists %s without a token", async (table) => {
    database.findAll.mockResolvedValue([{ id: 1 }]);

    const response = await get(`/api/${table}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([{ id: 1 }]);
    expect(database.findAll).toHaveBeenCalledWith(table);
    expect(database.supabase.auth.getUser).not.toHaveBeenCalled();
  });

  test.each(PrivateTables)("%s needs an admin", async (table) => {
    database.findAll.mockResolvedValue([{ id: 1 }]);

    expect((await get(`/api/${table}`)).status).toBe(401);
    expect((await get(`/api/${table}`, "bad-token")).status).toBe(401);
    expect((await get(`/api/${table}`, "user-token")).status).toBe(403);
    expect(database.findAll).not.toHaveBeenCalled();

    expect((await get(`/api/${table}`, "admin-token")).status).toBe(200);
  });

  test("answers 400 for an unknown table", async () => {
    const response = await get("/api/nada");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: "Tabela inválida" });
    expect(database.findAll).not.toHaveBeenCalled();
  });

  test("answers 500 without the database message when the query fails", async () => {
    database.findAll.mockRejectedValue(new Error("connection lost"));

    const response = await get("/api/obra");

    expect(response.status).toBe(500);
    expect(response.body).toEqual(internalError);
    expectLogged("connection lost");
  });
});

describe("GET /api/:table/:id", () => {
  test("returns the record", async () => {
    database.findOne.mockResolvedValue({ id: 7 });

    const response = await get("/api/obra/7");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: 7 });
    expect(database.findOne).toHaveBeenCalledWith("obra", "7");
  });

  test("answers 404 when there is no record", async () => {
    database.findOne.mockResolvedValue(undefined);

    const response = await get("/api/obra/999");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: "Não existe" });
  });

  test("answers 400 for an unknown table", async () => {
    expect((await get("/api/nada/1")).status).toBe(400);
    expect(database.findOne).not.toHaveBeenCalled();
  });

  test("protects private tables", async () => {
    database.findOne.mockResolvedValue({ id: 1 });

    expect((await get("/api/usuario/1")).status).toBe(401);
    expect((await get("/api/usuario/1", "user-token")).status).toBe(403);
    expect(database.findOne).not.toHaveBeenCalled();
    expect((await get("/api/usuario/1", "admin-token")).status).toBe(200);
  });

  test("answers 500 when the query fails, as with a non numeric id", async () => {
    database.findOne.mockRejectedValue(new Error("invalid input syntax for type bigint"));

    const response = await get("/api/obra/abc");

    expect(response.status).toBe(500);
    expect(response.body).toEqual(internalError);
    expectLogged("invalid input syntax for type bigint");
  });
});

describe("GET /api/:table/by-slug/:slug", () => {
  test.each(["exposicao", "residencia"])("finds %s by slug", async (table) => {
    database.findBySlug.mockResolvedValue({ slug: "gira" });

    const response = await get(`/api/${table}/by-slug/gira`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ slug: "gira" });
    expect(database.findBySlug).toHaveBeenCalledWith(table, "gira");
  });

  test("answers 404 for an unknown slug", async () => {
    database.findBySlug.mockResolvedValue(null);

    const response = await get("/api/exposicao/by-slug/nada");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: "Não encontrado" });
  });

  test.each([
    ["nada", "Tabela inválida"],
    ["obra", "Slug não habilitado para esta tabela"],
    ["usuario", "Slug não habilitado para esta tabela"],
  ])("answers 400 for %s", async (table, message) => {
    const response = await get(`/api/${table}/by-slug/x`);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message });
    expect(database.findBySlug).not.toHaveBeenCalled();
  });

  test("answers 500 when the query fails", async () => {
    database.findBySlug.mockRejectedValue(new Error("connection lost"));

    const response = await get("/api/residencia/by-slug/x");

    expect(response.status).toBe(500);
    expect(response.body).toEqual(internalError);
    expectLogged("connection lost");
  });
});

describe("GET /api/auth/me", () => {
  test("returns the admin", async () => {
    const response = await get("/api/auth/me", "admin-token");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: "admin-id", email: "admin@example.com", role: "admin" });
  });

  test("rejects visitors and other users", async () => {
    expect((await get("/api/auth/me")).status).toBe(401);
    expect((await get("/api/auth/me", "user-token")).status).toBe(403);
  });
});
