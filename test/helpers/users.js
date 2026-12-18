// Fake Supabase Auth answers. Tokens are just names; nothing is signed or verified.
const users = {
  "admin-token": { id: "admin-id", email: "admin@example.com", app_metadata: { role: "admin" } },
  "user-token": { id: "user-id", email: "user@example.com", app_metadata: {} },
};

const getUser = async (token) =>
  users[token]
    ? { data: { user: users[token] }, error: null }
    : { data: { user: null }, error: { message: "invalid JWT" } };

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { getUser, bearer };
