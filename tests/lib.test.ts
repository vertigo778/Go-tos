import { describe, expect, it } from "vitest";
import { coordsFromUrl, listNameFromFilename, parseCsv, parseTakeoutCsv } from "@/lib/takeout";
import { listSlug, slugify } from "@/lib/slug";
import { initials, placeMeta, survivalRate, timeAgo } from "@/lib/format";
import { hotRank } from "@/lib/rank";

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
