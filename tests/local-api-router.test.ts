import { describe, expect, it } from "vitest";
import { parseLocalApiRoute, routeSegments } from "../packages/server/src/local-api-router.ts";

describe("local API router", () => {
  it("normalizes /api-prefixed paths into method-aware route matches", () => {
    const route = parseLocalApiRoute(new Request("http://127.0.0.1:4184/api/local-model/runtime/start?model=demo", {
      method: "POST"
    }));

    expect(route.path).toBe("local-model/runtime/start");
    expect(routeSegments(route)).toEqual(["local-model", "runtime", "start"]);
    expect(route.searchParams.get("model")).toBe("demo");
    expect(route.is("POST", "local-model/runtime/start")).toBe(true);
    expect(route.is(["GET", "POST"], ["local-model", "runtime", "start"])).toBe(true);
    expect(route.is("GET", "local-model/runtime/start")).toBe(false);
  });
});
