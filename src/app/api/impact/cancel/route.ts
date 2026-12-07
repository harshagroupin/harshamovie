import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cancelTicketAtImpact } from "@/lib/impact/service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { bookingId, phone } = body as { bookingId?: string; phone?: string };

    if (!bookingId || !phone) {
      return NextResponse.json(
        { error: "Booking ID and registered phone number are required" },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const { data: booking } = await supabase
      .from("bookings")
      .select("*, showtime:showtimes(show_date, show_time)")
      .eq("booking_id", bookingId)
      .single();

    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    // Verify ownership via registered phone number
    if (String(booking.phone).trim() !== String(phone).trim()) {
      return NextResponse.json(
        { error: "Phone number does not match this booking" },
        { status: 403 }
      );
    }

    if (booking.booking_status !== "confirmed") {
      return NextResponse.json(
        { error: "Only confirmed tickets can be cancelled" },
        { status: 400 }
      );
    }

    // Per PDF Page 14: Cancel Ticket Transaction is allowed only before 4 hours of show start time (IST)
    const showtime = booking.showtime as { show_date?: string; show_time?: string } | null;
    if (showtime?.show_date && showtime?.show_time) {
      const timeStr = showtime.show_time.length === 5 ? `${showtime.show_time}:00` : showtime.show_time;
      const showStart = new Date(`${showtime.show_date}T${timeStr}+05:30`);
      const hoursLeft = (showStart.getTime() - Date.now()) / (1000 * 60 * 60);
      if (hoursLeft < 4) {
        return NextResponse.json(
          { error: "Tickets can only be cancelled at least 4 hours before showtime." },
          { status: 400 }
        );
      }
    }

    // If synced with Impact, cancel at theatre POS
    if (booking.impact_reference_id && booking.paytm_order_id) {
      const { data: txn } = await supabase
        .from("payment_transactions")
        .select("txn_id")
        .eq("order_id", booking.paytm_order_id)
        .maybeSingle();

      const cancelRes = await cancelTicketAtImpact({
        transactionNumber: txn?.txn_id || booking.paytm_order_id,
        receiptNumber: booking.paytm_order_id,
      });

      if (!cancelRes.cancelled) {
        return NextResponse.json({ error: cancelRes.message }, { status: 400 });
      }
    }

    // Release seats in Supabase
    if (booking.showtime_id && Array.isArray(booking.selected_seats)) {
      await supabase.rpc("release_seats_safe", {
        p_showtime_id: booking.showtime_id,
        p_seats: booking.selected_seats as string[],
      });
    }

    await supabase
      .from("bookings")
      .update({
        booking_status: "cancelled",
        impact_sync_status: "cancelled",
      })
      .eq("booking_id", bookingId);

    return NextResponse.json({
      success: true,
      message: "Ticket cancelled successfully. Refund will be processed within 5–7 business days.",
    });
  } catch (err) {
    console.error("[API /impact/cancel] Error:", err);
    return NextResponse.json({ error: "Failed to cancel ticket" }, { status: 500 });
  }
}
