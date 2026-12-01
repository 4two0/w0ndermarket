import { NextRequest, NextResponse } from "next/server";
import { endSession } from "@/lib/auth";

// Logout per POST (z. B. <form method="post" action="/logout">). Kein GET, damit
// fremde Seiten niemanden per Link/Bild ausloggen können.
export async function POST(req: NextRequest) {
  endSession();
  return NextResponse.redirect(new URL("/", req.url), 303);
}
