import type { NextRequest } from "next/server";

const DEFAULT_BACKEND_API_URL = "https://api.160-187-229-180.sslip.io/api";
const HOP_BY_HOP_HEADERS = [
  "connection",
  "content-encoding",
  "content-length",
  "host",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
];

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const backendBase = (process.env.BACKEND_API_URL || DEFAULT_BACKEND_API_URL).replace(/\/$/, "");
  const target = new URL(`${backendBase}/${path.map(encodeURIComponent).join("/")}`);
  target.search = request.nextUrl.search;

  const requestHeaders = new Headers(request.headers);
  HOP_BY_HOP_HEADERS.forEach((header) => requestHeaders.delete(header));
  requestHeaders.delete("origin");
  requestHeaders.delete("referer");
  requestHeaders.set("x-forwarded-host", request.nextUrl.host);
  requestHeaders.set("x-forwarded-proto", request.nextUrl.protocol.replace(":", ""));

  const upstream = await fetch(target, {
    method: request.method,
    headers: requestHeaders,
    body: ["GET", "HEAD"].includes(request.method) ? undefined : await request.arrayBuffer(),
    cache: "no-store",
    redirect: "manual",
  });

  const responseHeaders = new Headers(upstream.headers);
  HOP_BY_HOP_HEADERS.forEach((header) => responseHeaders.delete(header));
  responseHeaders.set("cache-control", "no-store");

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
export const OPTIONS = proxy;
