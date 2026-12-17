const { rateLimit } = require("express-rate-limit");

// Limits failed writes (POST, PUT, PATCH, DELETE) per IP, such as requests without a
// valid admin token. Successful ones don't count, so bulk work in the admin (like
// adding many photos) is never blocked.
// Counters live in memory, so each Vercel instance counts on its own: this slows
// down abuse but is not a strict global limit.
const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: (req) => ["GET", "HEAD", "OPTIONS"].includes(req.method),
  handler: (req, res, next, options) => {
    res.set("Cache-Control", "no-store");
    res.status(options.statusCode).json({ message: "Muitas requisições. Aguarde um minuto e tente de novo." });
  },
});

module.exports = { writeLimiter };
