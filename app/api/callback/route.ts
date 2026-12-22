import { complete, origin } from "../../../lib/swiggy";
import { NextResponse } from "next/server";
export async function GET(req: Request) {
  let result = "connected";
  try {
    await complete(new URL(req.url).searchParams);
  } catch {
    result = "failed";
  }
  return NextResponse.redirect(origin + "/?swiggy=" + result, {
    headers: { "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" },
  });
}
