// The factory for jest.mock("../../client/database"): no query ever runs.
module.exports = () => ({
  supabase: { auth: { getUser: jest.fn() }, storage: { from: jest.fn() } },
  findAll: jest.fn(),
  findOne: jest.fn(),
  findBySlug: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
});
