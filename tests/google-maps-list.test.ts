import { describe, expect, it } from "vitest";
import { findLists, getListPath, listIdFromUrl, parseList, placeIdFromFeature } from "@/lib/google-maps-list";

const ID = "AbCdEfGhIjKlMnOpQrStUvWxYz12345";
/** Same shape as a real getlist response, with made-up people. */
const place = (name: string, note: string, lat: number, lng: number) => [
  null,
  [null, null, "", null, `${name} address`, [null, null, lat, lng], ["5177063743705702005", "5951008119559891609"], "/g/x"],
  name,
  note,
];
const list = (id: string, name: string, places: unknown[], type = 1) => [
  [id, type, null, 1, 1], 4, [2, 1, "https://example.com"], ["Sam"], name, "", null, null, places, null, [1], [2], places.length,
];
const body = (v: unknown) => `)]}'\n${JSON.stringify(v)}`;

describe("parseList", () => {
  it("reads the name, places, notes and pins", () => {
    const got = parseList(body([list(ID, "LA eats", [place("Sonoratown", "Chivichanga\nno debate", 34.04, -118.25)])]));
    expect(got).toMatchObject({ id: ID, name: "LA eats", type: 1, count: 1 });
    expect(got?.places).toEqual([
      { name: "Sonoratown", note: "Chivichanga no debate", address: "Sonoratown address", lat: 34.04, lng: -118.25, googlePlaceId: "ChIJdd4hrwug2EcRmSrV3Vo6llI" },
    ]);
  });
  it("returns null for a refused list or an unknown format", () => {
    expect(parseList(body([null, null, [4, "x"]]))).toBeNull();
    expect(parseList("<html>sorry</html>")).toBeNull();
  });
  it("skips places without a name and tolerates missing fields", () => {
    expect(parseList(body([list(ID, "Odd", [[null, null, ""], [null, null, "No pin"]])]))?.places).toEqual([
      { name: "No pin", note: "", address: "", lat: null, lng: null, googlePlaceId: null },
    ]);
  });
});

describe("findLists", () => {
  it("finds lists wherever they are nested, once each", () => {
    const a = list(ID, "LA eats", []);
    const b = list(`${ID}b`, "Want to go", [], 3);
    const refs = findLists(body([null, [[a, b], [a]]]));
    expect(refs.map((r) => [r.name, r.type])).toEqual([["LA eats", 1], ["Want to go", 3]]);
    expect(getListPath(refs[1])).toContain(encodeURIComponent(`!1s${ID}b!2e3`));
  });
});

describe("placeIdFromFeature", () => {
  it("matches Google's published id for London", () => {
    expect(placeIdFromFeature(BigInt("0x47d8a00baf21de75").toString(), BigInt("0x52963a5addd52a99").toString())).toBe("ChIJdd4hrwug2EcRmSrV3Vo6llI");
  });
  it("accepts negative numbers and rejects anything else", () => {
    expect(placeIdFromFeature("5221366245636116631", "-4722237621622612372")).toMatch(/^ChIJ[\w-]{23}$/);
    expect(placeIdFromFeature("abc", "1")).toBeNull();
    expect(placeIdFromFeature(null, undefined)).toBeNull();
  });
});

describe("listIdFromUrl", () => {
  it.each([
    `https://www.google.com/maps/placelists/list/${ID}?g_ep=x`,
    `https://www.google.com/maps/@/data=!3m1!4b1!4m3!11m2!2s${ID}!3e3?entry=tts`,
    `https://www.google.com/maps/@45.6,-131.1,3z/data=!4m2!11m1!2s${ID}?entry=ttu`,
  ])("reads %s", (url) => expect(listIdFromUrl(url)).toBe(ID));
  it("rejects places, other sites and non-links", () => {
    expect(listIdFromUrl("https://www.google.com/maps/place/Bernice/@45.4,-73.5,17z/data=!4m6!3m5!1s0x4cc:0x67d")).toBeNull();
    expect(listIdFromUrl(`https://google.com.evil.example/maps/placelists/list/${ID}`)).toBeNull();
    expect(listIdFromUrl("nope")).toBeNull();
  });
});
