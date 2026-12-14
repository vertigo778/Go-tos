import { describe, expect, it } from "vitest";
import { coordsFromUrl, listNameFromFilename, parseCsv, parseTakeoutCsv } from "@/lib/takeout";
import { listSlug, slugify } from "@/lib/slug";
import { initials, placeMeta, survivalRate, timeAgo } from "@/lib/format";
import { hotRank } from "@/lib/rank";
import { parseSearch } from "@/lib/search-query";

describe("parseCsv", () => {
  it("handles quotes, doubled quotes, commas and newlines in fields", () => {
    const rows = parseCsv('a,b\r\n"x, y","say ""hi"""\n"multi\nline",z');
    expect(rows).toEqual([["a", "b"], ["x, y", 'say "hi"'], ["multi\nline", "z"]]);
  });
  it("strips a BOM", () => {
    expect(parseCsv("﻿Title\nA")[0]).toEqual(["Title"]);
  });
});

describe("parseTakeoutCsv", () => {
  const csv = [
    "Title,Note,URL,Tags,Comment",
    "",
    `Leo's Tacos Truck,"Al pastor, after 9pm",https://www.google.com/maps/place/Leo's+Tacos+Truck/data=!4m2!3m1!1s0x80c2b8:0x1,,`,
    `,,"https://www.google.com/maps/search/34.0418,-118.2531",,`,
    `Sonoratown,,"https://www.google.com/maps/place/Sonoratown/@34.0418,-118.2531,17z",,"Chivichanga\nno debate"`,
  ].join("\n");

  it("reads titles, notes and comments", () => {
    const rows = parseTakeoutCsv(csv);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ title: "Leo's Tacos Truck", note: "Al pastor, after 9pm", lat: null });
    expect(rows[2].note).toBe("Chivichanga no debate");
  });
  it("names dropped pins and keeps their coordinates", () => {
    const rows = parseTakeoutCsv(csv);
    expect(rows[1]).toMatchObject({ title: "Dropped pin", lat: 34.0418, lng: -118.2531 });
    expect(rows[2]).toMatchObject({ lat: 34.0418, lng: -118.2531 });
  });
  it("rejects files that aren't Takeout lists", () => {
    expect(() => parseTakeoutCsv("foo,bar\n1,2")).toThrow();
  });
  it("returns nothing for an empty file", () => {
    expect(parseTakeoutCsv("")).toEqual([]);
  });
});

describe("coordsFromUrl", () => {
  it("reads !3d!4d data urls", () => {
    expect(coordsFromUrl("https://www.google.com/maps/place/X/data=!3d34.1!4d-118.2")).toEqual({ lat: 34.1, lng: -118.2 });
  });
  it("ignores urls without coordinates", () => {
    expect(coordsFromUrl("https://www.google.com/maps/place/X/data=!4m2!3m1!1s0x1:0x2")).toBeNull();
  });
});

describe("slugs", () => {
  it("slugifies titles", () => {
    expect(slugify("My LA taco go-tos, after 12 years!")).toBe("my-la-taco-go-tos-after-12-years");
    expect(slugify("Café & Crêpes")).toBe("cafe-and-crepes");
    expect(slugify("!!!")).toBe("list");
  });
  it("adds a short unique suffix", () => {
    expect(listSlug("Best tacos")).toMatch(/^best-tacos-[a-z2-9]{4}$/);
  });
  it("matches the database slug rule", () => {
    for (const t of ["  -- weird -- ", "Ünïcødé", "a".repeat(200), "Tokyo 48h"]) {
      expect(listSlug(t)).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });
  it("names imported lists from the file", () => {
    expect(listNameFromFilename("Want to go.csv")).toBe("Want to go");
  });
});

describe("format", () => {
  it("initials", () => {
    expect(initials("Maya Okafor")).toBe("MO");
    expect(initials("jorge")).toBe("JO");
  });
  it("timeAgo", () => {
    const now = new Date("2026-12-13T12:00:00Z");
    expect(timeAgo("2026-12-10T12:00:00Z", now)).toBe("3 days ago");
    expect(timeAgo("2026-12-13T11:59:30Z", now)).toBe("just now");
  });
  it("placeMeta", () => {
    expect(placeMeta({ neighborhood: "Mid-City", primary_type: "Taco truck", price_level: 1 })).toBe("Mid-City · Taco truck · $");
  });
  it("survivalRate", () => {
    expect(survivalRate(47, 50)).toBe(94);
    expect(survivalRate(0, 0)).toBeNull();
  });
});

describe("hotRank", () => {
  it("prefers a fresh list over an old one with the same score", () => {
    const now = Date.parse("2026-12-13T12:00:00Z");
    expect(hotRank(10, "2026-12-13T10:00:00Z", now)).toBeGreaterThan(hotRank(10, "2026-12-01T10:00:00Z", now));
  });
  it("treats negative scores as zero", () => {
    expect(hotRank(-5, null)).toBe(hotRank(0, null));
  });
});

import { extractWebList, namesMatch } from "@/lib/web-list";
import { isPrivate } from "@/lib/ip";

describe("extractWebList", () => {
  it("reads a JSON-LD ItemList and fills in addresses from embedded venue data", () => {
    const html = `<html><head><title>Ignored | Site</title>
      <meta property="og:site_name" content="Eater LA">
      <script type="application/ld+json">{"@type":"ItemList","name":"The 38 Best Restaurants","itemListElement":[
        {"@type":"ListItem","position":1,"item":{"@type":"Restaurant","name":"Betsy","url":"x"}},
        {"@type":"ListItem","position":2,"item":{"@type":"Restaurant","name":"Alto &amp; Co"}}]}</script>
      <script id="__NEXT_DATA__" type="application/json">{"props":{"mapPoints":[
        {"name":"Betsy","address":"875 E Mariposa St, Altadena","location":{"latitude":34.18,"longitude":-118.13},"description":"Long review text"}]}}</script>
      </head><body><h2>Something else</h2></body></html>`;
    const r = extractWebList(html);
    expect(r.source).toBe("itemlist");
    expect(r.title).toBe("The 38 Best Restaurants");
    expect(r.siteName).toBe("Eater LA");
    expect(r.places).toEqual([
      { name: "Betsy", address: "875 E Mariposa St, Altadena", lat: 34.18, lng: -118.13 },
      { name: "Alto & Co", address: null, lat: null, lng: null },
    ]);
    // No write-up text is carried over.
    expect(JSON.stringify(r)).not.toContain("Long review text");
  });

  it("falls back to numbered headings and skips boilerplate", () => {
    const html = `<title>Best Tacos in LA - Blog</title><h2>1. Leo's Tacos Truck</h2><h2>2) Sonoratown</h2><h3>Related stories</h3><h2>Why should you trust us?</h2>`;
    const r = extractWebList(html);
    expect(r.source).toBe("headings");
    expect(r.title).toBe("Best Tacos in LA");
    expect(r.places.map((p) => p.name)).toEqual(["Leo's Tacos Truck", "Sonoratown"]);
  });

  it("returns nothing for a page without places", () => {
    expect(extractWebList("<p>hello</p>").places).toEqual([]);
  });
});

describe("namesMatch", () => {
  it("accepts close names and rejects unrelated ones", () => {
    expect(namesMatch("Holy Basil Atwater Village", "Holy Basil")).toBe(true);
    expect(namesMatch("Leo's Tacos Truck", "Leo's Tacos Truck #1")).toBe(true);
    expect(namesMatch("Café Tropical", "Cafe Tropical")).toBe(true);
    expect(namesMatch("Related stories", "Story Tavern")).toBe(false);
  });
});

describe("isPrivate", () => {
  it("flags private and loopback addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.0.5", "172.20.0.1", "169.254.169.254", "::1", "fd00::1", "::ffff:127.0.0.1"]) {
      expect(isPrivate(ip)).toBe(true);
    }
    expect(isPrivate("151.101.1.1")).toBe(false);
    expect(isPrivate("2606:4700::1111")).toBe(false);
  });
});

