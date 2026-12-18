const { supabase } = require("../client/database");

test("tests use a fake key and no port", () => {
  expect(process.env.SUPABASE_KEY).toBe("test-key");
  expect(process.env.PORT).toBe("");
});

test("an unmocked database call never leaves the machine", async () => {
  const { error } = await supabase.from("obra").select("*");

  expect(error.message).toContain("Network is blocked in tests");
});
