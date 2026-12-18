jest.mock("../client/database", () => require("./helpers/database")());

const app = require("../api/index");
const database = require("../client/database");
const { getUser } = require("./helpers/users");
const { send } = require("./helpers/client");

beforeEach(() => {
  jest.resetAllMocks();
  database.supabase.auth.getUser.mockImplementation(getUser);
});

// Each test uses its own address, because the counters stay in memory.
const write = (ip, token) => send(app, "post", "/api/obra", { ip, token, body: {} });

const failWrites = async (ip, times) => {
  for (let i = 0; i < times; i += 1) {
    expect((await write(ip)).status).toBe(401);
  }
};

test("blocks the 61st failed write with a readable 429", async () => {
  await failWrites("1.1.1.1", 60);

  const response = await write("1.1.1.1");

  expect(response.status).toBe(429);
  expect(response.body).toEqual({ message: "Muitas requisições. Aguarde um minuto e tente de novo." });
  expect(response.headers["cache-control"]).toBe("no-store");
  expect(response.headers["access-control-allow-origin"]).toBe("*");
});

test("a blocked address can still read, and others can still write", async () => {
  database.findAll.mockResolvedValue([]);
  await failWrites("2.2.2.2", 60);

  expect((await write("2.2.2.2", "admin-token")).status).toBe(429);
  expect((await send(app, "get", "/api/obra", { ip: "2.2.2.2" })).status).toBe(200);
  expect((await send(app, "options", "/api/obra", { ip: "2.2.2.2" })).status).toBe(204);
  expect((await write("3.3.3.3")).status).toBe(401);
});

test("successful writes don't count", async () => {
  database.create.mockResolvedValue([]);

  for (let i = 0; i < 70; i += 1) {
    expect((await write("4.4.4.4", "admin-token")).status).toBe(201);
  }
});
