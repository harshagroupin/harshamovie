import { NextRequest, NextResponse } from "next/server";
import { getMovies } from "@/actions/movies";

export const revalidate = 60;

export async function GET(request: NextRequest) {
  try {
    const q = (request.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
    const movies = await getMovies();

    const matched = q
      ? movies.filter((m) => {
          return (
            m.title?.toLowerCase().includes(q) ||
            m.language?.toLowerCase().includes(q) ||
            m.starcast?.toLowerCase().includes(q) ||
            m.director?.toLowerCase().includes(q) ||
            m.genre?.some((g) => g.toLowerCase().includes(q))
          );
        })
      : movies.slice(0, 8);

    return NextResponse.json({
      movies: matched.slice(0, 10).map((m) => ({
        id: m.id,
        title: m.title,
        slug: m.slug,
        poster_url: m.poster_url,
        language: m.language,
        rating: m.rating,
        genre: m.genre,
        release_date: m.release_date,
        movie_format: m.movie_format,
      })),
    });
  } catch {
    return NextResponse.json({ movies: [] });
  }
}
