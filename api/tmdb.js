"use strict";

const TMDB_ORIGIN = "https://api.themoviedb.org";
const TMDB_API_BASE = `${TMDB_ORIGIN}/3`;
const ALLOWED_PATH = /^\/(?:trending\/all\/week|discover\/(?:movie|tv)|(?:movie|tv)\/(?:top_rated|now_playing|on_the_air)|genre\/(?:movie|tv)\/list|search\/(?:movie|tv)|(?:movie|tv)\/\d+)$/;
const ALLOWED_QUERY_PARAMS = new Set([
  "append_to_response",
  "language",
  "page",
  "query",
  "with_genres",
]);

function respond(res, status, body, cacheControl = "no-store") {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cacheControl);
  return res.status(status).json(body);
}

function isAllowedQuery(searchParams) {
  for (const [key, value] of searchParams) {
    if (!ALLOWED_QUERY_PARAMS.has(key)) return false;
    if (key === "append_to_response" && value !== "credits") return false;
    if (key === "language" && !/^[a-z]{2}-[A-Z]{2}$/.test(value)) return false;
    if (key === "page" && (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 500)) return false;
    if (key === "query" && (!value.trim() || value.length > 100)) return false;
    if (key === "with_genres" && !/^\d+(?:,\d+)*$/.test(value)) return false;
  }
  return true;
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return respond(res, 405, { error: "Méthode non autorisée." });
  }

  const token = process.env.TMDB_ACCESS_TOKEN;
  if (!token) {
    return respond(res, 503, { error: "Le catalogue est momentanément indisponible." });
  }

  const requestUrl = new URL(req.url, "https://streamflix.local");
  const requestedPath = requestUrl.searchParams.get("path");
  if (!requestedPath) return respond(res, 400, { error: "Chemin API manquant." });

  const parsedPath = new URL(requestedPath, "https://streamflix.local");
  if (
    parsedPath.origin !== "https://streamflix.local" ||
    !ALLOWED_PATH.test(parsedPath.pathname) ||
    !isAllowedQuery(parsedPath.searchParams)
  ) {
    return respond(res, 400, { error: "Requête API non autorisée." });
  }

  try {
    const upstreamUrl = `${TMDB_API_BASE}${parsedPath.pathname}${parsedPath.search}`;
    const upstreamResponse = await fetch(upstreamUrl, {
      headers: {
        accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!upstreamResponse.ok) {
      return respond(res, 502, { error: "Le fournisseur de données est indisponible." });
    }

    const data = await upstreamResponse.json();
    return respond(res, 200, data, "public, s-maxage=300, stale-while-revalidate=600");
  } catch (error) {
    console.error("Échec de la requête TMDB.", error);
    return respond(res, 502, { error: "Le fournisseur de données est indisponible." });
  }
};
