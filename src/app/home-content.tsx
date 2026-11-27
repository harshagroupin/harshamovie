"use client";

import { useMemo, useState, useRef, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Film,
  SlidersHorizontal,
  ChevronDown,
  X,
  Check,
  Tag,
  UtensilsCrossed,
} from "lucide-react";
import type { Movie, PromoCode, Voucher } from "@/lib/types";
import { GENRES, FORMATS } from "@/lib/constants";
import { formatCurrency } from "@/lib/utils";

const ALL_LANGUAGES = [
  "Hindi",
  "English",
  "Punjabi",
  "Haryanvi",
  "Tamil",
  "Telugu",
  "Malayalam",
  "Bengali",
  "Marathi",
  "Gujarati",
];

interface HomeContentProps {
  movies: Movie[];
  featuredMovies: Movie[];
  promoCodes?: PromoCode[];
  vouchers?: Voucher[];
}

export function HomeContent(props: HomeContentProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-t-2 border-[#131316] animate-spin" />
        </div>
      }
    >
      <HomeContentInner {...props} />
    </Suspense>
  );
}

function HomeContentInner({
  movies,
  featuredMovies,
  vouchers = [],
}: HomeContentProps) {
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const searchParams = useSearchParams();
  const router = useRouter();

  const urlSearch = searchParams.get("search") || "";
  const urlLanguage = searchParams.get("language") || "";
  const urlTab = searchParams.get("tab") || "";

  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>([]);
  const [selectedFormats, setSelectedFormats] = useState<string[]>([]);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [tempGenres, setTempGenres] = useState<string[]>([]);
  const [tempLanguages, setTempLanguages] = useState<string[]>([]);
  const [tempFormats, setTempFormats] = useState<string[]>([]);
  const [activeFilterTab, setActiveFilterTab] = useState<"genre" | "language" | "format">("genre");

  useEffect(() => {
    if (isFilterModalOpen) {
      setTempGenres(selectedGenres);
      setTempLanguages(selectedLanguages);
      setTempFormats(selectedFormats);
    }
  }, [isFilterModalOpen, selectedGenres, selectedLanguages, selectedFormats]);

  const filterMovie = useCallback(
    (movie: Movie) => {
      if (urlSearch.trim()) {
        const q = urlSearch.toLowerCase();
        const match =
          movie.title?.toLowerCase().includes(q) ||
          movie.description?.toLowerCase().includes(q) ||
          movie.starcast?.toLowerCase().includes(q) ||
          movie.director?.toLowerCase().includes(q) ||
          movie.genre?.some((g) => g.toLowerCase().includes(q));
        if (!match) return false;
      }

      if (urlLanguage && movie.language?.toLowerCase() !== urlLanguage.toLowerCase()) {
        return false;
      }

      if (selectedGenres.length > 0) {
        if (!movie.genre || !movie.genre.some((g) => selectedGenres.includes(g))) {
          return false;
        }
      }

      if (selectedLanguages.length > 0) {
        if (!selectedLanguages.includes(movie.language)) {
          return false;
        }
      }

      if (selectedFormats.length > 0) {
        const hasMatch = selectedFormats.some((f) => {
          const lf = f.toLowerCase();
          if (lf === "2d") return true;
          return (
            movie.movie_format?.toLowerCase().includes(lf) ||
            movie.title?.toLowerCase().includes(lf) ||
            movie.description?.toLowerCase().includes(lf)
          );
        });
        if (!hasMatch) return false;
      }

      return true;
    },
    [selectedGenres, selectedLanguages, selectedFormats, urlSearch, urlLanguage]
  );

  const nowShowing = useMemo(
    () =>
      movies.filter((m) => {
        const rel = new Date(m.release_date);
        rel.setHours(0, 0, 0, 0);
        return rel <= today;
      }),
    [movies, today]
  );

  const upcoming = useMemo(
    () =>
      movies.filter((m) => {
        const rel = new Date(m.release_date);
        rel.setHours(0, 0, 0, 0);
        return rel > today;
      }),
    [movies, today]
  );

  const thisWeekReleases = useMemo(() => {
    const oneWeekAgo = new Date(today);
    oneWeekAgo.setDate(today.getDate() - 7);
    return movies.filter((m) => {
      const rel = new Date(m.release_date);
      rel.setHours(0, 0, 0, 0);
      return rel >= oneWeekAgo && rel <= today;
    });
  }, [movies, today]);

  const filteredNowShowing = useMemo(() => nowShowing.filter(filterMovie), [nowShowing, filterMovie]);
  const filteredThisWeekReleases = useMemo(
    () => thisWeekReleases.filter(filterMovie),
    [thisWeekReleases, filterMovie]
  );
  const filteredUpcoming = useMemo(() => upcoming.filter(filterMovie), [upcoming, filterMovie]);
  const carouselMovies = useMemo(() => featuredMovies.filter(filterMovie), [featuredMovies, filterMovie]);

  const activeFiltersCount =
    selectedGenres.length + selectedLanguages.length + selectedFormats.length;
  const hasActiveFilters = Boolean(
    activeFiltersCount > 0 || urlSearch || urlLanguage || (urlTab && urlTab !== "offers")
  );

  const clearAllFilters = () => {
    setSelectedGenres([]);
    setSelectedLanguages([]);
    setSelectedFormats([]);
    router.push("/");
  };

  const handleToggleLanguage = (lang: string) => {
    setSelectedLanguages((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
    );
  };

  return (
    <div className="min-h-screen bg-white">
      {/* ===== ORIGINAL LIGHT BLURRED HERO CAROUSEL ===== */}
      {urlTab !== "offers" && carouselMovies.length > 0 && (
        <HeroCarousel movies={carouselMovies} />
      )}

      {/* ===== CONTENT ===== */}
      <div className="container-app flex flex-col gap-10 md:gap-14 pt-6 md:pt-10 pb-14 md:pb-20">
        {urlTab === "offers" ? (
          <VoucherOffersDashboard vouchers={vouchers} />
        ) : (
          <>
            {/* ===== NEW RELEASES ===== */}
            {filteredThisWeekReleases.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-5 md:mb-6">
                  <h2 className="text-xl md:text-2xl font-semibold text-[#131316]">
                    New Releases
                  </h2>
                  <Link
                    href="/showtimes"
                    className="text-xs sm:text-sm font-semibold text-[#0B70D5] hover:underline no-underline"
                  >
                    Today&apos;s Showtimes →
                  </Link>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 md:gap-4">
                  {filteredThisWeekReleases.map((movie, i) => (
                    <MovieCard key={movie.id} movie={movie} index={i} />
                  ))}
                </div>
              </section>
            )}

            {/* ===== ONLY IN THEATRES (NOW SHOWING) ===== */}
            <section id="now-showing" className="scroll-mt-24">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xl md:text-2xl font-semibold text-[#131316]">
                  Only in Theatres
                </h2>
                <Link
                  href="/movies"
                  className="text-xs sm:text-sm font-semibold text-[#0B70D5] hover:underline no-underline"
                >
                  View All →
                </Link>
              </div>

              {/* Filter bar */}
              <FilterBar
                selectedLanguages={selectedLanguages}
                selectedFormats={selectedFormats}
                activeFiltersCount={activeFiltersCount}
                onToggleLanguage={handleToggleLanguage}
                onToggleFormat={(fmt) =>
                  setSelectedFormats((prev) =>
                    prev.includes(fmt) ? prev.filter((x) => x !== fmt) : [...prev, fmt]
                  )
                }
                onOpenModal={() => setIsFilterModalOpen(true)}
              />

              {/* Active Filter Badges */}
              {hasActiveFilters && (
                <div className="flex flex-wrap items-center gap-2 mb-5">
                  {urlSearch && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E2F1FE] text-[13px] font-bold text-[#0B70D5]">
                      <span>Search: &ldquo;{urlSearch}&rdquo;</span>
                      <button
                        onClick={clearAllFilters}
                        className="p-0.5 rounded-full cursor-pointer border-0 bg-transparent text-[#0B70D5]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {urlLanguage && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E2F1FE] text-[13px] font-bold text-[#0B70D5]">
                      <span>Language: {urlLanguage}</span>
                      <button
                        onClick={clearAllFilters}
                        className="p-0.5 rounded-full cursor-pointer border-0 bg-transparent text-[#0B70D5]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {[...selectedGenres, ...selectedLanguages, ...selectedFormats].map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5F5F6] border border-[#E8E8EA] text-[13px] font-medium text-[#131316]"
                    >
                      {tag}
                    </span>
                  ))}
                  <button
                    onClick={clearAllFilters}
                    className="text-[13px] font-bold text-[#0B70D5] hover:underline ml-1 cursor-pointer border-0 bg-transparent"
                  >
                    Clear All
                  </button>
                </div>
              )}

              {filteredNowShowing.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 md:gap-4">
                  {filteredNowShowing.map((movie, i) => (
                    <MovieCard key={movie.id} movie={movie} index={i} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<Film className="w-8 h-8 text-[#0B70D5]" />}
                  title="No Movies Found"
                  description="No movies match the selected filters. Try broadening your criteria."
                />
              )}
            </section>

            {/* ===== COMING SOON ===== */}
            {filteredUpcoming.length > 0 && (
              <section id="upcoming" className="scroll-mt-24">
                <div className="mb-5 md:mb-6">
                  <h2 className="text-xl md:text-2xl font-semibold text-[#131316]">
                    Coming Soon
                  </h2>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 md:gap-4">
                  {filteredUpcoming.map((movie, i) => (
                    <MovieCard key={movie.id} movie={movie} index={i} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* ===== MOBILE BOTTOM SHEET / DESKTOP MODAL FILTER ===== */}
      <AnimatePresence>
        {isFilterModalOpen && (
          <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsFilterModalOpen(false)}
              className="absolute inset-0 bg-black/55 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, y: 36 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 36 }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              className="relative w-full sm:max-w-[600px] max-h-[82dvh] sm:h-[500px] bg-white rounded-t-3xl sm:rounded-[24px] shadow-2xl flex flex-col overflow-hidden z-10"
            >
              <div className="sm:hidden flex justify-center pt-2.5 pb-1">
                <div className="w-10 h-1 rounded-full bg-[#D0D0D4]" />
              </div>

              <div className="px-6 py-4 border-b border-[#ECECEE] flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#131316]">Filter by</h3>
                <button
                  onClick={() => setIsFilterModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-[#F5F5F6] flex items-center justify-center text-[#545459] hover:bg-[#E8E8EA] cursor-pointer border-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-1 min-h-0 overflow-hidden">
                <div className="w-[120px] sm:w-[156px] border-r border-[#ECECEE] bg-[#FAFAFA] flex flex-col py-2 shrink-0">
                  {(["genre", "language", "format"] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveFilterTab(tab)}
                      className={`px-5 py-3.5 text-left text-[14px] font-semibold capitalize transition-all border-0 cursor-pointer ${
                        activeFilterTab === tab
                          ? "text-[#0B70D5] bg-white border-l-[3px] border-l-[#0B70D5]"
                          : "text-[#636366] bg-transparent hover:bg-[#F0F0F2]"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <div className="flex-1 p-5 overflow-y-auto bg-white">
                  {activeFilterTab === "genre" && (
                    <div className="flex flex-wrap gap-2">
                      {GENRES.map((genre) => {
                        const checked = tempGenres.includes(genre);
                        return (
                          <button
                            key={genre}
                            type="button"
                            onClick={() =>
                              setTempGenres((prev) =>
                                prev.includes(genre)
                                  ? prev.filter((g) => g !== genre)
                                  : [...prev, genre]
                              )
                            }
                            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer flex items-center gap-1.5 ${
                              checked
                                ? "bg-[#0B70D5] border-[#0B70D5] text-white"
                                : "bg-white border-[#E8E8EA] text-[#131316] hover:bg-[#FAFAFA]"
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                            {genre}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {activeFilterTab === "language" && (
                    <div className="flex flex-wrap gap-2">
                      {ALL_LANGUAGES.map((lang) => {
                        const checked = tempLanguages.includes(lang);
                        return (
                          <button
                            key={lang}
                            type="button"
                            onClick={() =>
                              setTempLanguages((prev) =>
                                prev.includes(lang)
                                  ? prev.filter((l) => l !== lang)
                                  : [...prev, lang]
                              )
                            }
                            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer flex items-center gap-1.5 ${
                              checked
                                ? "bg-[#0B70D5] border-[#0B70D5] text-white"
                                : "bg-white border-[#E8E8EA] text-[#131316] hover:bg-[#FAFAFA]"
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                            {lang}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {activeFilterTab === "format" && (
                    <div className="flex flex-wrap gap-2">
                      {FORMATS.map((fmt) => {
                        const checked = tempFormats.includes(fmt);
                        return (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() =>
                              setTempFormats((prev) =>
                                prev.includes(fmt)
                                  ? prev.filter((f) => f !== fmt)
                                  : [...prev, fmt]
                              )
                            }
                            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer flex items-center gap-1.5 ${
                              checked
                                ? "bg-[#0B70D5] border-[#0B70D5] text-white"
                                : "bg-white border-[#E8E8EA] text-[#131316] hover:bg-[#FAFAFA]"
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                            {fmt}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#ECECEE] flex items-center justify-between bg-white pb-safe shrink-0">
                <button
                  onClick={() => {
                    setTempGenres([]);
                    setTempLanguages([]);
                    setTempFormats([]);
                  }}
                  className="text-[14px] font-semibold text-[#8E8E93] hover:text-[#131316] cursor-pointer bg-transparent border-0"
                >
                  Clear filters
                </button>
                <button
                  onClick={() => {
                    setSelectedGenres(tempGenres);
                    setSelectedLanguages(tempLanguages);
                    setSelectedFormats(tempFormats);
                    setIsFilterModalOpen(false);
                  }}
                  className="bg-[#131316] text-white text-[14px] font-semibold py-2.5 px-8 rounded-xl hover:bg-black cursor-pointer border-0"
                >
                  Apply Filters
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ===== HERO CAROUSEL (ORIGINAL LIGHT BLURRED SPOTLIGHT + UPGRADED MOBILE) ===== */
function HeroCarousel({ movies }: { movies: Movie[] }) {
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const resetTimer = useCallback(() => {
    if (!movies || movies.length <= 1) return;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setDirection(1);
      setCurrent((prev) => (prev + 1) % movies.length);
    }, 5000);
  }, [movies.length]);

  useEffect(() => {
    resetTimer();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [resetTimer]);

  if (!movies || movies.length === 0) return null;

  const safeCurrent = current >= movies.length ? 0 : current;
  const movie = movies[safeCurrent];

  const prev = () => {
    setDirection(-1);
    setCurrent((c) => (c - 1 + movies.length) % movies.length);
    resetTimer();
  };

  const next = () => {
    setDirection(1);
    setCurrent((c) => (c + 1) % movies.length);
    resetTimer();
  };

  return (
    <section className="relative w-full overflow-hidden bg-[#F8F9FA] md:bg-transparent">
      {/* Desktop Light Blurred Spotlight (Exact Original Signature Look) */}
      <div className="hidden md:flex relative px-4 md:px-12 pt-[32px] pb-4 items-center justify-center w-full min-h-[480px] lg:min-h-[530px] overflow-hidden">
        <div
          className="absolute inset-0 w-full h-full z-0 transition-all duration-700"
          style={{
            backgroundImage: `url(${movie.banner_url || movie.poster_url})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            filter: "blur(24px)",
            transform: "scale(1.1)",
          }}
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 w-full h-full z-[1]"
          style={{
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.6) 0%, rgba(255,255,255,0.82) 55%, #FFFFFF 100%)",
          }}
          aria-hidden="true"
        />

        <div className="relative z-[3] flex flex-row items-center justify-between w-full max-w-[1200px] gap-10">
          <motion.div
            key={`desktop-text-${movie.id}`}
            initial={{ opacity: 0, x: direction >= 0 ? 30 : -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.35 }}
            className="flex flex-col gap-4 flex-1 pr-8"
          >
            <h1 className="text-4xl lg:text-[42px] font-bold text-[#131316] tracking-tight leading-[1.2] my-0">
              {movie.title}
            </h1>
            <span className="text-lg lg:text-xl font-bold text-[#131316]">
              {movie.rating || "UA"} | {movie.language || "Hindi"}
              {movie.genre?.length ? ` | ${movie.genre.slice(0, 3).join(", ")}` : ""}
            </span>
            {movie.description && (
              <p className="text-[15px] lg:text-base text-[#131316]/85 max-w-[660px] line-clamp-3 leading-relaxed">
                {movie.description}
              </p>
            )}
            <div className="mt-2">
              <Link href={`/movie/${movie.slug}#showtimes`} className="no-underline">
                <button className="btn-book">Book now</button>
              </Link>
            </div>
          </motion.div>

          <motion.div
            key={`desktop-poster-${movie.id}`}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35 }}
            className="shrink-0"
          >
            <Link href={`/movie/${movie.slug}`} className="block">
              <div className="relative w-[270px] h-[405px] rounded-xl overflow-hidden shadow-xl">
                <Image
                  src={movie.poster_url || "/images/placeholder-poster.svg"}
                  alt={movie.title}
                  fill
                  className="object-cover"
                  priority
                  sizes="270px"
                />
              </div>
            </Link>
          </motion.div>
        </div>

        {movies.length > 1 && (
          <>
            <button
              onClick={prev}
              className="absolute left-[4vw] top-[44%] z-[4] w-10 h-10 flex items-center justify-center cursor-pointer bg-transparent border-0"
              aria-label="Previous movie"
            >
              <ChevronLeft className="w-6 h-6 text-[#131316]/60 hover:text-[#131316]" />
            </button>
            <button
              onClick={next}
              className="absolute right-[4vw] top-[44%] z-[4] w-10 h-10 flex items-center justify-center cursor-pointer bg-transparent border-0"
              aria-label="Next movie"
            >
              <ChevronRight className="w-6 h-6 text-[#131316]/60 hover:text-[#131316]" />
            </button>
          </>
        )}
      </div>

      {/* Mobile Clean Card + Swipe + Book Now Button */}
      <div
        className="flex md:hidden flex-col w-full px-4 pt-4 pb-2"
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0].clientX;
          touchStartY.current = e.touches[0].clientY;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null || touchStartY.current === null) return;
          const dx = e.changedTouches[0].clientX - touchStartX.current;
          const dy = e.changedTouches[0].clientY - touchStartY.current;
          if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 45) {
            if (dx < 0) next();
            else prev();
          }
          touchStartX.current = null;
          touchStartY.current = null;
        }}
      >
        <div className="w-full bg-white rounded-2xl border border-[#E8E8EA] shadow-sm overflow-hidden">
          <Link href={`/movie/${movie.slug}`} className="block relative w-full aspect-[16/9]">
            <Image
              src={movie.banner_url || movie.poster_url || "/images/placeholder-banner.svg"}
              alt={movie.title}
              fill
              className="object-cover"
              priority
              sizes="100vw"
            />
          </Link>
          <div className="p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-base font-bold text-[#131316] leading-tight truncate">
                {movie.title}
              </h1>
              <p className="text-xs text-[#8E8E93] font-medium mt-0.5 truncate">
                {movie.rating || "UA"} • {movie.language || "Hindi"}
              </p>
            </div>
            <Link
              href={`/movie/${movie.slug}#showtimes`}
              className="shrink-0 px-4 py-2 rounded-xl bg-[#131316] text-white text-xs font-bold no-underline"
            >
              Book Now
            </Link>
          </div>
        </div>
      </div>

      {/* Dots */}
      {movies.length > 1 && (
        <div className="flex items-center justify-center gap-2 py-3 md:-mt-6 relative z-[5]">
          {movies.map((_, idx) => (
            <button
              key={idx}
              onClick={() => {
                setCurrent(idx);
                resetTimer();
              }}
              className={`rounded-full transition-all duration-300 border-0 cursor-pointer h-1.5 md:h-2 ${
                idx === safeCurrent
                  ? "w-6 bg-[#131316]"
                  : "w-1.5 md:w-2 bg-[#D0D0D4] hover:bg-[#A0A0A4]"
              }`}
              aria-label={`Go to slide ${idx + 1}`}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/* ===== FILTER BAR ===== */
function FilterBar({
  selectedLanguages,
  selectedFormats,
  activeFiltersCount,
  onToggleLanguage,
  onToggleFormat,
  onOpenModal,
}: {
  selectedLanguages: string[];
  selectedFormats: string[];
  activeFiltersCount: number;
  onToggleLanguage: (lang: string) => void;
  onToggleFormat: (fmt: string) => void;
  onOpenModal: () => void;
}) {
  const quickLanguages = ["Hindi", "English", "Punjabi", "Haryanvi"];

  return (
    <div className="w-full py-2 mb-5">
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide">
        <button
          onClick={onOpenModal}
          className={`filter-pill gap-1.5 ${activeFiltersCount > 0 ? "active" : ""}`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Filters</span>
          {activeFiltersCount > 0 && (
            <span className="ml-0.5 w-4 h-4 rounded-full bg-[#0B70D5] text-white flex items-center justify-center text-[10px] font-bold">
              {activeFiltersCount}
            </span>
          )}
          <ChevronDown className="w-3.5 h-3.5" />
        </button>

        {quickLanguages.map((lang) => (
          <button
            key={lang}
            onClick={() => onToggleLanguage(lang)}
            className={`filter-pill ${selectedLanguages.includes(lang) ? "active" : ""}`}
          >
            {lang}
          </button>
        ))}

        {FORMATS.map((fmt) => (
          <button
            key={fmt}
            onClick={() => onToggleFormat(fmt)}
            className={`filter-pill ${selectedFormats.includes(fmt) ? "active" : ""}`}
          >
            {fmt}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ===== MOVIE CARD ===== */
function MovieCard({ movie, index }: { movie: Movie; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.25) }}
    >
      <Link href={`/movie/${movie.slug}`} className="block no-underline h-full">
        <div className="movie-card h-full">
          <div className="poster-wrap">
            <Image
              src={movie.poster_url || "/images/placeholder-poster.svg"}
              alt={movie.title}
              fill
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
    </motion.div>
  );
}

/* ===== EMPTY STATE ===== */
function EmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 rounded-2xl border border-[#E8E8EA] bg-[#F5F5F6]">
      <div className="w-16 h-16 rounded-2xl bg-[#E2F1FE] flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="text-lg font-bold text-[#131316] mb-1">{title}</h3>
      <p className="text-[#545459] text-sm max-w-sm text-center leading-relaxed">{description}</p>
    </div>
  );
}

/* ===== VOUCHER OFFERS DASHBOARD ===== */
function VoucherOffersDashboard({ vouchers }: { vouchers: Voucher[] }) {
  const tickets = vouchers.filter((v) => !v.voucher_type || v.voucher_type === "ticket");
  const foods = vouchers.filter((v) => v.voucher_type === "food");

  return (
    <section className="space-y-10 animate-fade-in">
      {tickets.length > 0 && (
        <div>
          <div className="mb-4 flex items-center gap-3 border-b border-[#E8E8EA] pb-3">
            <Tag className="w-5 h-5 text-[#0B70D5]" />
            <h2 className="text-xl md:text-2xl font-bold text-[#131316]">
              Ticket Promos (Movie Discount Vouchers)
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
            {tickets.map((voucher) => (
              <Link key={voucher.id} href={`/offers/${voucher.id}`} className="no-underline block">
                <div className="relative rounded-2xl overflow-hidden cursor-pointer group shadow-md hover:shadow-lg transition-all hover:-translate-y-1">
                  <div className="relative w-full aspect-[2/1]">
                    <Image
                      src={voucher.image_url}
                      alt={voucher.title}
                      fill
                      className="object-cover group-hover:scale-[1.03] transition-transform duration-500"
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/50 to-transparent" />
                    <div className="absolute bottom-3 left-3">
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-[#131316] text-[12px] font-bold shadow-md group-hover:bg-[#0B70D5] group-hover:text-white transition-colors">
                        Buy Now · {formatCurrency(voucher.price)}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {foods.length > 0 && (
        <div>
          <div className="mb-4 flex items-center gap-3 border-b border-[#E8E8EA] pb-3">
            <UtensilsCrossed className="w-5 h-5 text-amber-500" />
            <h2 className="text-xl md:text-2xl font-bold text-[#131316]">
              Food Vouchers (Combos &amp; Beverages)
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
            {foods.map((voucher) => (
              <Link key={voucher.id} href={`/offers/${voucher.id}`} className="no-underline block">
                <div className="relative rounded-2xl overflow-hidden cursor-pointer group shadow-md hover:shadow-lg transition-all hover:-translate-y-1">
                  <div className="relative w-full aspect-[2/1]">
                    <Image
                      src={voucher.image_url}
                      alt={voucher.title}
                      fill
                      className="object-cover group-hover:scale-[1.03] transition-transform duration-500"
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/50 to-transparent" />
                    <div className="absolute bottom-3 left-3">
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-[#131316] text-[12px] font-bold shadow-md group-hover:bg-[#0B70D5] group-hover:text-white transition-colors">
                        Buy Now · {formatCurrency(voucher.price)}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {vouchers.length === 0 && (
        <div className="py-12 text-center text-[#545459]">
          No exclusive promos or vouchers available at the moment.
        </div>
      )}
    </section>
  );
}
