jest.mock("../../client/database", () => require("../helpers/database")());

const app = require("../../api/index");
const database = require("../../client/database");
const { getUser } = require("../helpers/users");
const { send } = require("../helpers/client");
const { silenceLog } = require("../helpers/errors");

const URL = "https://api.vercel.com/v1/integrations/deploy/prj_x/hook";
const originalFetch = global.fetch;

beforeEach(() => {
  jest.resetAllMocks();
  silenceLog();
  process.env.DEPLOY_HOOK_URL = URL;
  global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 201 });
  database.supabase.auth.getUser.mockImplementation(getUser);
});

afterAll(() => {
  delete process.env.DEPLOY_HOOK_URL;
  global.fetch = originalFetch;
});

const write = (method, path, body = {}) => send(app, method, path, { token: "admin-token", body });

describe("rebuilding the site after a change", () => {
  test("POST triggers one build", async () => {
    database.create.mockResolvedValue([{ id: 1 }]);

    const response = await write("post", "/api/novidade");

    expect(response.status).toBe(201);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(URL, expect.anything());
  });

  test("PUT triggers one build", async () => {
    database.update.mockResolvedValue([{ id: 1 }]);

    const response = await write("put", "/api/exposicao/1");

    expect(response.status).toBe(200);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test("DELETE triggers one build", async () => {
    database.remove.mockResolvedValue();

    const response = await write("delete", "/api/obra/1");

    expect(response.status).toBe(204);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test("a new image alone does not", async () => {
    database.create.mockResolvedValue([{ id: 1 }]);

    await write("post", "/api/imagem");

    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("a newsletter sign-up does not", async () => {
    database.create.mockResolvedValue([{ id: 1 }]);

    await write("post", "/api/newsletter");

    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("a PUT that finds nothing does not", async () => {
    database.update.mockResolvedValue([]);

    const response = await write("put", "/api/obra/99");

    expect(response.status).toBe(404);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("a failed write does not", async () => {
    database.create.mockRejectedValue(new Error("db down"));

    const response = await write("post", "/api/obra");

    expect(response.status).toBe(500);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("a refused request does not", async () => {
    const response = await send(app, "post", "/api/obra", { token: "user-token", body: {} });

    expect(response.status).toBe(403);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("the save still succeeds when the hook is down", async () => {
    database.create.mockResolvedValue([{ id: 1 }]);
    global.fetch.mockRejectedValue(new Error("offline"));

    const response = await write("post", "/api/obra");

    expect(response.status).toBe(201);
    expect(response.body).toEqual([{ id: 1 }]);
  });
});
