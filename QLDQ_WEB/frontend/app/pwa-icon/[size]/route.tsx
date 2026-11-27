import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

const SUPPORTED_SIZES = new Set([192, 512]);

export async function GET(request: Request, context: RouteContext<"/pwa-icon/[size]">) {
  const { size: rawSize } = await context.params;
  const size = Number(rawSize);
  if (!SUPPORTED_SIZES.has(size)) {
    return new Response("Kích thước biểu tượng không hợp lệ.", { status: 404 });
  }

  const logo = await readFile(path.join(process.cwd(), "public", "static", "logo.jpg"));
  const logoUrl = `data:image/jpeg;base64,${logo.toString("base64")}`;
  const maskable = new URL(request.url).searchParams.get("purpose") === "maskable";
  const inset = maskable ? Math.round(size * 0.12) : 0;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#ffffff",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        alt=""
        src={logoUrl}
        width={size - inset * 2}
        height={size - inset * 2}
        style={{ objectFit: "contain" }}
      />
    </div>,
    {
      width: size,
      height: size,
      headers: { "Cache-Control": "public, max-age=3600" },
    },
  );
}
