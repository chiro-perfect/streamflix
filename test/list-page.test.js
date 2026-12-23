"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const appSource = fs.readFileSync(path.join(__dirname, "..", "scripts", "script.js"), "utf8");

function createElement(id) {
  return {
    id,
    style: {},
    dataset: {},
    className: "",
    classList: { add() {}, remove() {}, toggle() {} },
    children: [],
    listeners: {},
    addEventListener(name, callback) {
      this.listeners[name] = callback;
    },
    append(...children) {
      this.children.push(...children);
    },
    appendChild(child) {
      this.children.push(child);
    },
    replaceChildren(...children) {
      this.children = children;
    },
    querySelector() {
      return null;
    },
    setAttribute() {},
  };
}

function startPage(pathname, savedList = [], fetchImpl) {
  const elements = new Map();
  const knownIds = [
    "detail-modal-overlay",
    "detail-modal",
    "close-modal",
    "theme-toggle",
    "main-header",
    "page-title",
    "empty-list-section",
    "movies-list-section",
    "series-list-section",
    "movies-grid",
    "series-grid",
    "row-trending",
    "row-action",
    "row-comedy",
    "row-tv-drama",
    "row-tv-scifi",
    "hero-my-list-button",
  ];
  knownIds.forEach(id => elements.set(id, createElement(id)));

  const storage = new Map([["streamflix-my-list", JSON.stringify(savedList)]]);
  const document = {
    body: createElement("body"),
    addEventListener(name, callback) {
      if (name === "DOMContentLoaded") callback();
    },
    createElement,
    getElementById(id) {
      return elements.get(id) || null;
    },
    querySelector(selector) {
      if (selector.startsWith("#") && elements.has(selector.slice(1))) {
        return elements.get(selector.slice(1));
      }
      if (!elements.has(selector)) elements.set(selector, createElement(selector));
      return elements.get(selector);
    },
  };
  const heroItem = {
    id: 12,
    media_type: "movie",
    title: "Film test",
    poster_path: "/poster.jpg",
    backdrop_path: "/backdrop.jpg",
    overview: "Description test",
  };
  const window = {
    location: { pathname },
    scrollY: 0,
    addEventListener() {},
  };

  vm.runInNewContext(appSource, {
    document,
    window,
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
    fetch: fetchImpl || (async () => ({ ok: true, json: async () => ({ results: [heroItem] }) })),
    AbortSignal,
    console: { error() {}, warn() {} },
    URL,
    setTimeout() { return 1; },
    clearTimeout() {},
  });

  return { document, elements, storage, heroItem };
}

test("Ma Liste affiche séparément les films et les séries sauvegardés", () => {
  const { elements } = startPage("/pages/maliste.html", [
    { id: 1, type: "movie", title: "Film", poster_path: "/film.jpg" },
    { id: 2, type: "tv", title: "Série", poster_path: "/serie.jpg" },
  ]);

  assert.equal(elements.get("empty-list-section").style.display, "none");
  assert.equal(elements.get("movies-list-section").style.display, "block");
  assert.equal(elements.get("series-list-section").style.display, "block");
  assert.equal(elements.get("movies-grid").children.length, 1);
  assert.equal(elements.get("series-grid").children.length, 1);
});

test("l'accueil permet d'ajouter le film du bandeau à Ma Liste", async () => {
  const { elements, storage, heroItem } = startPage("/index.html");
  await new Promise(resolve => setImmediate(resolve));

  const button = elements.get("hero-my-list-button");
  assert.equal(typeof button.onclick, "function");
  button.onclick();

  const saved = JSON.parse(storage.get("streamflix-my-list"));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].id, heroItem.id);
  assert.equal(button.textContent, "✓ Ma Liste");
});

test("l'accueil remplace le chargement infini par un état explicite si TMDB est indisponible", async () => {
  const { elements } = startPage("/index.html", [], async () => ({ ok: false, status: 503 }));
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(elements.get(".hero-title").textContent, "Votre prochaine séance vous attend");
  assert.match(elements.get(".hero-description").textContent, /maintenance/);
  assert.equal(elements.get(".hero-section").dataset.state, "error");
  assert.equal(elements.get(".primary-button").textContent, "Réessayer");
  assert.equal(elements.get("hero-my-list-button").hidden, true);
  assert.equal(elements.get("row-trending").children[0].className, "catalogue-error");
});

test("l'accueil affiche un état vide au lieu du chargement si TMDB ne renvoie aucun titre", async () => {
  const { elements } = startPage("/index.html", [], async () => ({ ok: true, json: async () => ({ results: [] }) }));
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(elements.get(".hero-title").textContent, "Votre prochaine séance vous attend");
  assert.equal(elements.get("row-trending").children[0].className, "empty-catalog-message");
});
