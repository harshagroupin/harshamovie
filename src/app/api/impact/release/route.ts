import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { releaseSeatsAtImpact } from "@/lib/impact/service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { orderId, bookingId } = body as { orderId?: string; bookingId?: string };

    if (!orderId && !bookingId) {
      return NextResponse.json({ error: "orderId or bookingId required" }, { status: 400 });
    }

    const supabase = createAdminClient();
    const query = supabase
      .from("bookings")
      .select("*, showtime:showtimes(show_date, show_time)")
      .limit(1);

    const { data: booking } = orderId
      ? await query.eq("paytm_order_id", orderId).maybeSingle()
      : await query.eq("booking_id", bookingId!).maybeSingle();

    if (!booking) {
      return NextResponse.json({ released: false, message: "Booking not found" }, { status: 404 });
    }

    if (booking.booking_status === "confirmed" || booking.payment_status === "completed") {
      return NextResponse.json({
        released: false,
        message: "Cannot release seats of a confirmed booking",
      });
    }

    const seats = (booking.selected_seats as string[]) || [];
    const showtime = booking.showtime as { show_date?: string; show_time?: string } | null;

    // Release at Impact POS if blocked there
    if (booking.impact_showkey && booking.impact_class_id && booking.impact_theater_id) {
      await releaseSeatsAtImpact({
        showkey: booking.impact_showkey,
        classId: booking.impact_class_id,
        showDate: showtime?.show_date,
        showTime: showtime?.show_time,
        seats,
        theaterId: booking.impact_theater_id,
      });
    }

    // Release in Supabase
    if (booking.showtime_id && seats.length > 0) {
      await supabase.rpc("release_seats_safe", {
        p_showtime_id: booking.showtime_id,
        p_seats: seats,
      });
    }

    await supabase
      .from("bookings")
      .update({
        booking_status: "cancelled",
        payment_status: "failed",
        impact_sync_status: "released",
      })
      .eq("booking_id", booking.booking_id);

    return NextResponse.json({ released: true, bookingId: booking.booking_id });
  } catch (err) {
    console.error("[API /impact/release] Error:", err);
    return NextResponse.json({ error: "Failed to release seats" }, { status: 500 });
  }
}
