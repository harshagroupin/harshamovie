import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { initiateTransaction } from "@/lib/paytm";
import { paymentRateLimiter, getClientIp } from "@/lib/rate-limit";
import {
  generateIdempotencyKey,
  generateOrderId,
  validateAmount,
  isSuspiciousRequest,
} from "@/lib/payment-security";
import { createOrderSchema } from "@/lib/validators/payment";
import { calculateSubtotal } from "@/lib/seat-layouts";
import { generateBookingId } from "@/lib/utils";
import { APP_URL } from "@/lib/constants";
import { validatePromoCode } from "@/actions/promos";
import { blockSeatsAtImpact, releaseSeatsAtImpact } from "@/lib/impact/service";
import type { ImpactShowRate, Showtime } from "@/lib/types";

export const dynamic = "force-dynamic";

async function validatePromoCodeAndCalculateDiscount(
  promoCode: string | undefined,
  subtotal: number
): Promise<{ verifiedDiscount: number; promoCodeUsed: string | null }> {
  if (!promoCode) {
    return { verifiedDiscount: 0, promoCodeUsed: null };
  }

  const result = await validatePromoCode(promoCode);
  if (!result.valid) {
    return { verifiedDiscount: 0, promoCodeUsed: null };
  }

  let verifiedDiscount = 0;
  if (result.type === "percentage") {
    verifiedDiscount = (subtotal * result.discount) / 100;
  } else {
    verifiedDiscount = result.discount;
  }

  return {
    verifiedDiscount: Math.min(subtotal, verifiedDiscount),
    promoCodeUsed: promoCode.toUpperCase(),
  };
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);

  try {
    // ─── Rate Limiting ─────────────────────────────────
    const rateCheck = paymentRateLimiter.check(ip);
    if (!rateCheck.success) {
      console.warn(`[CreateOrder] Rate limited: ${ip}`);
      return NextResponse.json(
        { error: "Too many requests. Please wait and try again." },
        { status: 429, headers: { "Retry-After": "60" } }
      );
    }

    // ─── Bot Protection ────────────────────────────────
    const ua = request.headers.get("user-agent");
    if (isSuspiciousRequest(ua)) {
      console.warn(`[CreateOrder] Blocked suspicious UA: ${ua?.slice(0, 50)}`);
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // ─── Validate Input ────────────────────────────────
    const rawBody = await request.json();
    const parsed = createOrderSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const supabase = createAdminClient();

    // ─── Auto-Release Expired Seat Locks ───────────────
    try {
      await supabase.rpc("release_expired_bookings");
    } catch (rpcErr) {
      console.error("[CreateOrder] Failed to auto-release expired locks:", rpcErr);
    }

    // ─── Server-Side Calculations & Verification ───────
    const { data: showtimeData, error: stErr } = await supabase
      .from("showtimes")
      .select("*")
      .eq("id", input.showtimeId)
      .single();

    if (stErr || !showtimeData) {
      return NextResponse.json({ error: "Showtime not found" }, { status: 404 });
    }

    const showtime = showtimeData as Showtime;
    const impactRates = (showtime.impact_rates || []) as ImpactShowRate[];

    // Resolve server-side subtotal (Impact class rate takes precedence when linked)
    let matchedImpactRate: ImpactShowRate | undefined;
    if (input.classId && impactRates.length > 0) {
      matchedImpactRate = impactRates.find((r) => r.classId === input.classId);
    }

    let serverSubtotal: number;
    if (matchedImpactRate && matchedImpactRate.price > 0) {
      serverSubtotal = matchedImpactRate.price * input.selectedSeats.length;
    } else {
      serverSubtotal = calculateSubtotal(input.selectedSeats, showtime.screen_name, {
        premium: showtime.price_premium,
        gold: showtime.price_gold,
        recliner: showtime.price_recliner,
        base: showtime.price,
      });
    }

    if (!validateAmount(input.subtotal, serverSubtotal)) {
      console.error(
        `[CreateOrder] Amount mismatch: client=${input.subtotal} server=${serverSubtotal} ip=${ip}`
      );
      return NextResponse.json(
        { error: "Price mismatch. Please refresh and try again." },
        { status: 400 }
      );
    }

    // Recalculate verifiedDiscount and serverFinalAmount
    const { verifiedDiscount, promoCodeUsed } = await validatePromoCodeAndCalculateDiscount(
      input.promoCode,
      serverSubtotal
    );

    const serverFinalAmount = Math.max(0, serverSubtotal - verifiedDiscount);

    if (Math.abs(input.finalAmount - serverFinalAmount) > 0.01) {
      console.error(
        `[CreateOrder] Final amount mismatch: client=${input.finalAmount} server=${serverFinalAmount} ip=${ip}`
      );
      return NextResponse.json(
        { error: "Amount mismatch. Please refresh and try again." },
        { status: 400 }
      );
    }

    // ─── Idempotency: Detect duplicate / retry ─────────
    const idempotencyKey = generateIdempotencyKey(
      input.phone,
      input.showtimeId,
      input.selectedSeats
    );

    const { data: successTxn } = await supabase
      .from("payment_transactions")
      .select("booking_id")
      .eq("idempotency_key", idempotencyKey)
      .eq("status", "success")
      .limit(1)
      .maybeSingle();

    if (successTxn) {
      return NextResponse.json(
        { error: "This booking has already been paid.", bookingId: successTxn.booking_id },
        { status: 409 }
      );
    }

    const { data: pendingTxn } = await supabase
      .from("payment_transactions")
      .select("order_id, booking_id, status")
      .eq("idempotency_key", idempotencyKey)
      .in("status", ["initiated", "pending"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (pendingTxn) {
      await supabase
        .from("payment_transactions")
        .update({ status: "expired", updated_at: new Date().toISOString() })
        .eq("order_id", pendingTxn.order_id);

      const newOrderId = generateOrderId();
      const callbackUrl = `${APP_URL}/api/paytm/callback`;

      await supabase.from("payment_transactions").insert({
        booking_id: pendingTxn.booking_id,
        order_id: newOrderId,
        txn_amount: serverFinalAmount,
        status: "initiated",
        ip_address: ip,
        idempotency_key: idempotencyKey,
      });

      await supabase
        .from("bookings")
        .update({
          paytm_order_id: newOrderId,
          payment_status: "initiated",
          subtotal: serverSubtotal,
          discount: verifiedDiscount,
          final_amount: serverFinalAmount,
          promo_code_used: promoCodeUsed,
        })
        .eq("booking_id", pendingTxn.booking_id);

      try {
        const { txnToken } = await initiateTransaction({
          orderId: newOrderId,
          amount: serverFinalAmount.toFixed(2),
          custId: `CUST_${input.phone}`,
          callbackUrl,
        });

        await supabase
          .from("payment_transactions")
          .update({ status: "pending", updated_at: new Date().toISOString() })
          .eq("order_id", newOrderId);

        return NextResponse.json({
          txnToken,
          orderId: newOrderId,
          mid: process.env.PAYTM_MID?.replace(/^['"]|['"]$/g, ""),
          amount: serverFinalAmount.toFixed(2),
          bookingId: pendingTxn.booking_id,
        });
      } catch (paytmErr) {
        await supabase
          .from("payment_transactions")
          .update({ status: "failed", updated_at: new Date().toISOString() })
          .eq("order_id", newOrderId);
        const msg = paytmErr instanceof Error ? paytmErr.message : "Payment initiation failed";
        return NextResponse.json({ error: msg }, { status: 502 });
      }
    }

    // ─── Fresh Booking Flow ────────────────────────────

    // 1. Check local seat availability
    const booked = (showtime.booked_seats as string[]) || [];
    const conflicts = input.selectedSeats.filter((s) => booked.includes(s));
    if (conflicts.length > 0) {
      return NextResponse.json(
        { error: `Seats already booked: ${conflicts.join(", ")}` },
        { status: 409 }
      );
    }

    // 2. Block seats at Impact POS (if this showtime is linked to Impact)
    const effectiveClassId = input.classId || matchedImpactRate?.classId || 1;
    const impactBlock = await blockSeatsAtImpact({
      showtime,
      seats: input.selectedSeats,
      classId: effectiveClassId,
      ipAddress: ip,
      rateId: input.rateId || matchedImpactRate?.rateId,
      rate: matchedImpactRate?.price,
    });

    if (!impactBlock.success) {
      return NextResponse.json(
        { error: impactBlock.message, impactStatusId: impactBlock.statusId },
        { status: 409 }
      );
    }

    // 3. Lock seats atomically in Supabase
    const { error: lockErr } = await supabase.rpc("book_seats_safe", {
      p_showtime_id: input.showtimeId,
      p_seats: input.selectedSeats,
    });

    if (lockErr) {
      console.error("[CreateOrder] RPC book_seats_safe failed:", lockErr.message);
      if (impactBlock.blockedId) {
        await releaseSeatsAtImpact({
          showkey: showtime.impact_showkey,
          classId: effectiveClassId,
          showDate: showtime.show_date,
          showTime: showtime.show_time,
          seats: input.selectedSeats,
          theaterId: showtime.impact_theater_id,
        });
      }
      return NextResponse.json(
        { error: lockErr.message || "Selected seats are no longer available" },
        { status: 409 }
      );
    }

    // 4. Create booking record (including Impact blocking metadata if present)
    const bookingId = generateBookingId();
    const orderId = generateOrderId();

    const bookingPayload: Record<string, unknown> = {
      booking_id: bookingId,
      showtime_id: input.showtimeId,
      customer_name: input.customerName,
      phone: input.phone,
      email: input.email || "",
      selected_seats: input.selectedSeats,
      subtotal: serverSubtotal,
      discount: verifiedDiscount,
      final_amount: serverFinalAmount,
      promo_code_used: promoCodeUsed,
      payment_mode: "paytm",
      payment_status: "initiated",
      booking_status: "pending",
      paytm_order_id: orderId,
    };

    if (impactBlock.blockedId) {
      bookingPayload.impact_blocked_id = impactBlock.blockedId;
      bookingPayload.impact_class_id = effectiveClassId;
      bookingPayload.impact_showkey = showtime.impact_showkey;
      bookingPayload.impact_theater_id = showtime.impact_theater_id;
      bookingPayload.impact_sync_status = "blocked";
    }

    const { error: bookErr } = await supabase.from("bookings").insert(bookingPayload);

    if (bookErr) {
      console.error("[CreateOrder] Booking insert failed:", bookErr.message);
      await supabase.rpc("release_seats_safe", {
        p_showtime_id: input.showtimeId,
        p_seats: input.selectedSeats,
      });
      if (impactBlock.blockedId) {
        await releaseSeatsAtImpact({
          showkey: showtime.impact_showkey,
          classId: effectiveClassId,
          showDate: showtime.show_date,
          showTime: showtime.show_time,
          seats: input.selectedSeats,
          theaterId: showtime.impact_theater_id,
        });
      }
      return NextResponse.json({ error: "Failed to create booking" }, { status: 500 });
    }

    // 5. Create payment transaction record
    await supabase.from("payment_transactions").insert({
      booking_id: bookingId,
      order_id: orderId,
      txn_amount: serverFinalAmount,
      status: "initiated",
      ip_address: ip,
      idempotency_key: idempotencyKey,
    });

    // 6. Initiate Paytm transaction
    const callbackUrl = `${APP_URL}/api/paytm/callback`;

    try {
      const { txnToken } = await initiateTransaction({
        orderId,
        amount: serverFinalAmount.toFixed(2),
        custId: `CUST_${input.phone}`,
        callbackUrl,
      });

      await supabase
        .from("payment_transactions")
        .update({ status: "pending", updated_at: new Date().toISOString() })
        .eq("order_id", orderId);

      console.log(`[CreateOrder] OK: booking=${bookingId} order=${orderId} ₹${serverFinalAmount}`);

      return NextResponse.json({
        txnToken,
        orderId,
        mid: process.env.PAYTM_MID?.replace(/^['"]|['"]$/g, ""),
        amount: serverFinalAmount.toFixed(2),
        bookingId,
      });
    } catch (paytmErr) {
      console.error("[CreateOrder] Paytm initiate failed:", paytmErr);

      await supabase.rpc("release_seats_safe", {
        p_showtime_id: input.showtimeId,
        p_seats: input.selectedSeats,
      });

      if (impactBlock.blockedId) {
        await releaseSeatsAtImpact({
          showkey: showtime.impact_showkey,
          classId: effectiveClassId,
          showDate: showtime.show_date,
          showTime: showtime.show_time,
          seats: input.selectedSeats,
          theaterId: showtime.impact_theater_id,
        });
      }

      await supabase
        .from("bookings")
        .update({
          booking_status: "cancelled",
          payment_status: "failed",
          ...(impactBlock.blockedId ? { impact_sync_status: "released" } : {}),
        })
        .eq("booking_id", bookingId);

      await supabase
        .from("payment_transactions")
        .update({
          status: "failed",
          gateway_response: { error: paytmErr instanceof Error ? paytmErr.message : "Unknown" },
          updated_at: new Date().toISOString(),
        })
        .eq("order_id", orderId);

      const msg = paytmErr instanceof Error ? paytmErr.message : "Payment gateway error";
      return NextResponse.json({ error: msg }, { status: 502 });
    }
  } catch (err) {
    console.error("[CreateOrder] Unhandled:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
