/**
 * The visitor's IP address, used only for limits.
 * The last entry is the one our own proxy added. Earlier ones come from the
 * visitor, who could invent a new one for each request.
 */
export function clientAddress(headers: Headers): string {
  const name = process.env.CLIENT_IP_HEADER || "x-forwarded-for";
  return headers.get(name)?.split(",").at(-1)?.trim() || "unknown";
}
