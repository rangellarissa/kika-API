// Runs before every test file, so nothing can reach the real database.
// api/index.js loads .env, but dotenv keeps variables that are already set.
process.env.SUPABASE_KEY = "test-key";
process.env.PORT = ""; // empty, so requiring the app does not open a port

// A forgotten mock fails loudly instead of calling Supabase.
global.fetch = async (url) => {
  throw new Error(`Network is blocked in tests: ${url}`);
};
