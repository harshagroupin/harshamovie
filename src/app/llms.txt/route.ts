import { NextResponse } from "next/server";
import { getMovies } from "@/actions/movies";
import { APP_NAME, APP_URL, BUSINESS } from "@/lib/constants";
import { formatDate } from "@/lib/utils";

export const revalidate = 60;

export async function GET() {
  const movies = await getMovies();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const nowShowing = movies.filter((m) => new Date(m.release_date) <= today);
  const upcoming = movies.filter((m) => new Date(m.release_date) > today);

  const lines: string[] = [
    `# ${APP_NAME} — Karnal's Premier Multiplex Cinema`,
    "",
    `> Official movie ticket booking portal for ${APP_NAME}, located at ${BUSINESS.address}. Features ${BUSINESS.screens} luxury auditoriums with Dolby Atmos surround sound, 2D & 3D projection, plush recliner seating, and instant QR-code ticket entry.`,
    "",
    "## Cinema Information",
    `- Name: ${APP_NAME} (${BUSINESS.legalName})`,
    `- Address: ${BUSINESS.address}`,
    `- City & State: ${BUSINESS.city}, ${BUSINESS.state}, India`,
    `- Phone / Booking Support: ${BUSINESS.phone}`,
    `- Email: ${BUSINESS.email}`,
    `- Opening Hours: Daily ${BUSINESS.hours}`,
    `- Screens: ${BUSINESS.screens} Auditoriums (Audi 1, Audi 2, Audi 3)`,
    `- Facilities: Dolby Atmos Sound, Luxury Recliners, 3D Projection, Online Seat Selection, Instant QR Entry, Paytm Online Payments`,
    `- Ticket Price Range: ₹150 – ₹500`,
    "",
    "## Key Pages",
    `- [Home & Online Ticket Booking](${APP_URL}/): Browse all movies and book tickets directly`,
    `- [All Movies in Karnal](${APP_URL}/movies): Complete catalog of Now Showing and Upcoming releases`,
    `- [Today's Showtimes](${APP_URL}/showtimes): Live daily showtime schedule across Audi 1, Audi 2 & Audi 3`,
    `- [About Harsh A Movie Karnal](${APP_URL}/about): Directions, facilities, seating classes, and FAQs`,
    `- [Full Movie & Showtime Feed for AI](${APP_URL}/llms-full.txt): Detailed movie synopses, cast, director, and live showtimes`,
    "",
    `## Now Showing at ${APP_NAME} (${nowShowing.length} Movies)`,
    ...nowShowing.map(
      (m) =>
        `- [${m.title}](${APP_URL}/movie/${m.slug}): ${m.language || "Hindi"} • ${m.rating || "UA"} • ${m.movie_format || "2D"} • Released ${formatDate(m.release_date)}${
          m.genre?.length ? ` • ${m.genre.join(", ")}` : ""
        }`
    ),
    "",
  ];

  if (upcoming.length > 0) {
    lines.push(
      `## Coming Soon (${upcoming.length} Movies)`,
      ...upcoming.map(
        (m) =>
          `- [${m.title}](${APP_URL}/movie/${m.slug}): Releases ${formatDate(m.release_date)} • ${m.language || "Hindi"}${
            m.genre?.length ? ` • ${m.genre.join(", ")}` : ""
          }`
      ),
      ""
    );
  }

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
