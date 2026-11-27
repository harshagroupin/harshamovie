"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import QRCode from "qrcode";
import {
  CheckCircle,
  Download,
  MessageCircle,
  Home,
  Clock,
  MapPin,
  Film,
  Calendar,
  Monitor,
  Ticket,
  AlertTriangle,
  Timer,
  Navigation,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageTransition } from "@/components/shared/page-transition";
import { useBookingStore } from "@/hooks/use-booking-store";
import { getBookingById } from "@/actions/bookings";
import { getUserVoucherById } from "@/actions/vouchers";
import { formatCurrency, formatDate, formatTime } from "@/lib/utils";
import { BUSINESS } from "@/lib/constants";
import { toast } from "sonner";
import type { Booking, Movie, Showtime } from "@/lib/types";

function useCountdown(showDate?: string, showTime?: string) {
  const [timeLeft, setTimeLeft] = useState({ h: 0, m: 0, s: 0, expired: true, hoursTotal: 0 });

  useEffect(() => {
    if (!showDate || !showTime) return;

    const tick = () => {
      try {
        const [hours, minutes] = showTime.split(":").map(Number);
        const target = new Date(showDate + "T00:00:00");
        target.setHours(hours, minutes, 0, 0);
        const diff = target.getTime() - Date.now();
        if (diff <= 0) {
          setTimeLeft({ h: 0, m: 0, s: 0, expired: true, hoursTotal: 0 });
        } else {
          setTimeLeft({
            h: Math.floor(diff / 3600000),
            m: Math.floor((diff % 3600000) / 60000),
            s: Math.floor((diff % 60000) / 1000),
            expired: false,
            hoursTotal: diff / 3600000,
          });
        }
      } catch {
        setTimeLeft({ h: 0, m: 0, s: 0, expired: true, hoursTotal: 0 });
      }
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [showDate, showTime]);

  return timeLeft;
}

export function ConfirmationContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const bookingId = searchParams.get("id");
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [cancelling, setCancelling] = useState(false);
  const { reset } = useBookingStore();

  useEffect(() => {
    async function fetchBooking() {
      if (!bookingId) {
        setLoading(false);
        return;
      }
      const data = await getBookingById(bookingId);
      if (data) {
        setBooking(data);
        setLoading(false);
        reset();
      } else {
        try {
          const voucher = await getUserVoucherById(bookingId);
          if (voucher) {
            router.replace(`/booking/voucher-status?orderId=${voucher.paytm_order_id}`);
            return;
          }
        } catch {
          // Ignore
        }
        setBooking(null);
        setLoading(false);
      }
    }
    fetchBooking();
  }, [bookingId, reset, router]);

  // Generate REAL scannable QR code containing ONLY the Booking ID / Impact Reference_ID (per PDF Page 30)
  useEffect(() => {
    if (!booking) return;
    const qrPayload = booking.impact_reference_id || booking.booking_id;
    QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: "M",
      color: {
        dark: "#0E0E12",
        light: "#FFFFFF",
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error("QR generation failed:", err));
  }, [booking]);

  const handleCancelTicket = async () => {
    if (!booking) return;
    if (!confirm("Are you sure you want to cancel this ticket?")) return;
    setCancelling(true);
    try {
      const res = await fetch("/api/impact/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: booking.booking_id,
          phone: booking.phone,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Cancellation failed");
      toast.success(data.message || "Ticket cancelled");
      setBooking({ ...booking, booking_status: "cancelled" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel ticket");
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAFAFB]">
        <div className="w-14 h-14 rounded-2xl bg-[#0E0E12] flex items-center justify-center animate-pulse">
          <Film className="w-7 h-7 text-[#D91E36]" />
        </div>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#FAFAFB] px-4 text-center">
        <p className="text-[#4B4F5C] font-semibold">Booking not found.</p>
        <Link href="/">
          <Button className="bg-[#D91E36] hover:bg-[#B5152A] rounded-xl font-bold">
            Back to Home
          </Button>
        </Link>
      </div>
    );
  }

  const showtime = booking.showtime;
  const movie = showtime?.movie;
  const isPending = booking.booking_status === "pending";
  const isCancelled = booking.booking_status === "cancelled";
  const entryBookingCode = booking.impact_reference_id || booking.booking_id;

  return (
    <PageTransition>
      <div className="min-h-screen pt-6 pb-24 lg:pb-14 bg-[#F4F5F8] print:pt-0 print:pb-0 print:min-h-0 print:bg-transparent">
        <div className="max-w-[440px] mx-auto px-4 print:max-w-[400px] print:w-full print:p-0">
          {/* Status Banner */}
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="text-center mb-6 print:hidden"
          >
            <div
              className={`w-16 h-16 rounded-full mx-auto flex items-center justify-center mb-3 ${
                isCancelled
                  ? "bg-[#FEF2F2]"
                  : isPending
                  ? "bg-[#FFFBEB]"
                  : "bg-[#F0FDF4]"
              }`}
            >
              {isCancelled ? (
                <XCircle className="w-9 h-9 text-[#EF4444]" />
              ) : isPending ? (
                <Clock className="w-9 h-9 text-[#F59E0B]" />
              ) : (
                <CheckCircle className="w-9 h-9 text-[#16A34A]" />
              )}
            </div>
            <h1 className="text-2xl font-black text-[#0E0E12] mb-1">
              {isCancelled
                ? "Ticket Cancelled"
                : isPending
                ? "Booking Pending"
                : "Booking Confirmed!"}
            </h1>
            <p className="text-[#717582] text-sm">
              {isCancelled
                ? "This booking has been cancelled."
                : isPending
                ? "Waiting for payment confirmation."
                : "Show the QR code below directly at the cinema entrance."}
            </p>
          </motion.div>

          {/* ===== E-TICKET CARD ===== */}
          <TicketCard
            booking={booking}
            movie={movie}
            showtime={showtime}
            isPending={isPending}
            isCancelled={isCancelled}
            qrDataUrl={qrDataUrl}
            entryBookingCode={entryBookingCode}
            onCancel={handleCancelTicket}
            cancelling={cancelling}
          />

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2.5 mt-5 print:hidden">
            {booking.booking_status === "confirmed" && (
              <Button
                variant="outline"
                size="lg"
                onClick={async () => {
                  const ticketElement = document.getElementById("ticket-card");
                  if (!ticketElement) return;
                  try {
                    const htmlToImage = await import("html-to-image");
                    const { jsPDF } = await import("jspdf");
                    const imgData = await htmlToImage.toPng(ticketElement, {
                      quality: 1,
                      backgroundColor: "#ffffff",
                      pixelRatio: 2,
                    });
                    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
                    const pdfWidth = pdf.internal.pageSize.getWidth();
                    const imgProps = pdf.getImageProperties(imgData);
                    const margin = 20;
                    const printWidth = pdfWidth - margin * 2;
                    const printHeight = (imgProps.height * printWidth) / imgProps.width;
                    pdf.addImage(imgData, "PNG", margin, margin, printWidth, printHeight);
                    pdf.save(`HarshAMovie_Ticket_${entryBookingCode}.pdf`);
                  } catch {
                    toast.error("Could not generate PDF. Try taking a screenshot.");
                  }
                }}
                className="rounded-xl gap-2 bg-white border-[#E6E7EC] text-[#0E0E12] font-bold hover:bg-[#FAFAFB]"
              >
                <Download className="w-4 h-4" /> Save PDF
              </Button>
            )}

            <a
              href={BUSINESS.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="no-underline"
            >
              <Button
                variant="outline"
                size="lg"
                className="w-full rounded-xl gap-2 bg-white border-[#E6E7EC] text-[#0E0E12] font-bold hover:bg-[#FAFAFB]"
              >
                <Navigation className="w-4 h-4 text-[#D91E36]" /> Directions
              </Button>
            </a>

            <a
              href={`https://wa.me/${BUSINESS.whatsapp}?text=${encodeURIComponent(
                `Hi Harsh A Movie, I have a query regarding Booking ID: ${entryBookingCode}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="no-underline"
            >
              <Button
                variant="outline"
                size="lg"
                className="w-full rounded-xl gap-2 bg-white border-[#16A34A]/30 text-[#16A34A] font-bold hover:bg-[#F0FDF4]"
              >
                <MessageCircle className="w-4 h-4" /> WhatsApp
              </Button>
            </a>

            <Link href="/" className="no-underline">
              <Button
                variant="outline"
                size="lg"
                className="w-full rounded-xl gap-2 bg-white border-[#E6E7EC] text-[#4B4F5C] font-bold hover:text-[#0E0E12]"
              >
                <Home className="w-4 h-4" /> Home
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}

function TicketCard({
  booking,
  movie,
  showtime,
  isPending,
  isCancelled,
  qrDataUrl,
  entryBookingCode,
  onCancel,
  cancelling,
}: {
  booking: Booking;
  movie?: Movie;
  showtime?: Showtime;
  isPending: boolean;
  isCancelled: boolean;
  qrDataUrl: string;
  entryBookingCode: string;
  onCancel: () => void;
  cancelling: boolean;
}) {
  const countdown = useCountdown(showtime?.show_date, showtime?.show_time);
  const seats = [...((booking.selected_seats as string[]) || [])].sort();
  const seatCount = seats.length;
  const canCancel = booking.booking_status === "confirmed" && !countdown.expired && countdown.hoursTotal >= 4;

  return (
    <motion.div
      id="ticket-card"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-3xl overflow-hidden shadow-xl border border-[#E6E7EC] print:shadow-none print:break-inside-avoid"
    >
      {/* Header */}
      <div className="bg-[#0E0E12] px-5 py-4 flex items-center justify-between">
        <div>
          <p className="text-white font-black text-lg tracking-wider leading-none">
            HARSH A MOVIE
          </p>
          <p className="text-[#C89B3C] text-[10px] font-bold tracking-[0.2em] uppercase mt-1">
            Official E-Ticket • Karnal
          </p>
        </div>
        {isCancelled ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#EF4444] text-[#EF4444] text-[10px] font-extrabold">
            CANCELLED
          </span>
        ) : isPending ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#F59E0B] text-[#F59E0B] text-[10px] font-extrabold">
            PENDING
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#22C55E] text-[#22C55E] text-[10px] font-extrabold">
            <CheckCircle className="w-3 h-3" /> CONFIRMED
          </span>
        )}
      </div>

      {/* Movie Info */}
      <div className="p-5">
        <div className="flex gap-4">
          {movie?.poster_url && (
            <div className="w-[92px] h-[136px] rounded-2xl overflow-hidden shrink-0 shadow border border-[#E6E7EC] bg-[#F4F5F8]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={movie.poster_url}
                alt={movie.title}
                className="w-full h-full object-cover"
                crossOrigin="anonymous"
              />
            </div>
          )}

          <div className="flex-1 min-w-0 flex flex-col justify-center">
            <h2 className="font-black text-lg text-[#0E0E12] leading-snug mb-0.5">
              {movie?.title || "Movie"}
            </h2>
            <p className="text-xs text-[#717582] font-semibold mb-3">
              {movie?.language || "Hindi"}
              {movie?.rating ? ` • ${movie.rating}` : ""}
              {movie?.movie_format ? ` • ${movie.movie_format}` : ""}
            </p>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-center gap-2 text-[#0E0E12] font-bold">
                <Calendar className="w-3.5 h-3.5 text-[#D91E36] shrink-0" />
                <span>{showtime?.show_date ? formatDate(showtime.show_date) : "N/A"}</span>
              </div>
              <div className="flex items-center gap-2 text-[#0E0E12] font-extrabold">
                <Clock className="w-3.5 h-3.5 text-[#D91E36] shrink-0" />
                <span>{showtime?.show_time ? formatTime(showtime.show_time) : "N/A"}</span>
              </div>
              <div className="flex items-center gap-2 text-[#0E0E12] font-bold">
                <Monitor className="w-3.5 h-3.5 text-[#D91E36] shrink-0" />
                <span>{showtime?.screen_name || "Audi 1"}</span>
              </div>
              <div className="flex items-start gap-2 text-[#717582]">
                <MapPin className="w-3.5 h-3.5 text-[#D91E36] shrink-0 mt-0.5" />
                <span className="leading-tight">
                  {BUSINESS.streetAddress}, {BUSINESS.city}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Countdown */}
      {!isPending && !isCancelled && !countdown.expired && (
        <div className="mx-5 mb-4 px-4 py-2.5 rounded-2xl bg-[#F0FDF4] border border-[#16A34A]/20 flex items-center gap-3">
          <Timer className="w-5 h-5 text-[#16A34A] shrink-0" />
          <div>
            <p className="text-[10px] font-bold text-[#16A34A] uppercase tracking-wider">
              Show Starts In
            </p>
            <p className="text-base font-black text-[#0E0E12]">
              {String(countdown.h).padStart(2, "0")}h {String(countdown.m).padStart(2, "0")}m{" "}
              {String(countdown.s).padStart(2, "0")}s
            </p>
          </div>
        </div>
      )}

      {/* Tear Divider */}
      <div className="relative flex items-center my-1">
        <div className="absolute left-0 w-4 h-8 bg-[#F4F5F8] rounded-r-full print:bg-white" />
        <div className="w-full border-t-2 border-dashed border-[#E6E7EC]" />
        <div className="absolute right-0 w-4 h-8 bg-[#F4F5F8] rounded-l-full print:bg-white" />
      </div>

      {/* Real Scannable QR Code + Booking ID (PDF Page 30 Compliant) */}
      <div className="p-5 flex flex-col items-center text-center">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#717582] mb-2">
          Scan QR at Cinema Entrance
        </p>

        {qrDataUrl ? (
          <div className="p-2.5 rounded-2xl bg-white border-2 border-[#0E0E12]/10 shadow-sm mb-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`Booking QR Code ${entryBookingCode}`}
              className="w-40 h-40 object-contain"
            />
          </div>
        ) : (
          <div className="w-40 h-40 rounded-2xl bg-[#F4F5F8] animate-pulse mb-3" />
        )}

        <p className="text-[10px] font-bold uppercase tracking-wider text-[#717582]">
          {booking.impact_reference_id ? "Cinema Entry Booking ID" : "Booking ID"}
        </p>
        <p className="text-xl font-black font-mono text-[#D91E36] tracking-wider">
          {entryBookingCode}
        </p>
        {booking.impact_reference_id && booking.impact_reference_id !== booking.booking_id && (
          <p className="text-[11px] font-mono text-[#717582] mt-0.5">
            Order Ref: {booking.booking_id}
          </p>
        )}
      </div>

      {/* Seats & Total */}
      <div className="mx-5 mb-5 p-4 rounded-2xl bg-[#FAFAFB] border border-[#E6E7EC] space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#717582] flex items-center gap-1">
              <Ticket className="w-3 h-3 text-[#D91E36]" /> Seats ({seatCount})
            </p>
            <p className="text-base font-black text-[#0E0E12] mt-0.5 break-words">
              {seats.join(", ")}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#717582]">
              Amount Paid
            </p>
            <p className="text-lg font-black text-[#D91E36] mt-0.5">
              {formatCurrency(booking.final_amount)}
            </p>
          </div>
        </div>

        <div className="pt-2.5 border-t border-[#E6E7EC] flex items-center justify-between text-[11px] text-[#717582]">
          <span>{booking.customer_name}</span>
          <span>{booking.phone}</span>
        </div>
      </div>

      {/* Cancel Option (Only when >4 hrs before show) */}
      {canCancel && (
        <div className="px-5 pb-4 text-center print:hidden">
          <button
            type="button"
            onClick={onCancel}
            disabled={cancelling}
            className="text-xs font-bold text-[#717582] hover:text-[#EF4444] underline cursor-pointer bg-transparent border-0"
          >
            {cancelling ? "Cancelling ticket..." : "Cancel Ticket (Available >4 hrs before show)"}
          </button>
        </div>
      )}

      {/* Footer Info Strip */}
      <div className="bg-[#FAFAFB] border-t border-[#E6E7EC] px-4 py-3 grid grid-cols-3 gap-2 text-center">
        <div>
          <Ticket className="w-4 h-4 text-[#0E0E12] mx-auto mb-1" />
          <p className="text-[10px] font-extrabold text-[#0E0E12]">Direct QR Entry</p>
        </div>
        <div>
          <AlertTriangle className="w-4 h-4 text-[#D91E36] mx-auto mb-1" />
          <p className="text-[10px] font-extrabold text-[#0E0E12]">Valid for Show Only</p>
        </div>
        <div>
          <Clock className="w-4 h-4 text-[#C89B3C] mx-auto mb-1" />
          <p className="text-[10px] font-extrabold text-[#0E0E12]">Arrive 15m Early</p>
        </div>
      </div>
    </motion.div>
  );
}
