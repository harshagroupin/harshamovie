"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { Calendar, Clock, Volume2, Film } from "lucide-react";
import { formatTime, formatCurrency } from "@/lib/utils";
import type { Showtime } from "@/lib/types";

type ShowtimeWithMovie = Showtime & {
  movie: {
    id: string;
    title: string;
    slug: string;
    poster_url: string;
    language: string;
    rating: string;
    duration: number;
    genre: string[];
    movie_format?: string | null;
  };
};

export function ShowtimesSchedule({ showtimes }: { showtimes: ShowtimeWithMovie[] }) {
  const dates = useMemo(() => {
    const set = new Set<string>();
    showtimes.forEach((s) => set.add(s.show_date));
    return Array.from(set).sort();
  }, [showtimes]);

  const [selectedDate, setSelectedDate] = useState<string>(dates[0] || "");
  const activeDate = selectedDate && dates.includes(selectedDate) ? selectedDate : dates[0] || "";

  const groupedByMovie = useMemo(() => {
    const map = new Map<
      string,
      { movie: ShowtimeWithMovie["movie"]; slots: ShowtimeWithMovie[] }
    >();

    for (const st of showtimes) {
      if (activeDate && st.show_date !== activeDate) continue;
      if (!st.movie) continue;
      if (!map.has(st.movie.id)) {
        map.set(st.movie.id, { movie: st.movie, slots: [] });
      }
      map.get(st.movie.id)!.slots.push(st);
    }

    return Array.from(map.values());
  }, [showtimes, activeDate]);

  const formatDayLabel = (dateStr: string) => {
    const todayStr = new Date().toISOString().split("T")[0];
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split("T")[0];
    if (dateStr === todayStr) return "Today";
    if (dateStr === tomorrowStr) return "Tomorrow";
    return new Date(dateStr + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short" });
  };

  if (dates.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-[#E6E7EC] p-12 text-center">
        <div className="w-14 h-14 rounded-2xl bg-[#FEF1F3] flex items-center justify-center mx-auto mb-3">
          <Calendar className="w-7 h-7 text-[#D91E36]" />
        </div>
        <h2 className="text-lg font-extrabold text-[#0E0E12] mb-1">No Upcoming Showtimes Yet</h2>
        <p className="text-sm text-[#717582]">
          New shows are updated daily. Check back shortly or browse our movie catalog.
        </p>
        <Link
          href="/movies"
          className="inline-flex items-center gap-1.5 mt-4 px-5 py-2.5 rounded-xl bg-[#D91E36] text-white text-xs font-bold no-underline"
        >
          Browse Movies
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Date Strip */}
      <div className="flex gap-2.5 overflow-x-auto pb-2 scrollbar-hide">
        {dates.map((date) => {
          const d = new Date(date + "T00:00:00");
          const isActive = date === activeDate;
          return (
            <button
              key={date}
              type="button"
              onClick={() => setSelectedDate(date)}
              className={`shrink-0 min-w-[78px] flex flex-col items-center px-4 py-2.5 rounded-xl border transition-all cursor-pointer ${
                isActive
                  ? "bg-[#E2F1FE] border-[#0B70D5] text-[#0B70D5] shadow-xs"
                  : "bg-white border-[#E8E8EA] text-[#545459] hover:border-[#D0D0D4]"
              }`}
            >
              <span className="text-[10px] font-bold uppercase">
                {formatDayLabel(date)}
              </span>
              <span className="text-lg font-bold mt-0.5 leading-tight">{d.getDate()}</span>
              <span className="text-[10px] font-semibold">
                {d.toLocaleDateString("en-IN", { month: "short" })}
              </span>
            </button>
          );
        })}
      </div>

      {/* Movie Showtime Cards */}
      {groupedByMovie.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E6E7EC] p-10 text-center">
          <Film className="w-7 h-7 text-[#CFD2DC] mx-auto mb-2" />
          <p className="text-sm text-[#717582]">No showtimes scheduled for this date.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByMovie.map(({ movie, slots }) => (
            <div
              key={movie.id}
              className="bg-white rounded-3xl border border-[#E6E7EC] p-4 sm:p-6 shadow-xs"
            >
              <div className="flex items-start gap-4 mb-5">
                <Link href={`/movie/${movie.slug}`} className="shrink-0">
                  <div className="relative w-14 h-20 sm:w-16 sm:h-24 rounded-xl overflow-hidden border border-[#E6E7EC] bg-[#F4F5F8]">
                    <Image
                      src={movie.poster_url || "/images/placeholder-poster.svg"}
                      alt={movie.title}
                      fill
                      className="object-cover"
                      sizes="64px"
                    />
                  </div>
                </Link>
                <div className="min-w-0 flex-1">
                  <Link href={`/movie/${movie.slug}`} className="no-underline group">
                    <h2 className="text-base sm:text-xl font-black text-[#0E0E12] group-hover:text-[#D91E36] transition-colors truncate">
                      {movie.title}
                    </h2>
                  </Link>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    <span className="px-2 py-0.5 rounded bg-[#0E0E12] text-white text-[10px] font-bold">
                      {movie.rating || "UA"}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F4F5F8] text-[#4B4F5C] text-[11px] font-semibold">
                      {movie.language || "Hindi"}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#FDF8EC] text-[#9A721C] text-[11px] font-bold">
                      {movie.movie_format || "2D"}
                    </span>
                    {movie.duration > 0 && (
                      <span className="text-xs text-[#717582] font-medium flex items-center gap-1 ml-1">
                        <Clock className="w-3 h-3" />
                        {Math.floor(movie.duration / 60)}h {movie.duration % 60}m
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
                {slots.map((st) => {
                  const booked = (st.booked_seats as string[])?.length || 0;
                  const avail = Math.max(0, st.total_seats - booked);
                  const isFull = avail <= 0;
                  const prices = [st.price_premium, st.price_gold, st.price_recliner, st.price].filter(
                    (p) => p > 0
                  );
                  const minPrice = prices.length ? Math.min(...prices) : 150;

                  return (
                    <Link
                      key={st.id}
                      href={isFull ? "#" : `/booking/seats?showtime=${st.id}`}
                      className={`rounded-2xl p-3 border-2 transition-all no-underline flex flex-col justify-between ${
                        isFull
                          ? "opacity-45 cursor-not-allowed border-[#ECEEF2] bg-[#F4F5F8]"
                          : "border-[#16A34A]/35 bg-white hover:border-[#D91E36] hover:shadow-sm active:scale-95"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-black text-sm sm:text-base text-[#0E0E12]">
                          {formatTime(st.show_time)}
                        </span>
                        {st.impact_show_type && (
                          <Volume2 className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                        )}
                      </div>
                      <div className="flex items-center justify-between mt-2 text-[11px]">
                        <span className="text-[#717582] font-semibold">{st.screen_name}</span>
                        <span className="font-extrabold text-[#D91E36]">{formatCurrency(minPrice)}+</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
