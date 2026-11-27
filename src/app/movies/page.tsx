import type { Metadata } from "next";
import { getMovies } from "@/actions/movies";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { MoviesCategoryView } from "./movies-category-view";
import { APP_NAME, APP_URL, BUSINESS } from "@/lib/constants";
import { generateBreadcrumbSchema, generateMovieItemListSchema } from "@/lib/schema";

export const revalidate = 60;

export const metadata: Metadata = {
  title: `Movies Now Showing & Coming Soon in ${BUSINESS.city}`,
  description: `Explore all Bollywood, Hollywood, Punjabi & Haryanvi movies category-wise at ${APP_NAME}, ${BUSINESS.streetAddress}, ${BUSINESS.city}. Check showtimes and book tickets online.`,
  keywords: [
    `movies in ${BUSINESS.city}`,
    `now showing movies ${BUSINESS.city}`,
    `${APP_NAME} movies`,
    `upcoming movies ${BUSINESS.city}`,
    `book movie tickets ${BUSINESS.city}`,
  ],
  alternates: { canonical: `${APP_URL}/movies` },
};

export default async function MoviesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; language?: string }>;
}) {
  const { q = "", language = "" } = await searchParams;
  const allMovies = await getMovies();

  const query = q.trim().toLowerCase();
  const langFilter = language.trim().toLowerCase();

  const filtered = allMovies.filter((m) => {
    if (query) {
      const hit =
        m.title?.toLowerCase().includes(query) ||
        m.language?.toLowerCase().includes(query) ||
        m.starcast?.toLowerCase().includes(query) ||
        m.director?.toLowerCase().includes(query) ||
        m.genre?.some((g) => g.toLowerCase().includes(query));
      if (!hit) return false;
    }
    if (langFilter && m.language?.toLowerCase() !== langFilter) {
      return false;
    }
    return true;
  });

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", url: APP_URL },
    { name: "Movies", url: `${APP_URL}/movies` },
  ]);
  const itemListSchema = generateMovieItemListSchema(filtered, `Movies at ${APP_NAME} ${BUSINESS.city}`);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />

      <Navbar />
      <main className="min-h-screen bg-white pb-20 lg:pb-16">
        <MoviesCategoryView movies={filtered} initialQuery={q} />
      </main>
      <Footer />
    </>
  );
}
