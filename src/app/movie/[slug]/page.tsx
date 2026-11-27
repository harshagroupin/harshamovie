import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getMovieBySlug, getMovies } from "@/actions/movies";
import { getShowtimesByMovie } from "@/actions/showtimes";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { MovieDetailContent } from "./movie-detail-content";
import { APP_NAME, APP_URL, BUSINESS } from "@/lib/constants";
import {
  generateMovieSchema,
  generateBreadcrumbSchema,
  generateFAQSchema,
  generateScreeningEventSchema,
} from "@/lib/schema";
import { formatDate } from "@/lib/utils";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  try {
    const movies = await getMovies();
    return movies.map((movie) => ({ slug: movie.slug }));
  } catch {
    return [];
  }
}

export const revalidate = 60;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const movie = await getMovieBySlug(slug);
  if (!movie) return { title: "Movie Not Found" };

  const showtimes = await getShowtimesByMovie(movie.id);
  const allPrices = showtimes
    .flatMap((s) => [s.price_premium, s.price_gold, s.price_recliner, s.price])
    .filter((p) => p > 0);
  const minPrice = allPrices.length > 0 ? Math.min(...allPrices) : 150;

  const movieUrl = `${APP_URL}/movie/${movie.slug}`;
  const durationText = movie.duration
    ? `${Math.floor(movie.duration / 60)}h ${movie.duration % 60}m`
    : "";
  const genreText = movie.genre?.join(", ") || "";
  const formatText = movie.movie_format || "2D";
  const castSnippet = movie.starcast ? ` Starring ${movie.starcast}.` : "";

  const description =
    `Book ${movie.title} (${movie.language || "Hindi"}, ${formatText}) movie tickets online at ${APP_NAME}, ${BUSINESS.city}. ` +
    `${genreText ? `${genreText}` : ""}${durationText ? ` • ${durationText}` : ""}.${castSnippet} ` +
    `Tickets from ₹${minPrice} with live seat selection, Dolby Atmos sound & instant QR entry.`;

  const castKeywords = movie.starcast
    ? movie.starcast.split(/[,|]/).map((s) => `${s.trim()} ${movie.title}`).filter(Boolean)
    : [];

  return {
    title: `${movie.title} (${movie.language || "Hindi"}) Tickets & Showtimes in ${BUSINESS.city}`,
    description,
    keywords: [
      movie.title,
      `${movie.title} tickets ${BUSINESS.city}`,
      `${movie.title} showtimes ${BUSINESS.city}`,
      `${movie.title} showtimes today`,
      `${movie.title} ${APP_NAME}`,
      `${movie.title} book online`,
      `${movie.title} ticket price ${BUSINESS.city}`,
      `${movie.title} ${movie.language || "Hindi"}`,
      ...(movie.genre || []),
      ...castKeywords,
      ...(movie.director ? [`${movie.director} movie`] : []),
      APP_NAME,
    ],
    alternates: {
      canonical: movieUrl,
    },
    openGraph: {
      title: `${movie.title} — Book Tickets & Showtimes | ${APP_NAME} ${BUSINESS.city}`,
      description,
      url: movieUrl,
      siteName: APP_NAME,
      locale: "en_IN",
      images: movie.banner_url || movie.poster_url
        ? [
            {
              url: movie.banner_url || movie.poster_url,
              width: 1200,
              height: 630,
              alt: `${movie.title} — Now Showing at ${APP_NAME} ${BUSINESS.city}`,
            },
          ]
        : [],
      type: "video.movie",
    },
    twitter: {
      card: "summary_large_image",
      title: `${movie.title} — Tickets & Showtimes at ${APP_NAME} ${BUSINESS.city}`,
      description,
      images: movie.banner_url || movie.poster_url ? [movie.banner_url || movie.poster_url] : [],
    },
  };
}

export default async function MovieDetailPage({ params }: Props) {
  const { slug } = await params;
  const movie = await getMovieBySlug(slug);
  if (!movie) notFound();

  const showtimes = await getShowtimesByMovie(movie.id);

  const allPrices = showtimes
    .flatMap((s) => [s.price_premium, s.price_gold, s.price_recliner, s.price])
    .filter((p) => p > 0);
  const minPrice = allPrices.length > 0 ? Math.min(...allPrices) : 150;
  const maxPrice = allPrices.length > 0 ? Math.max(...allPrices) : 450;

  const movieSchema = generateMovieSchema(movie, showtimes);

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", url: APP_URL },
    { name: "Movies", url: `${APP_URL}/movies` },
    { name: movie.title, url: `${APP_URL}/movie/${movie.slug}` },
  ]);

  const faqData = [
    {
      question: `How can I book ${movie.title} tickets online in ${BUSINESS.city}?`,
      answer: `You can book ${movie.title} tickets directly on harshamovies.com/movie/${movie.slug}. Pick your preferred date and showtime at ${APP_NAME} (${BUSINESS.streetAddress}, ${BUSINESS.city}), select your exact seats on the live seat map, pay securely via Paytm/UPI, and get an instant QR code E-Ticket.`,
    },
    {
      question: `What are the ticket prices for ${movie.title} at ${APP_NAME}?`,
      answer: `${movie.title} ticket prices at ${APP_NAME}, ${BUSINESS.city} start from ₹${minPrice} and go up to ₹${maxPrice} depending on seat class (Premium, Gold, or Luxury Recliner).`,
    },
    {
      question: `What is the release date, language, and duration of ${movie.title}?`,
      answer: `${movie.title} released on ${formatDate(movie.release_date)} in ${movie.language || "Hindi"} (${movie.movie_format || "2D"}). It is rated ${movie.rating || "UA"} with a runtime of ${movie.duration ? `${Math.floor(movie.duration / 60)}h ${movie.duration % 60}m` : "2h 15m"}.`,
    },
    ...(movie.starcast || movie.director
      ? [
          {
            question: `Who is in the cast and crew of ${movie.title}?`,
            answer: `${movie.starcast ? `${movie.title} stars ${movie.starcast}. ` : ""}${movie.director ? `It is directed by ${movie.director}.` : ""}`.trim(),
          },
        ]
      : []),
    {
      question: `Is instant QR entry available for ${movie.title} at ${APP_NAME}?`,
      answer: `Yes! Every ticket booked online at harshamovies.com includes a scannable QR code E-Ticket. Simply show your QR code at the theatre entrance — no printing needed.`,
    },
  ];

  const faqSchema = generateFAQSchema(faqData);

  const screeningSchemas = showtimes.slice(0, 12).map((st) =>
    generateScreeningEventSchema(movie, st)
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(movieSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      {screeningSchemas.map((schema, i) => (
        <script
          key={`screening-${i}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}

      <Navbar />
      <main className="min-h-screen bg-[#FAFAFB]">
        <MovieDetailContent
          movie={movie}
          showtimes={showtimes}
          faqData={faqData}
          minPrice={minPrice}
        />
      </main>
      <Footer />
    </>
  );
}