import { cityForPoints, cityFromName } from "@/lib/city-guess";
import type { City } from "@/lib/types";

const city = (slug: string, name: string, lat: number, lng: number, extra: Partial<City> = {}): City => ({
  id: slug, slug, name, region: null, country: "USA", tagline: null, radius_m: 30000, is_launched: true, is_multi: false, lat, lng, ...extra,
});
const CITIES = [
  city("los-angeles", "Los Angeles", 34.05, -118.24),
  city("chicago", "Chicago", 41.88, -87.63),
  city("new-york", "New York", 40.75, -73.99),
  city("many", "Many cities", 0, 0, { is_multi: true }),
];

describe("city guessing", () => {
  it("reads a city from a file name, including nicknames", () => {
    expect(cityFromName("Chicago food.csv", CITIES)?.slug).toBe("chicago");
    expect(cityFromName("NYC pizza.csv", CITIES)?.slug).toBe("new-york");
    expect(cityFromName("LA tacos.csv", CITIES)?.slug).toBe("los-angeles");
    expect(cityFromName("Want to go.csv", CITIES)).toBeNull();
    expect(cityFromName("Palace hotels.csv", CITIES)).toBeNull();
  });

  it("picks the city most places are in, or Many cities when they spread out", () => {
    const la = { lat: 34.07, lng: -118.3 };
    const chi = { lat: 41.9, lng: -87.65 };
    expect(cityForPoints([la, la, la, chi], CITIES)?.slug).toBe("los-angeles");
    expect(cityForPoints([la, chi], CITIES)?.slug).toBe("many");
    expect(cityForPoints([{ lat: 48.85, lng: 2.35 }], CITIES)?.slug).toBe("many");
    expect(cityForPoints([], CITIES)).toBeNull();
  });
});

import { builtInListFor } from "@/lib/takeout";

describe("builtInListFor", () => {
  it("spots Google's Favorites and Want to go exports", () => {
    expect(builtInListFor("Favorite places.csv")).toBe("favorites");
    expect(builtInListFor("Favourite places (1).csv")).toBe("favorites");
    expect(builtInListFor("Want to go.csv")).toBe("want_to_go");
    expect(builtInListFor("Want to go in Chicago.csv")).toBeNull();
    expect(builtInListFor("Tacos.csv")).toBeNull();
  });
});

describe("parseSearch", () => {
  const cities = [
    { id: "la", slug: "los-angeles", name: "Los Angeles", is_multi: false },
    { id: "ny", slug: "new-york", name: "New York", is_multi: false },
    { id: "many", slug: "many", name: "Many cities", is_multi: true },
  ] as unknown as import("@/lib/types").City[];
  it("pulls the city out and keeps topic words", () => {
    const r = parseSearch("brunch los angeles", cities);
    expect(r.city?.id).toBe("la");
    expect(r.words).toEqual(["brunch"]);
  });
  it("understands nicknames, drops filler and trims plurals", () => {
    const r = parseSearch("Best tacos in LA", cities);
    expect(r.city?.id).toBe("la");
    expect(r.words).toEqual(["taco"]);
  });
  it("works without a city", () => {
    expect(parseSearch("coffee shops", cities)).toEqual({ city: null, words: ["coffee", "shop"] });
  });
});
