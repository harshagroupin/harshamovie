"use client";

import { useEffect, useState, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Monitor,
  Calendar,
  Clock,
  Film,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Volume2,
  Armchair,
  ShieldCheck,
  ChevronRight,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageTransition } from "@/components/shared/page-transition";
import { useBookingStore } from "@/hooks/use-booking-store";
import { formatCurrency, formatDate, formatTime } from "@/lib/utils";
import type { LiveSeatMapResponse, SeatCell, SeatSection } from "@/lib/impact/types";
import { toast } from "sonner";

export function SeatSelectionContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const showtimeId = searchParams.get("showtime");

  const {
    selectedSeats,
    selectedClassId,
    selectedClassName,
    toggleSeat,
    clearSeats,
    setMovie,
    setShowtime: setStoreShowtime,
    getSubtotal,
  } = useBookingStore();

  const [seatMap, setSeatMap] = useState<LiveSeatMapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 480) {
      setZoom(0.76);
    } else if (typeof window !== "undefined" && window.innerWidth < 768) {
      setZoom(0.9);
    }
  }, []);

  const fetchSeatMap = useCallback(
    async (isManualRefresh = false) => {
      if (!showtimeId) {
        setLoading(false);
        return;
      }

      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await fetch(
          `/api/impact/seats?showtimeId=${encodeURIComponent(showtimeId)}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load showtime seat map");

        const liveMap = data as LiveSeatMapResponse;
        setSeatMap(liveMap);

        if (liveMap.movie) {
          setMovie({
            id: liveMap.movie.id,
            title: liveMap.movie.title,
            poster_url: liveMap.movie.poster_url,
          });
        }

        const premSection = liveMap.sections.find((s) => s.tier === "premium");
        const goldSection = liveMap.sections.find((s) => s.tier === "gold");
        const recSection = liveMap.sections.find((s) => s.tier === "recliner");
        const minPrice =
          liveMap.sections.length > 0
            ? Math.min(...liveMap.sections.map((s) => s.price))
            : 150;

        setStoreShowtime({
          id: liveMap.showtimeId,
          movie_id: liveMap.movie?.id || "",
          screen_name: liveMap.screenName,
          show_date: liveMap.showDate,
          show_time: liveMap.showTime,
          price: minPrice,
          price_premium: premSection?.price || minPrice,
          price_gold: goldSection?.price || minPrice,
          price_recliner: recSection?.price || minPrice,
          total_seats: liveMap.sections.reduce((acc, s) => acc + s.totalSeats, 0),
          seats_premium: premSection?.totalSeats || 0,
          seats_gold: goldSection?.totalSeats || 0,
          seats_recliner: recSection?.totalSeats || 0,
          booked_seats: liveMap.bookedSeats,
          created_at: liveMap.lastSyncedAt,
        });

        if (isManualRefresh) toast.success("Seats refreshed");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load seats");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showtimeId, setMovie, setStoreShowtime]
  );

  useEffect(() => {
    fetchSeatMap(false);
  }, [fetchSeatMap]);

  const handleSeatClick = (section: SeatSection, cell: SeatCell) => {
    if (!cell.seatId || cell.isBlocked) return;
    const alreadySelected = selectedSeats.includes(cell.seatId);

    if (
      !alreadySelected &&
      seatMap?.singleClassBookingEnforced &&
      selectedClassId !== null &&
      selectedClassId !== section.classId &&
      selectedSeats.length > 0
    ) {
      clearSeats();
      toast.info(`Switched to ${section.className} class.`);
    }

    if (!alreadySelected && selectedSeats.length >= 10) {
      toast.error("Maximum 10 seats allowed per booking.");
      return;
    }

    toggleSeat(cell.seatId, {
      seatId: cell.seatId,
      classId: section.classId,
      className: section.className,
      rateId: section.rateId,
      price: section.price,
    });
  };

  if (loading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center bg-white gap-4 px-4">
        <div className="w-14 h-14 rounded-2xl bg-[#131316] flex items-center justify-center animate-pulse">
          <Film className="w-7 h-7 text-white" />
        </div>
        <p className="text-sm font-semibold text-[#545459]">Loading live seat map…</p>
      </div>
    );
  }

  if (!showtimeId || error || !seatMap) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center gap-4 bg-white px-4 text-center">
        <p className="text-[#545459] font-medium">{error || "No showtime selected."}</p>
        <Link href="/showtimes">
          <Button className="bg-[#131316] hover:bg-[#2C2C30] rounded-xl font-bold px-6">
            View Showtimes
          </Button>
        </Link>
      </div>
    );
  }

  const subtotalValue = getSubtotal();

  return (
    <PageTransition>
      <div className="min-h-screen bg-[#F8F9FA] pb-32">
        {/* Sticky Show Header */}
        <div className="bg-white border-b border-[#E8E8EA] sticky top-[60px] lg:top-[72px] z-30 shadow-xs">
          <div className="container-app py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() =>
                  seatMap.movie?.slug
                    ? router.push(`/movie/${seatMap.movie.slug}#showtimes`)
                    : router.back()
                }
                className="w-9 h-9 rounded-xl bg-[#F5F5F6] hover:bg-[#ECECEE] flex items-center justify-center text-[#131316] shrink-0 cursor-pointer border-0"
                aria-label="Back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              {seatMap.movie?.poster_url && (
                <div className="hidden sm:block relative w-9 h-12 rounded-lg overflow-hidden shrink-0 border border-[#E8E8EA]">
                  <Image
                    src={seatMap.movie.poster_url}
                    alt={seatMap.movie.title}
                    fill
                    className="object-cover"
                    sizes="36px"
                  />
                </div>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-sm sm:text-base font-bold text-[#131316] truncate">
                    {seatMap.movie?.title || "Select Your Seats"}
                  </h1>
                  {seatMap.source === "impact" && (
                    <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E2F1FE] text-[#0B70D5] text-[10px] font-bold">
                      LIVE SEATS
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] sm:text-xs text-[#545459] font-medium mt-0.5">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-[#0B70D5]" />
                    {formatDate(seatMap.showDate)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#131316] font-bold">
                    <Clock className="w-3 h-3 text-[#0B70D5]" />
                    {formatTime(seatMap.showTime)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Monitor className="w-3 h-3 text-[#8E8E93]" />
                    {seatMap.screenName}
                  </span>
                  {seatMap.showType && (
                    <span className="inline-flex items-center gap-0.5 text-[#0B70D5] font-bold">
                      <Volume2 className="w-3 h-3" /> {seatMap.showType}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => fetchSeatMap(true)}
              disabled={refreshing}
              className="h-9 px-3 rounded-xl border border-[#E8E8EA] bg-white hover:bg-[#F5F5F6] text-xs font-semibold text-[#545459] flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#0B70D5]" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {/* Legend & Zoom */}
        <div className="container-app pt-4 pb-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 sm:gap-5 text-[11px] sm:text-xs font-medium text-[#545459]">
            <span className="flex items-center gap-1.5">
              <span className="w-4 h-4 rounded seat-available inline-block" />
              Available
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-4 h-4 rounded seat-recliner inline-block" />
              Recliner
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-4 h-4 rounded bg-[#0B70D5] inline-block" />
              Selected
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-4 h-4 rounded seat-booked inline-block" />
              Booked
            </span>
          </div>

          <div className="flex items-center gap-1 bg-white border border-[#E8E8EA] rounded-xl p-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.12).toFixed(2)))}
              className="w-7 h-7 rounded-lg hover:bg-[#F5F5F6] flex items-center justify-center text-[#545459] border-0 bg-transparent cursor-pointer"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(typeof window !== "undefined" && window.innerWidth < 480 ? 0.76 : 1)}
              className="px-2 h-7 rounded-lg hover:bg-[#F5F5F6] text-[11px] font-bold text-[#131316] border-0 bg-transparent cursor-pointer flex items-center gap-1"
            >
              <Maximize2 className="w-3 h-3 text-[#8E8E93]" />
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.3, +(z + 0.12).toFixed(2)))}
              className="w-7 h-7 rounded-lg hover:bg-[#F5F5F6] flex items-center justify-center text-[#545459] border-0 bg-transparent cursor-pointer"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Auditorium Seat Map */}
        <div className="container-app pt-3">
          <div className="bg-white rounded-2xl border border-[#E8E8EA] shadow-xs py-6 sm:py-8 px-2 sm:px-6">
            <div className="text-center mb-7">
              <div className="screen-curve" />
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#8E8E93] uppercase tracking-wider font-semibold">
                <Monitor className="w-3.5 h-3.5" />
                <span>Screen This Way</span>
              </div>
            </div>

            <p className="sm:hidden text-center text-[11px] text-[#8E8E93] mb-4">
              Swipe left/right or use zoom buttons to select seats
            </p>

            <div className="w-full overflow-x-auto pb-4">
              <div
                className="min-w-max mx-auto flex flex-col items-center px-3 transition-transform duration-150"
                style={{ transform: `scale(${zoom})`, transformOrigin: "top center" }}
              >
                {seatMap.sections.map((section) => (
                  <div key={`${section.classId}-${section.className}`} className="mb-7 w-full flex flex-col items-center">
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#F8F9FA] border border-[#E8E8EA] mb-4">
                      {section.tier === "recliner" && (
                        <Armchair className="w-3.5 h-3.5 text-[#0B70D5]" />
                      )}
                      <span className="text-xs font-bold uppercase tracking-wider text-[#131316]">
                        {section.className}
                      </span>
                      <span className="text-[#D0D0D4]">•</span>
                      <span className="text-xs font-bold text-[#0B70D5]">
                        {formatCurrency(section.price)}
                      </span>
                      <span className="text-[11px] text-[#8E8E93]">
                        ({section.availableSeats} left)
                      </span>
                    </div>

                    {section.rows.map((row) => (
                      <div
                        key={`${section.classId}-${row.rowLabel}-${row.rowIndex}`}
                        className="flex items-center gap-1.5 sm:gap-2.5 mb-1.5 sm:mb-2"
                      >
                        <span className="w-5 text-[11px] font-mono font-bold text-[#131316] text-right shrink-0">
                          {row.rowLabel}
                        </span>

                        <div className="flex items-center gap-1 sm:gap-1.5">
                          {row.cells.map((cell, idx) => {
                            if (!cell.seatId) {
                              return (
                                <div
                                  key={`gap-${row.rowLabel}-${idx}`}
                                  className="w-5 h-5 sm:w-7 sm:h-7 shrink-0"
                                />
                              );
                            }

                            const isSelected = selectedSeats.includes(cell.seatId);
                            const isBooked = cell.isBlocked;
                            const isSD = cell.isSocialDistancing;

                            let seatClass = "seat ";
                            if (isSD) seatClass += "seat-social-distancing";
                            else if (isBooked) seatClass += "seat-booked";
                            else if (isSelected) seatClass += "seat-selected";
                            else if (section.tier === "recliner") seatClass += "seat-recliner";
                            else seatClass += "seat-available";

                            return (
                              <motion.button
                                key={cell.seatId}
                                type="button"
                                className={seatClass}
                                onClick={() => handleSeatClick(section, cell)}
                                whileTap={!isBooked ? { scale: 0.92 } : undefined}
                                disabled={isBooked}
                                title={
                                  isBooked
                                    ? "Already booked"
                                    : `${cell.seatId} - ${formatCurrency(section.price)}`
                                }
                              >
                                {isBooked ? "×" : cell.label}
                              </motion.button>
                            );
                          })}
                        </div>

                        <span className="w-5 text-[11px] font-mono font-bold text-[#131316] text-left shrink-0">
                          {row.rowLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-2xl bg-white border border-[#E8E8EA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs sm:text-[13px] text-[#545459]">
              <Info className="w-4 h-4 text-[#0B70D5] shrink-0 mt-0.5" />
              <p>
                Tap available seats to select (max 10). Seats are held for 10 minutes during checkout.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#34C759] shrink-0">
              <ShieldCheck className="w-4 h-4" /> Direct Cinema Booking
            </div>
          </div>
        </div>

        {/* Sticky Bottom Checkout Bar */}
        <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-lg border-t border-[#E8E8EA] shadow-[0_-6px_24px_rgba(0,0,0,0.08)] pb-safe">
          <div className="container-app py-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              {selectedSeats.length > 0 ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="text-lg sm:text-xl font-bold text-[#0B70D5] leading-none">
                      {formatCurrency(subtotalValue)}
                    </span>
                    <span className="text-xs font-semibold text-[#545459]">
                      • {selectedSeats.length} {selectedSeats.length === 1 ? "Seat" : "Seats"}
                      {selectedClassName ? ` (${selectedClassName})` : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 mt-1.5 overflow-x-auto scrollbar-hide">
                    {[...selectedSeats].sort().map((seat) => (
                      <span
                        key={seat}
                        className="px-2 py-0.5 rounded bg-[#E2F1FE] border border-[#0B70D5]/20 text-[11px] font-mono font-semibold text-[#0B70D5] shrink-0"
                      >
                        {seat}
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <div>
                  <p className="text-sm font-bold text-[#131316]">Select your seats</p>
                  <p className="text-xs text-[#8E8E93]">
                    {seatMap.screenName} • {formatTime(seatMap.showTime)}
                  </p>
                </div>
              )}
            </div>

            <Link
              href={selectedSeats.length > 0 ? "/booking/checkout" : "#"}
              onClick={(e) => {
                if (selectedSeats.length === 0) {
                  e.preventDefault();
                  toast.info("Please select at least one seat first.");
                }
              }}
              className="shrink-0 no-underline"
            >
              <button
                type="button"
                disabled={selectedSeats.length === 0}
                className={`inline-flex items-center gap-1.5 px-6 sm:px-8 py-3.5 rounded-xl font-bold text-sm transition-all border-0 cursor-pointer ${
                  selectedSeats.length > 0
                    ? "bg-[#131316] hover:bg-[#2C2C30] text-white active:scale-95"
                    : "bg-[#F0F0F2] text-[#8E8E93] cursor-not-allowed"
                }`}
              >
                <span>Checkout</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </Link>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
