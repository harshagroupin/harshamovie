"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { Film } from "lucide-react";
import type { Movie } from "@/lib/types";

interface Props {
  movies: Movie[];
  initialQuery?: string;
}

export function MoviesCategoryView({ movies, initialQuery = "" }: Props) {
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [activeLanguage, setActiveLanguage] = useState<string>("All");

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  // Collect all genres and languages available across movies
  const categories = useMemo(() => {
    const set = new Set<string>();
    movies.forEach((m) => (m.genre || []).forEach((g) => set.add(g)));
    return ["All", ...Array.from(set).sort()];
  }, [movies]);

  const languages = useMemo(() => {
    const set = new Set<string>();
    movies.forEach((m) => {
      if (m.language) set.add(m.language);
    });
    return ["All", ...Array.from(set).sort()];
  }, [movies]);

  const filteredMovies = useMemo(() => {
    return movies.filter((m) => {
      if (activeCategory !== "All" && !(m.genre || []).includes(activeCategory)) {
        return false;
      }
      if (activeLanguage !== "All" && m.language !== activeLanguage) {
        return false;
      }
      return true;
    });
  }, [movies, activeCategory, activeLanguage]);

  const nowShowing = useMemo(
    () => filteredMovies.filter((m) => new Date(m.release_date) <= today),
    [filteredMovies, today]
  );

  const upcoming = useMemo(
    () => filteredMovies.filter((m) => new Date(m.release_date) > today),
    [filteredMovies, today]
  );

  // Category-wise sections when viewing "All" categories
  const genreSections = useMemo(() => {
    if (activeCategory !== "All") return [];
    const map = new Map<string, Movie[]>();
    for (const movie of filteredMovies) {
      const genres = movie.genre?.length ? movie.genre : ["Other"];
      for (const g of genres) {
        if (!map.has(g)) map.set(g, []);
        map.get(g)!.push(movie);
      }
    }
    return Array.from(map.entries())
      .map(([genre, list]) => ({ genre, list }))
      .sort((a, b) => b.list.length - a.list.length);
  }, [filteredMovies, activeCategory]);

  return (
    <div className="container-app pt-6 md:pt-8 space-y-8">
      {/* Top Category & Language Filter Pills */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl md:text-2xl font-semibold text-[#131316]">
            {initialQuery ? `Search: "${initialQuery}"` : "Movies"}
          </h1>
          {(initialQuery || activeCategory !== "All" || activeLanguage !== "All") && (
            <button
              type="button"
              onClick={() => {
                setActiveCategory("All");
                setActiveLanguage("All");
              }}
              className="text-xs font-bold text-[#0B70D5] hover:underline bg-transparent border-0 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`filter-pill ${activeCategory === cat ? "active" : ""}`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Language Pills */}
        {languages.length > 2 && (
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-1">
            {languages.map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setActiveLanguage(lang)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer shrink-0 ${
                  activeLanguage === lang
                    ? "bg-[#131316] text-white border-[#131316]"
                    : "bg-[#F5F5F6] text-[#545459] border-transparent hover:bg-[#ECECEE]"
                }`}
              >
                {lang === "All" ? "All Languages" : lang}
              </button>
            ))}
          </div>
        )}
      </div>

      {filteredMovies.length === 0 ? (
        <div className="bg-[#F5F5F6] rounded-2xl border border-[#E8E8EA] p-12 text-center">
          <Film className="w-8 h-8 text-[#8E8E93] mx-auto mb-2" />
          <p className="text-sm font-medium text-[#545459]">No movies found in this category.</p>
        </div>
      ) : activeCategory !== "All" ? (
        /* Filtered Single Category Grid */
        <section>
          <h2 className="text-lg md:text-xl font-semibold text-[#131316] mb-4">
            {activeCategory} Movies ({filteredMovies.length})
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 md:gap-4">
            {filteredMovies.map((movie, idx) => (
              <MoviePosterCard key={movie.id} movie={movie} eager={idx < 6} />
            ))}
          </div>
        </section>
      ) : (
        /* Category-Wise Sections View */
        <div className="space-y-10">
          {nowShowing.length > 0 && (
            <section>
              <h2 className="text-lg md:text-xl font-semibold text-[#131316] mb-4">
                Now Showing
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 md:gap-4">
                {nowShowing.map((movie, idx) => (
                  <MoviePosterCard key={movie.id} movie={movie} eager={idx < 6} />
                ))}
              </div>
            </section>
          )}

          {genreSections.map(({ genre, list }) => (
            <section key={genre}>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg md:text-xl font-semibold text-[#131316]">
                  {genre}
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveCategory(genre)}
                  className="text-xs font-semibold text-[#0B70D5] hover:underline bg-transparent border-0 cursor-pointer"
                >
                  See all ({list.length})
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 md:gap-4">
                {list.slice(0, 6).map((movie) => (
                  <MoviePosterCard key={`${genre}-${movie.id}`} movie={movie} />
                ))}
              </div>
            </section>
          ))}

          {upcoming.length > 0 && (
            <section>
              <h2 className="text-lg md:text-xl font-semibold text-[#131316] mb-4">
                Coming Soon
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 md:gap-4">
                {upcoming.map((movie) => (
                  <MoviePosterCard key={`up-${movie.id}`} movie={movie} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function MoviePosterCard({ movie, eager = false }: { movie: Movie; eager?: boolean }) {
  return (
    <Link href={`/movie/${movie.slug}`} className="no-underline block">
      <div className="movie-card h-full">
        <div className="poster-wrap">
          <Image
            src={movie.poster_url || "/images/placeholder-poster.svg"}
            alt={`${movie.title} poster`}
            fill
            loading={eager ? "eager" : "lazy"}
            className="object-cover"
            sizes="(max-width: 640px) 46vw, (max-width: 1024px) 25vw, 18vw"
          />
        </div>
        <div className="card-info">
          <h3 className="card-title title-case">{movie.title}</h3>
          <span className="card-meta">
            {movie.rating || "UA"} | {movie.language || "Hindi"}
          </span>
        </div>
      </div>
    </Link>
  );
}
