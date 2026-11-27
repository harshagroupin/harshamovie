import { NextRequest, NextResponse } from "next/server";
import { verifySignature, getTransactionStatus } from "@/lib/paytm";
import { createAdminClient } from "@/lib/supabase/admin";
import { APP_URL } from "@/lib/constants";
import { confirmBookingAtImpact, releaseSeatsAtImpact } from "@/lib/impact/service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    // ─── Parse Paytm Form-Encoded Callback ─────────────
    const formData = await request.formData();
    const params: Record<string, string> = {};
    formData.forEach((value, key) => {
      params[key] = value.toString();
    });

    const orderId = params.ORDERID;
    const checksumHash = params.CHECKSUMHASH;

    if (!orderId || !checksumHash) {
      return NextResponse.redirect(
        new URL("/booking/checkout?error=invalid_callback", APP_URL),
        { status: 303 }
      );
    }

    // ─── Verify Checksum Signature ─────────────────────
    const merchantKey = process.env.PAYTM_MERCHANT_KEY?.replace(/^['"]|['"]$/g, "")!;
    const verifyParams = { ...params };
    delete verifyParams.CHECKSUMHASH;

    const isValid = await verifySignature(verifyParams, merchantKey, checksumHash);
    if (!isValid) {
      const isVoucherOrder = orderId.startsWith("VCH");
      const errRedirect = isVoucherOrder
        ? `/booking/voucher-status?orderId=${orderId}&error=invalid_signature`
        : `/booking/payment-status?orderId=${orderId}&error=invalid_signature`;
      return NextResponse.redirect(new URL(errRedirect, APP_URL), { status: 303 });
    }

    // ─── Server-side Transaction Verification ──────────
    const statusResult = await getTransactionStatus(orderId);
    const txnStatus = statusResult?.body?.resultInfo?.resultStatus;
    const txnId = statusResult?.body?.txnId || params.TXNID || orderId;

    const supabase = createAdminClient();

    const { data: txn } = await supabase
      .from("payment_transactions")
      .select("*")
      .eq("order_id", orderId)
      .single();

    if (!txn) {
      return NextResponse.redirect(
        new URL("/booking/checkout?error=transaction_not_found", APP_URL),
        { status: 303 }
      );
    }

    const isVoucherOrder = orderId.startsWith("VCH");

    if (txn.status === "success") {
      return NextResponse.redirect(
        new URL(
          isVoucherOrder
            ? `/booking/voucher-status?orderId=${orderId}`
            : `/booking/confirmation?id=${txn.booking_id}`,
          APP_URL
        ),
        { status: 303 }
      );
    }

    if (txnStatus === "TXN_SUCCESS") {
      await supabase
        .from("payment_transactions")
        .update({
          status: "success",
          txn_id: txnId,
          gateway_response: statusResult.body || params,
          checksum: checksumHash,
          updated_at: new Date().toISOString(),
        })
        .eq("order_id", orderId);

      if (isVoucherOrder) {
        const { data: userVoucher } = await supabase
          .from("user_vouchers")
          .update({ payment_status: "completed" })
          .eq("paytm_order_id", orderId)
          .select("voucher_id")
          .maybeSingle();

        if (userVoucher?.voucher_id) {
          await supabase.rpc("increment_voucher_usage", {
            p_voucher_id: userVoucher.voucher_id,
          });
        }

        return NextResponse.redirect(
          new URL(`/booking/voucher-status?orderId=${orderId}`, APP_URL),
          { status: 303 }
        );
      }

      // Fetch booking for Impact POS confirmation + promo increment
      const { data: booking } = await supabase
        .from("bookings")
        .select("*")
        .eq("booking_id", txn.booking_id)
        .single();

      // Confirm ticket at Impact POS to get official Reference_ID for QR code
      let impactUpdate: Record<string, unknown> = {};
      if (booking?.impact_blocked_id && !booking?.impact_reference_id) {
        const impRes = await confirmBookingAtImpact({
          bookingId: txn.booking_id,
          blockedId: booking.impact_blocked_id,
          transactionNo: txnId,
          receiptNo: orderId,
          totalAmount: Number(booking.final_amount) || Number(txn.txn_amount),
          customerName: booking.customer_name,
          phone: booking.phone,
          email: booking.email,
        });

        if (impRes.confirmed && impRes.referenceId) {
          impactUpdate = {
            impact_reference_id: impRes.referenceId,
            impact_sync_status: "confirmed",
          };
        } else if (!impRes.skipped) {
          impactUpdate = {
            impact_sync_status: "needs_recovery",
          };
        }
      }

      await supabase
        .from("bookings")
        .update({
          payment_status: "completed",
          booking_status: "confirmed",
          paytm_order_id: orderId,
          ...impactUpdate,
        })
        .eq("booking_id", txn.booking_id);

      if (booking?.promo_code_used) {
        await supabase.rpc("increment_promo_usage", {
          promo_code: booking.promo_code_used,
        });
      }

      return NextResponse.redirect(
        new URL(`/booking/confirmation?id=${txn.booking_id}`, APP_URL),
        { status: 303 }
      );
    } else if (txnStatus === "PENDING") {
      await supabase
        .from("payment_transactions")
        .update({
          status: "pending",
          txn_id: txnId,
          gateway_response: statusResult.body || params,
          updated_at: new Date().toISOString(),
        })
        .eq("order_id", orderId);

      if (isVoucherOrder) {
        await supabase
          .from("user_vouchers")
          .update({ payment_status: "pending" })
          .eq("paytm_order_id", orderId);
      }

      const pendingRedirect = isVoucherOrder
        ? `/booking/voucher-status?orderId=${orderId}&status=pending`
        : `/booking/payment-status?orderId=${orderId}&status=pending`;

      return NextResponse.redirect(new URL(pendingRedirect, APP_URL), { status: 303 });
    } else {
      await supabase
        .from("payment_transactions")
        .update({
          status: "failed",
          txn_id: txnId,
          gateway_response: statusResult.body || params,
          updated_at: new Date().toISOString(),
        })
        .eq("order_id", orderId);

      if (isVoucherOrder) {
        await supabase
          .from("user_vouchers")
          .update({ payment_status: "failed" })
          .eq("paytm_order_id", orderId);

        return NextResponse.redirect(
          new URL(`/booking/voucher-status?orderId=${orderId}&error=payment_failed`, APP_URL),
          { status: 303 }
        );
      }

      const { data: booking } = await supabase
        .from("bookings")
        .select("*, showtime:showtimes(show_date, show_time)")
        .eq("booking_id", txn.booking_id)
        .single();

      if (booking && booking.booking_status !== "cancelled") {
        await supabase.rpc("release_seats_safe", {
          p_showtime_id: booking.showtime_id,
          p_seats: booking.selected_seats as string[],
        });

        if (booking.impact_showkey && booking.impact_class_id && booking.impact_theater_id) {
          const st = booking.showtime as { show_date?: string; show_time?: string } | null;
          await releaseSeatsAtImpact({
            showkey: booking.impact_showkey,
            classId: booking.impact_class_id,
            showDate: st?.show_date,
            showTime: st?.show_time,
            seats: (booking.selected_seats as string[]) || [],
            theaterId: booking.impact_theater_id,
          });
        }

        await supabase
          .from("bookings")
          .update({
            payment_status: "failed",
            booking_status: "cancelled",
            ...(booking.impact_blocked_id ? { impact_sync_status: "released" } : {}),
          })
          .eq("booking_id", txn.booking_id);
      }

      return NextResponse.redirect(
        new URL(`/booking/payment-status?orderId=${orderId}&error=payment_failed`, APP_URL),
        { status: 303 }
      );
    }
  } catch (err) {
    console.error("[Paytm Callback] Unhandled:", err);
    return NextResponse.redirect(
      new URL("/booking/checkout?error=callback_error", APP_URL),
      { status: 303 }
    );
  }
}
