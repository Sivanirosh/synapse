export function publicAssetPath(path: string): string {
  const base = (import.meta as unknown as { readonly env?: { readonly BASE_URL?: string } }).env?.BASE_URL ?? "/";
  return `${base.replace(/\/?$/, "/")}${path.replace(/^\/+/, "")}`;
}
