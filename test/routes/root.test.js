const request = require("supertest");

jest.mock("../../client/database");

const app = require("../../api/index");

test("GET / answers 200", async () => {
  const response = await request(app).get("/");

  expect(response.status).toBe(200);
  expect(response.body).toBe("Hello world");
});
