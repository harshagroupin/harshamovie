"use client";

import { useState, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Clock,
  Calendar,
  Play,
  Share2,
  MapPin,
  Volume2,
  Users,
  Clapperboard,
  ChevronRight,
  Star,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { PageTransition } from "@/components/shared/page-transition";
import { useBookingStore } from "@/hooks/use-booking-store";
import { formatDate, formatTime, formatCurrency } from "@/lib/utils";
import { APP_NAME, BUSINESS } from "@/lib/constants";
import { toast } from "sonner";
import type { Movie, Showtime } from "@/lib/types";

interface Props {
  movie: Movie;
  showtimes: Showtime[];
  faqData: { question: string; answer: string }[];
  minPrice: number;
}

export function MovieDetailContent({ movie, showtimes, faqData, minPrice }: Props) {
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [activeFaq, setActiveFaq] = useState<number | null>(null);
  const { setMovie, setShowtime } = useBookingStore();

  const dateGroups = useMemo(() => {
    return showtimes.reduce((acc, st) => {
      const date = st.show_date;
      if (!acc[date]) acc[date] = [];
      acc[date].push(st);
      return acc;
    }, {} as Record<string, Showtime[]>);
  }, [showtimes]);

  const dates = Object.keys(dateGroups).sort();
  const activeDate = selectedDate && dateGroups[selectedDate] ? selectedDate : dates[0] || null;

  const handleSelectShowtime = (st: Showtime) => {
    setMovie({ id: movie.id, title: movie.title, poster_url: movie.poster_url });
    setShowtime(st);
  };

  const getYouTubeId = (url: string) => {
    const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/))([^&\s?]+)/);
    return match?.[1];
  };

  const handleShare = async () => {
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: movie.title, url: shareUrl });
        return;
      } catch {
        // fallback
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Movie link copied!");
    } catch {
      // ignore
    }
  };

  const formatDayLabel = (dateStr: string) => {
    const todayStr = new Date().toISOString().split("T")[0];
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split("T")[0];
    if (dateStr === todayStr) return "Today";
    if (dateStr === tomorrowStr) return "Tomorrow";
    return new Date(dateStr + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short" });
  };

  return (
    <PageTransition>
      {/* ===== ORIGINAL DARK CINEMATIC HERO + MOBILE POSTER ===== */}
      <div className="relative w-full bg-[#1A1A1A]">
        <div className="absolute inset-0 z-0">
          <Image
            src={movie.banner_url || movie.poster_url || "/images/placeholder-banner.svg"}
            alt={`${movie.title} banner`}
            fill
            className="object-cover opacity-55"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0F19]/95 via-[#0B0F19]/80 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F19] via-transparent to-transparent" />
        </div>

        <div className="container-app relative z-10 py-8 md:py-14">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-white/55 mb-5">
            <Link href="/" className="hover:text-white no-underline text-white/55">Home</Link>
            <ChevronRight className="w-3 h-3" />
            <Link href="/movies" className="hover:text-white no-underline text-white/55">Movies</Link>
            <ChevronRight className="w-3 h-3" />
            <span className="text-white/90 truncate">{movie.title}</span>
          </nav>

          <div className="flex flex-row justify-between items-start md:items-center gap-4 sm:gap-8 md:gap-10">
            {/* Mobile Poster (left on mobile, hidden on desktop where it appears on right) */}
            <div
              className="md:hidden shrink-0 cursor-pointer"
              onClick={() => movie.trailer_url && setTrailerOpen(true)}
            >
              <div className="relative w-[108px] sm:w-[140px] aspect-[2/3] rounded-xl overflow-hidden shadow-xl border border-white/15">
                <Image
                  src={movie.poster_url || "/images/placeholder-poster.svg"}
                  alt={movie.title}
                  fill
                  className="object-cover"
                  priority
                  sizes="140px"
                />
                {movie.trailer_url && (
                  <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                    <div className="w-9 h-9 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center border border-white/30 text-white">
                      <Play className="w-4 h-4 ml-0.5 fill-white" />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0 max-w-2xl text-white">
              <motion.h1
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-2xl sm:text-4xl lg:text-[46px] font-bold mb-3 leading-tight tracking-tight"
              >
                {movie.title}
              </motion.h1>

              <div className="flex flex-wrap items-center gap-2 text-[13px] sm:text-[15px] text-white/90 mb-3 font-medium">
                <span>{movie.rating || "UA"}</span>
                <span className="text-white/40">|</span>
                <span>{movie.language || "Hindi"}</span>
                <span className="text-white/40">|</span>
                <span>
                  {movie.duration
                    ? `${Math.floor(movie.duration / 60)}h ${movie.duration % 60}m`
                    : "2h 15m"}
                </span>
                {movie.movie_format && (
                  <>
                    <span className="text-white/40">|</span>
                    <span>{movie.movie_format}</span>
                  </>
                )}
              </div>

              {movie.description && (
                <p className="hidden md:block text-white/80 text-[15px] leading-[1.6] mb-5 max-w-[540px]">
                  {movie.description}
                </p>
              )}

              {movie.genre?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {movie.genre.map((g) => (
                    <span
                      key={g}
                      className="px-3 py-1 rounded-full bg-white/10 text-white/90 text-[11px] sm:text-[12px] font-medium backdrop-blur-sm"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}

              <p className="text-white/70 text-[12px] sm:text-[13px] mb-5 font-medium">
                Released {formatDate(movie.release_date)}
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href="#showtimes"
                  className="bg-white text-[#131316] font-bold text-sm sm:text-[15px] px-6 sm:px-8 py-2.5 sm:py-3 rounded-xl hover:bg-gray-100 transition-colors no-underline inline-flex items-center gap-2"
                >
                  Book Tickets {showtimes.length > 0 ? `• From ${formatCurrency(minPrice)}` : ""}
                </a>

                <button
                  type="button"
                  onClick={handleShare}
                  className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center border border-white/15 cursor-pointer"
                  aria-label="Share movie"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Desktop Poster (Right — exact original placement) */}
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              className="hidden md:block shrink-0 z-20 cursor-pointer group"
              onClick={() => movie.trailer_url && setTrailerOpen(true)}
            >
              <div className="relative w-[220px] lg:w-[250px] aspect-[2/3] rounded-xl overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.5)] border border-white/10 bg-[#1A1A1A]">
                <Image
                  src={movie.poster_url || "/images/placeholder-poster.svg"}
                  alt={`${movie.title} poster`}
                  fill
                  className="object-cover group-hover:scale-105 transition-transform duration-500"
                  priority
                  sizes="250px"
                />
                {movie.trailer_url && (
                  <div className="absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                    <div className="w-12 h-12 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center border border-white/30 text-white shadow-lg">
                      <Play className="w-5 h-5 ml-1 fill-white" />
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>

          {movie.description && (
            <p className="md:hidden mt-4 pt-4 border-t border-white/10 text-white/80 text-[13px] leading-relaxed">
              {movie.description}
            </p>
          )}
        </div>
      </div>

      {/* ===== WHITE CONTENT AREA (SHOWTIMES AT TOP FOR FAST BOOKING) ===== */}
      <div className="bg-white pt-8 pb-20 w-full min-h-screen relative z-10">
        <div className="container-app space-y-12">
          {/* 1. Showtimes Section (Direct In-Site Booking!) */}
          <section id="showtimes" className="scroll-mt-24">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
              <div>
                <h2 className="text-xl md:text-2xl font-bold text-[#131316] flex items-center gap-2.5">
                  <Star className="w-5 h-5 text-[#0B70D5]" />
                  Select Showtime
                </h2>
                <p className="text-xs sm:text-sm text-[#8E8E93] mt-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#0B70D5]" />
                  {APP_NAME} • {BUSINESS.streetAddress}, {BUSINESS.city}
                </p>
              </div>
            </div>

            {dates.length === 0 ? (
              <div className="rounded-2xl p-10 text-center border border-[#E8E8EA] bg-[#F5F5F6]">
                <div className="w-14 h-14 rounded-full bg-[#E2F1FE] flex items-center justify-center mx-auto mb-3">
                  <Calendar className="w-6 h-6 text-[#0B70D5]" />
                </div>
                <p className="text-[#545459] text-sm sm:text-base font-medium">
                  No showtimes available for this movie right now.
                </p>
              </div>
            ) : (
              <>
                {/* Date Selector */}
                <div className="flex gap-2.5 mb-6 overflow-x-auto pb-2 scrollbar-hide">
                  {dates.map((date) => {
                    const d = new Date(date + "T00:00:00");
                    const isActive = date === activeDate;
                    return (
                      <button
                        key={date}
                        type="button"
                        onClick={() => setSelectedDate(date)}
                        className={`shrink-0 min-w-[72px] flex flex-col items-center px-4 py-2.5 rounded-xl border transition-all cursor-pointer ${
                          isActive
                            ? "bg-[#E2F1FE] border-[#0B70D5] text-[#0B70D5] shadow-xs"
                            : "bg-white border-[#E8E8EA] text-[#545459] hover:border-[#D0D0D4] hover:text-[#131316]"
                        }`}
                      >
                        <span className="text-[10px] uppercase tracking-wider font-semibold">
                          {formatDayLabel(date)}
                        </span>
                        <span className="text-lg font-bold mt-0.5">{d.getDate()}</span>
                        <span className="text-[10px]">
                          {d.toLocaleDateString("en-IN", { month: "short" })}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Time Slots — Direct In-Site Seat Selection! */}
                {activeDate && dateGroups[activeDate] && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                    {dateGroups[activeDate].map((st) => {
                      const bookedCount = (st.booked_seats as string[])?.length || 0;
                      const availableSeats = Math.max(0, st.total_seats - bookedCount);
                      const isFull = availableSeats <= 0;
                      const validPrices = [
                        st.price_premium,
                        st.price_gold,
                        st.price_recliner,
                        st.price,
                      ].filter((p) => p > 0);
                      const startPrice = validPrices.length > 0 ? Math.min(...validPrices) : 150;

                      return (
                        <Link
                          key={st.id}
                          href={isFull ? "#showtimes" : `/booking/seats?showtime=${st.id}`}
                          onClick={() => !isFull && handleSelectShowtime(st)}
                          className={`group relative rounded-xl p-3.5 border transition-all no-underline ${
                            isFull
                              ? "opacity-40 cursor-not-allowed border-[#E8E8EA] bg-[#F5F5F6]"
                              : "border-[#E8E8EA] bg-white hover:border-[#0B70D5] cursor-pointer hover:shadow-sm"
                          }`}
                        >
                          <div className="text-center">
                            <p className="font-bold text-base text-[#131316] group-hover:text-[#0B70D5] transition-colors">
                              {formatTime(st.show_time)}
                            </p>
                            <p className="text-xs text-[#8E8E93] mt-1 flex items-center justify-center gap-1">
                              <span>{st.screen_name}</span>
                              {st.impact_show_type && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#0B70D5]">
                                  • <Volume2 className="w-3 h-3" /> {st.impact_show_type}
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-[#0B70D5] mt-0.5 font-semibold">
                              From {formatCurrency(startPrice)}
                            </p>
                            <p
                              className={`text-[11px] mt-1.5 font-medium ${
                                isFull ? "text-[#FF3B30]" : "text-[#34C759]"
                              }`}
                            >
                              {isFull ? "Housefull" : `${availableSeats} seats left`}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>

          {/* 2. Cast & Crew */}
          {(movie.starcast || movie.director) && (
            <section className="pt-4 border-t border-[#E8E8EA]">
              <h3 className="text-[20px] font-bold text-[#131316] mb-4">Cast &amp; Crew</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {movie.starcast && (
                  <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E8E8EA]">
                    <p className="text-xs font-bold text-[#8E8E93] uppercase tracking-wider flex items-center gap-1.5 mb-2">
                      <Users className="w-3.5 h-3.5 text-[#0B70D5]" /> Cast
                    </p>
                    <p className="text-sm font-semibold text-[#131316]">{movie.starcast}</p>
                  </div>
                )}
                {movie.director && (
                  <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E8E8EA]">
                    <p className="text-xs font-bold text-[#8E8E93] uppercase tracking-wider flex items-center gap-1.5 mb-2">
                      <Clapperboard className="w-3.5 h-3.5 text-[#0B70D5]" /> Director
                    </p>
                    <p className="text-sm font-semibold text-[#131316]">{movie.director}</p>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 3. Trailers & Videos */}
          {movie.trailer_url && (
            <section className="pt-4 border-t border-[#E8E8EA]">
              <h3 className="text-[20px] font-bold text-[#131316] mb-5">Trailers &amp; Videos</h3>
              <div
                className="max-w-[340px] cursor-pointer group"
                onClick={() => setTrailerOpen(true)}
              >
                <div className="relative w-full aspect-[16/9] rounded-xl overflow-hidden mb-2.5 border border-[#E8E8EA]">
                  <Image
                    src={movie.banner_url || movie.poster_url || "/images/placeholder-banner.svg"}
                    alt={`${movie.title} trailer thumbnail`}
                    fill
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                    <div className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-md flex items-center justify-center text-white border border-white/25">
                      <Play className="w-5 h-5 ml-1 fill-white" />
                    </div>
                  </div>
                </div>
                <p className="text-[13px] text-[#545459] font-medium uppercase">
                  {movie.title} — Official Trailer
                </p>
              </div>
            </section>
          )}

          {/* 4. FAQs */}
          <section className="pt-4 border-t border-[#E8E8EA]">
            <h3 className="text-[20px] font-bold text-[#131316] mb-5">Frequently Asked Questions</h3>
            <div className="flex flex-col gap-3">
              {faqData.map((faq, idx) => {
                const isOpen = activeFaq === idx;
                return (
                  <div key={idx} className="border border-[#E8E8EA] rounded-xl overflow-hidden bg-[#FAFAFA]">
                    <button
                      type="button"
                      onClick={() => setActiveFaq(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between p-4 text-left font-bold text-[#131316] hover:bg-[#F5F5F6] transition-colors cursor-pointer border-0 bg-transparent text-sm"
                    >
                      <span>{faq.question}</span>
                      <span className="text-lg text-[#8E8E93] ml-2 shrink-0">{isOpen ? "−" : "+"}</span>
                    </button>
                    {isOpen && (
                      <div className="p-4 pt-3 border-t border-[#E8E8EA] text-[13.5px] text-[#545459] leading-relaxed bg-white">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Trailer Modal */}
      <Dialog open={trailerOpen} onOpenChange={setTrailerOpen}>
        <DialogContent className="max-w-3xl p-0 overflow-hidden bg-black border-[#2C2C30]">
          <DialogTitle className="sr-only">Trailer - {movie.title}</DialogTitle>
          <div className="aspect-video">
            {movie.trailer_url && getYouTubeId(movie.trailer_url) ? (
              <iframe
                src={`https://www.youtube.com/embed/${getYouTubeId(movie.trailer_url)}?autoplay=1`}
                className="w-full h-full"
                allowFullScreen
                allow="autoplay; encrypted-media"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-white/30">
                Trailer not available
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </PageTransition>
  );
}
