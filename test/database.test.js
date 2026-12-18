// database.js against a fake Supabase client that records every query.
jest.mock("@supabase/supabase-js", () => {
  const queries = [];
  const answers = {};

  const from = (table) => {
    const query = { table, calls: [] };
    queries.push(query);

    const builder = {
      then: (resolve, reject) =>
        Promise.resolve(answers[table] || { data: [], error: null }).then(resolve, reject),
    };
    ["select", "insert", "update", "delete", "eq", "in", "maybeSingle"].forEach((method) => {
      builder[method] = (...args) => {
        query.calls.push([method, ...args]);
        return builder;
      };
    });
    return builder;
  };

  return { createClient: () => ({ from }), queries, answers };
});

const { queries, answers } = require("@supabase/supabase-js");
const database = require("../client/database");

const returns = (table, data) => {
  answers[table] = { data, error: null };
};
const fails = (table) => {
  answers[table] = { data: null, error: new Error(`${table} failed`) };
};

const callsTo = (table) => queries.filter((query) => query.table === table).map((query) => query.calls);
const selectOf = (table) => callsTo(table)[0].find(([method]) => method === "select")[1].replace(/\s+/g, " ").trim();

const image = (id) => ({ id, imageURL: `http://x/${id}.webp`, legenda: null });
const links = [
  { ordem: 2, imagem: { imageURL: "second" } },
  { ordem: 1, imagem: { imageURL: "first" } },
];

beforeEach(() => {
  queries.length = 0;
  Object.keys(answers).forEach((table) => delete answers[table]);
});

describe("findAll", () => {
  test.each(["artista", "newsletter"])("returns every column of %s", async (table) => {
    returns(table, [{ id: 1 }]);

    await expect(database.findAll(table)).resolves.toEqual([{ id: 1 }]);
    expect(callsTo(table)).toEqual([[["select", "*"]]]);
  });

  test.each(["obra", "novidade"])("joins the image of %s", async (table) => {
    returns(table, [{ id: 1 }]);

    await expect(database.findAll(table)).resolves.toEqual([{ id: 1 }]);
    expect(selectOf(table)).toBe("*, imagem ( imageURL )");
  });

  // "*" would return the imagem column too, under the same key as the joined image.
  test("lists the research columns instead of using *", async () => {
    await database.findAll("research");

    expect(selectOf("research")).toBe("id, created_at, data, titulo, autora, texto, imagem ( id, imageURL )");
  });

  test("orders the images of each exposição", async () => {
    returns("exposicao", [
      { id: 1, exposicao_imagens: [...links] },
      { id: 2, exposicao_imagens: [] },
      { id: 3 },
    ]);

    const rows = await database.findAll("exposicao");

    expect(rows.map((row) => row.images)).toEqual([["first", "second"], [], []]);
  });

  test.each(["residencia", "project"])("turns the image ids of %s into images, in order", async (table) => {
    returns(table, [
      { id: 1, imagens: [8, 7, 99] },
      { id: 2, imagens: null },
    ]);
    returns("imagem", [image(7), image(8)]);

    const rows = await database.findAll(table);

    expect(rows).toEqual([
      { id: 1, imagens: [image(8), image(7)] }, // 99 no longer exists
      { id: 2, imagens: [] },
    ]);
    expect(callsTo("imagem")).toEqual([[["select", "id, imageURL, legenda"], ["in", "id", [8, 7, 99]]]]);
  });

  test("does not look for images when there are no ids", async () => {
    returns("residencia", [{ id: 1, imagens: [] }]);

    await database.findAll("residencia");

    expect(callsTo("imagem")).toEqual([]);
  });

  test.each(["artista", "obra", "exposicao", "residencia"])("throws when reading %s fails", async (table) => {
    fails(table);

    await expect(database.findAll(table)).rejects.toThrow(`${table} failed`);
  });

  test("throws when reading the images fails", async () => {
    returns("project", [{ id: 1, imagens: [7] }]);
    fails("imagem");

    await expect(database.findAll("project")).rejects.toThrow("imagem failed");
  });
});

describe("findOne", () => {
  test("returns the first row with that id", async () => {
    returns("obra", [{ id: 7 }]);

    await expect(database.findOne("obra", "7")).resolves.toEqual({ id: 7 });
    expect(callsTo("obra")[0]).toContainEqual(["eq", "id", "7"]);
  });

  test("joins the images of a project", async () => {
    returns("project", [{ id: 1, imagens: [7] }]);
    returns("imagem", [image(7)]);

    await expect(database.findOne("project", "1")).resolves.toEqual({ id: 1, imagens: [image(7)] });
  });

  test.each(["obra", "residencia"])("finds nothing in %s", async (table) => {
    returns(table, []);

    await expect(database.findOne(table, "1")).resolves.toBeUndefined();
  });

  test("returns null without data", async () => {
    returns("obra", null);

    await expect(database.findOne("obra", "1")).resolves.toBeNull();
  });

  test("throws when the query fails", async () => {
    fails("obra");

    await expect(database.findOne("obra", "1")).rejects.toThrow("obra failed");
  });
});

describe("findBySlug", () => {
  test("returns an exposição with its images in order", async () => {
    returns("exposicao", { id: 1, slug: "gira", exposicao_imagens: [...links] });

    const row = await database.findBySlug("exposicao", "gira");

    expect(row.images).toEqual(["first", "second"]);
    expect(callsTo("exposicao")[0].slice(1)).toEqual([["eq", "slug", "gira"], ["maybeSingle"]]);
  });

  test("returns a residência with its images", async () => {
    returns("residencia", { id: 1, imagens: [7] });
    returns("imagem", [image(7)]);

    await expect(database.findBySlug("residencia", "x")).resolves.toEqual({ id: 1, imagens: [image(7)] });
  });

  test.each(["exposicao", "residencia"])("returns null for an unknown slug of %s", async (table) => {
    returns(table, null);

    await expect(database.findBySlug(table, "nada")).resolves.toBeNull();
  });

  test.each(["exposicao", "residencia"])("throws when reading %s fails", async (table) => {
    fails(table);

    await expect(database.findBySlug(table, "x")).rejects.toThrow(`${table} failed`);
  });
});

describe("writes", () => {
  test("create inserts the body and returns the rows", async () => {
    returns("obra", [{ id: 1 }]);

    await expect(database.create("obra", { titulo: "A" })).resolves.toEqual([{ id: 1 }]);
    expect(callsTo("obra")).toEqual([[["insert", { titulo: "A" }], ["select"]]]);
  });

  test("update changes only that id", async () => {
    returns("obra", [{ id: 7 }]);

    await expect(database.update("obra", "7", { titulo: "B" })).resolves.toEqual([{ id: 7 }]);
    expect(callsTo("obra")).toEqual([[["update", { titulo: "B" }], ["eq", "id", "7"], ["select"]]]);
  });

  test("update sends an empty object without a body", async () => {
    await database.update("obra", "7");

    expect(callsTo("obra")[0][0]).toEqual(["update", {}]);
  });

  test("remove deletes only that id", async () => {
    returns("obra", [{ id: 7 }]);

    await expect(database.remove("obra", "7")).resolves.toEqual([{ id: 7 }]);
    expect(callsTo("obra")).toEqual([[["delete"], ["eq", "id", "7"], ["select"]]]);
  });

  test.each([
    ["create", [{}]],
    ["update", ["7", {}]],
    ["remove", ["7"]],
  ])("%s throws when the query fails", async (name, args) => {
    fails("obra");

    await expect(database[name]("obra", ...args)).rejects.toThrow("obra failed");
  });
});
