jest.mock("../../client/database", () => require("../helpers/database")());

const app = require("../../api/index");
const database = require("../../client/database");
const { getUser } = require("../helpers/users");
const { send } = require("../helpers/client");
const { internalError, silenceLog, expectLogged } = require("../helpers/errors");

const createSignedUploadUrl = jest.fn();
const getPublicUrl = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  silenceLog();
  database.supabase.auth.getUser.mockImplementation(getUser);
  database.supabase.storage.from.mockReturnValue({ createSignedUploadUrl, getPublicUrl });
  createSignedUploadUrl.mockResolvedValue({ data: { token: "t", signedUrl: "https://storage/signed" }, error: null });
  getPublicUrl.mockReturnValue({ data: { publicUrl: "https://storage/public" } });
  jest.spyOn(Date, "now").mockReturnValue(1000);
});

afterEach(() => jest.restoreAllMocks());

const upload = (body, token = "admin-token") => send(app, "post", "/api/upload-url", { token, body });

describe("POST /api/upload-url", () => {
  test("returns a one-time upload URL", async () => {
    const response = await upload({ filename: "foto.webp" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      path: "1000-foto.webp",
      token: "t",
      signedUrl: "https://storage/signed",
      publicUrl: "https://storage/public",
    });
    expect(database.supabase.storage.from).toHaveBeenCalledWith("kika-app");
    expect(createSignedUploadUrl).toHaveBeenCalledWith("1000-foto.webp");
  });

  test("replaces unsafe characters, so a name can't choose a folder", async () => {
    await upload({ filename: "../a b/ção.png" });

    expect(createSignedUploadUrl).toHaveBeenCalledWith("1000-.._a_b___o.png");
  });

  test.each([[{}], [{ filename: "" }], [undefined]])("answers 400 without a filename (%j)", async (body) => {
    const response = await upload(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: "filename é obrigatório" });
    expect(createSignedUploadUrl).not.toHaveBeenCalled();
  });

  test.each([5, true, ["a.png"], { name: "a.png" }])("answers 400 when filename is %j", async (filename) => {
    const response = await upload({ filename });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: "filename deve ser um texto" });
    expect(createSignedUploadUrl).not.toHaveBeenCalled();
  });

  test("refuses visitors and other users", async () => {
    expect((await upload({ filename: "a.png" }, null)).status).toBe(401);
    expect((await upload({ filename: "a.png" }, "user-token")).status).toBe(403);
    expect(createSignedUploadUrl).not.toHaveBeenCalled();
  });

  test("answers 500 when Storage fails", async () => {
    createSignedUploadUrl.mockResolvedValue({ data: null, error: new Error("bucket not found") });

    const response = await upload({ filename: "a.png" });

    expect(response.status).toBe(500);
    expect(response.body).toEqual(internalError);
    expectLogged("bucket not found");
  });
});
