const { rebuildSite, changesSite } = require("../utils/deployHook");
const { WritableTables } = require("../utils/constants");
const { silenceLog } = require("./helpers/errors");

const URL = "https://api.vercel.com/v1/integrations/deploy/prj_x/hook";
const originalFetch = global.fetch;

beforeEach(() => {
  jest.resetAllMocks();
  silenceLog();
  process.env.DEPLOY_HOOK_URL = URL;
  global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 201 });
});

afterAll(() => {
  delete process.env.DEPLOY_HOOK_URL;
  global.fetch = originalFetch;
});

describe("changesSite", () => {
  test.each(["artista", "exposicao", "exposicao_imagens", "novidade", "obra", "residencia", "research", "project"])(
    "%s is shown on the site",
    (table) => expect(changesSite(table, "PUT")).toBe(true)
  );

  test.each(["newsletter", "usuario"])("%s is not shown on the site", (table) =>
    expect(changesSite(table, "POST")).toBe(false)
  );

  test("a new image alone changes nothing, but editing or deleting one can", () => {
    expect(changesSite("imagem", "POST")).toBe(false);
    expect(changesSite("imagem", "PUT")).toBe(true);
    expect(changesSite("imagem", "DELETE")).toBe(true);
  });
});

describe("rebuildSite", () => {
  test("calls the deploy hook with POST", async () => {
    await rebuildSite("obra", "PUT");

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(URL, expect.objectContaining({ method: "POST" }));
  });

  test("does nothing without DEPLOY_HOOK_URL", async () => {
    delete process.env.DEPLOY_HOOK_URL;

    await rebuildSite("obra", "PUT");

    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("does nothing for a table the site does not show", async () => {
    await rebuildSite("newsletter", "POST");

    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("logs, without throwing, when the hook answers with an error", async () => {
    global.fetch.mockResolvedValue({ ok: false, status: 404 });

    await expect(rebuildSite("obra", "PUT")).resolves.toBeUndefined();

    expect(console.error).toHaveBeenCalledWith("Deploy hook answered 404 after PUT obra");
  });

  test("logs, without throwing, when the hook can't be reached", async () => {
    global.fetch.mockRejectedValue(new Error("timeout"));

    await expect(rebuildSite("obra", "PUT")).resolves.toBeUndefined();

    expect(console.error).toHaveBeenCalledWith("Deploy hook failed after PUT obra:", "timeout");
  });

  test("never writes the secret URL to the log", async () => {
    global.fetch.mockRejectedValue(new Error("timeout"));
    await rebuildSite("obra", "PUT");
    global.fetch.mockResolvedValue({ ok: false, status: 500 });
    await rebuildSite("obra", "PUT");

    expect(JSON.stringify(console.error.mock.calls)).not.toContain(URL);
  });

  test("every writable table is either listed or deliberately skipped", () => {
    const skipped = WritableTables.filter((table) => !changesSite(table, "PUT"));
    expect(skipped).toEqual(["newsletter"]);
  });
});
