// The real error goes to the server log only: database messages can reveal table and
// column names to visitors.
function serverError(req, res, error) {
  console.error(`${req.method} ${req.originalUrl}`, error);
  res.status(500).json({ message: "Erro interno. Tente novamente." });
}

module.exports = { serverError };
