const request = require("supertest");

const { bearer } = require("./users");

let requests = 0;

// Each request comes from its own address, so failed writes in one test never
// add up to the rate limit in another. Pass ip to share a counter on purpose.
function send(app, method, path, { token, body, ip } = {}) {
  requests += 1;
  let call = request(app)[method](path).set("X-Forwarded-For", ip || `10.0.${requests >> 8}.${requests % 256}`);
  if (token) call = call.set(bearer(token));
  return body === undefined ? call : call.send(body);
}

module.exports = { send };
