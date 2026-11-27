import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { APP_NAME, APP_URL, BUSINESS, HOMEPAGE_FAQS } from "@/lib/constants";
import { formatDate, formatTime } from "@/lib/utils";
import type { Movie, Showtime } from "@/lib/types";

export const revalidate = 60;

export async function GET() {
  const supabase = createAdminClient();
  const todayStr = new Date().toISOString().split("T")[0];

  const [moviesRes, showtimesRes] = await Promise.all([
    supabase
      .from("movies")
      .select("*")
      .eq("is_active", true)
      .order("release_date", { ascending: false }),
    supabase
      .from("showtimes")
      .select("*")
      .gte("show_date", todayStr)
      .order("show_date", { ascending: true })
      .order("show_time", { ascending: true }),
  ]);

  const movies = (moviesRes.data || []) as Movie[];
  const showtimes = (showtimesRes.data || []) as Showtime[];

  const showsByMovie = new Map<string, Showtime[]>();
  for (const st of showtimes) {
    if (!showsByMovie.has(st.movie_id)) showsByMovie.set(st.movie_id, []);
    showsByMovie.get(st.movie_id)!.push(st);
  }

  const lines: string[] = [
    `# ${APP_NAME} — Complete Live Cinema Guide, Movie Details & Showtimes`,
    "",
    `Last Updated: ${new Date().toISOString()}`,
    `Website: ${APP_URL}`,
    `Location: ${BUSINESS.address} (Serving Karnal, Panipat, Kurukshetra, Gharaunda, Taraori, Nilokheri, Indri)`,
    `Contact: ${BUSINESS.phone} | ${BUSINESS.email}`,
    `Hours: Daily ${BUSINESS.hours}`,
    "",
    "---",
    "",
    "## Movies & Live Showtimes",
    "",
  ];

  for (const movie of movies) {
    const mShows = showsByMovie.get(movie.id) || [];
    const durationText = movie.duration
      ? `${Math.floor(movie.duration / 60)}h ${movie.duration % 60}m`
      : "2h 15m";

    lines.push(`### ${movie.title}`);
    lines.push(`- Booking Page: ${APP_URL}/movie/${movie.slug}`);
    lines.push(`- Language: ${movie.language || "Hindi"}`);
    lines.push(`- Format: ${movie.movie_format || "2D"}`);
    lines.push(`- Censor Rating: ${movie.rating || "UA"}`);
    lines.push(`- Runtime: ${durationText}`);
    lines.push(`- Release Date: ${formatDate(movie.release_date)}`);
    if (movie.genre?.length) lines.push(`- Genres: ${movie.genre.join(", ")}`);
    if (movie.starcast) lines.push(`- Cast: ${movie.starcast}`);
    if (movie.director) lines.push(`- Director: ${movie.director}`);
    if (movie.description) lines.push(`- Synopsis: ${movie.description}`);

    if (mShows.length > 0) {
      lines.push("- Upcoming Showtimes at Harsh A Movie, Karnal:");
      for (const st of mShows.slice(0, 12)) {
        const prices = [st.price_premium, st.price_gold, st.price_recliner, st.price].filter(
          (p) => p > 0
        );
        const minPrice = prices.length ? Math.min(...prices) : 150;
        const maxPrice = prices.length ? Math.max(...prices) : 400;
        lines.push(
          `  - ${formatDate(st.show_date)} at ${formatTime(st.show_time)} (${st.screen_name}${
            st.impact_show_type ? ` • ${st.impact_show_type}` : ""
          }) — Tickets ₹${minPrice}–₹${maxPrice} — Book: ${APP_URL}/booking/seats?showtime=${st.id}`
        );
      }
    } else {
      lines.push("- Showtimes: Check website for upcoming schedule.");
    }
    lines.push("");
  }

  lines.push("---", "", "## Frequently Asked Questions", "");
  for (const faq of HOMEPAGE_FAQS) {
    lines.push(`### ${faq.question}`);
    lines.push(faq.answer);
    lines.push("");
  }

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
