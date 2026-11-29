/** Validate browser mutations; loopback aliases are only accepted by next dev. */
export function trustedRequestOrigin(request: Request, configured: string | undefined, environment: string | undefined): string | null {
  const origin = request.headers.get("origin");
  if (!origin || !configured) return null;
  try {
    const canonical = new URL(configured);
    if (origin === canonical.origin) return origin;
    if (environment !== "development") return null;
    const candidate = new URL(origin);
    const target = new URL(request.url);
    const loopback = (url: URL) => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    // Never trust arbitrary Host/Forwarded values or a different local service.
    if (origin !== candidate.origin || !loopback(canonical) || !loopback(candidate) || !loopback(target)) return null;
    if (candidate.protocol !== canonical.protocol || target.protocol !== canonical.protocol
      || candidate.port !== canonical.port || target.port !== canonical.port) return null;
    if ((request.headers.get("host") ?? target.host) !== candidate.host) return null;
    return candidate.origin;
  } catch {
    return null;
  }
}
