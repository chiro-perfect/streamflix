"use strict";

const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const handler = require("../api/tmdb");

const originalToken = process.env.TMDB_ACCESS_TOKEN;
const originalFetch = global.fetch;

afterEach(() => {
  if (originalToken === undefined) delete process.env.TMDB_ACCESS_TOKEN;
  else process.env.TMDB_ACCESS_TOKEN = originalToken;
  global.fetch = originalFetch;
});

function createResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("refuse les requêtes sans jeton serveur", async () => {
  delete process.env.TMDB_ACCESS_TOKEN;
  const res = createResponse();

  await handler({ method: "GET", url: "/api/tmdb?path=%2Fmovie%2Fnow_playing" }, res);

  assert.equal(res.statusCode, 503);
  assert.equal(global.fetch, originalFetch);
});

test("rejette les chemins inconnus sans contacter TMDB", async () => {
  process.env.TMDB_ACCESS_TOKEN = "test-token";
  global.fetch = async () => {
    throw new Error("Un chemin rejeté ne doit pas effectuer de requête.");
  };
  const res = createResponse();

  await handler({ method: "GET", url: "/api/tmdb?path=%2Fconfiguration" }, res);

  assert.equal(res.statusCode, 400);
});

test("transmet les chemins autorisés avec le jeton côté serveur", async () => {
  process.env.TMDB_ACCESS_TOKEN = "test-token";
  let upstreamUrl;
  let authorization;
  global.fetch = async (url, options) => {
    upstreamUrl = url;
    authorization = options.headers.Authorization;
    return { ok: true, json: async () => ({ results: [] }) };
  };
  const res = createResponse();
  const requestedPath = encodeURIComponent("/discover/movie?with_genres=28&language=fr-FR");

  await handler({ method: "GET", url: `/api/tmdb?path=${requestedPath}` }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(upstreamUrl, "https://api.themoviedb.org/3/discover/movie?with_genres=28&language=fr-FR");
  assert.equal(authorization, "Bearer test-token");
  assert.equal(res.headers["Cache-Control"], "public, s-maxage=300, stale-while-revalidate=600");
});

test("n’accepte que GET", async () => {
  process.env.TMDB_ACCESS_TOKEN = "test-token";
  const res = createResponse();

  await handler({ method: "POST", url: "/api/tmdb" }, res);

  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, "GET");
});
