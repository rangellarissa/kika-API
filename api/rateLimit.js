const { rateLimit } = require("express-rate-limit");

// Limits writes (POST, PUT, PATCH, DELETE) per IP. Failed logins count too.
// Counters live in memory, so each Vercel instance counts on its own: this slows
// down abuse but is not a strict global limit.
const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60, // moving one obra in the admin takes 2 requests
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: (req) => ["GET", "HEAD", "OPTIONS"].includes(req.method),
  handler: (req, res, next, options) => {
    res.set("Cache-Control", "no-store");
    res.status(options.statusCode).json({ message: "Muitas requisições. Aguarde um minuto e tente de novo." });
  },
});

module.exports = { writeLimiter };
