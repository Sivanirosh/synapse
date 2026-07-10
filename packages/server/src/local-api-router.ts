type LocalApiMethod = "GET" | "POST" | "PATCH" | "DELETE" | "OPTIONS";

export type LocalApiRoute = {
  readonly method: string;
  readonly path: string;
  readonly parts: readonly string[];
  readonly searchParams: URLSearchParams;
  readonly is: (method: LocalApiMethod | readonly LocalApiMethod[], path: string | readonly string[]) => boolean;
};

export function parseLocalApiRoute(request: Request): LocalApiRoute {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
  const path = parts.join("/");

  return {
    method,
    path,
    parts,
    searchParams: url.searchParams,
    is(expectedMethod, expectedPath) {
      const methods = Array.isArray(expectedMethod) ? expectedMethod : [expectedMethod];
      const normalizedExpectedPath = Array.isArray(expectedPath) ? expectedPath.join("/") : expectedPath;
      return methods.includes(method as LocalApiMethod) && path === normalizedExpectedPath;
    }
  };
}

export function routeSegments(route: LocalApiRoute): readonly string[] {
  return route.parts;
}
