import { NextRequest, NextResponse } from "next/server";
import { getLiveSeatMapForShowtime } from "@/lib/impact/service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const showtimeId = request.nextUrl.searchParams.get("showtimeId");
    if (!showtimeId) {
      return NextResponse.json(
        { error: "showtimeId query parameter is required" },
        { status: 400 }
      );
    }

    const seatMap = await getLiveSeatMapForShowtime(showtimeId);
    if (!seatMap) {
      return NextResponse.json({ error: "Showtime not found" }, { status: 404 });
    }

    return NextResponse.json(seatMap, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (err) {
    console.error("[API /impact/seats] Error:", err);
    return NextResponse.json(
      { error: "Failed to fetch live seat layout" },
      { status: 500 }
    );
  }
}
