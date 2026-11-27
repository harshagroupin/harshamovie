"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X, User, Film, ChevronRight } from "lucide-react";
import { APP_NAME } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";

interface SearchMovieItem {
  id: string;
  title: string;
  slug: string;
  poster_url: string;
  language: string;
  rating: string;
  movie_format?: string | null;
}

const NAV_TABS = [
  { label: "Home", href: "/" },
  { label: "Movies", href: "/movies" },
  { label: "Hindi", href: "/?language=Hindi" },
  { label: "English", href: "/?language=English" },
  { label: "Offers", href: "/?tab=offers" },
];

export function Navbar() {
  return (
    <Suspense
      fallback={
        <header className="sticky top-0 left-0 right-0 z-50 bg-white border-b border-[#ECECEE]">
          <div className="container-app flex items-center h-[64px] lg:h-[72px] justify-between">
            <span className="font-bold text-[16px] text-[#131316]">{APP_NAME}</span>
          </div>
        </header>
      }
    >
      <NavbarContent />
    </Suspense>
  );
}

function NavbarContent() {
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [user, setUser] = useState<unknown>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [results, setResults] = useState<SearchMovieItem[]>([]);
  const [searching, setSearching] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
    });

    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (!searchOpen && !searchQuery.trim()) return;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/movies/search?q=${encodeURIComponent(searchQuery.trim())}`
        );
        const data = await res.json();
        setResults(data.movies || []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, searchOpen]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setSearchOpen(false);
      router.push(`/movies?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const activeLang = searchParams.get("language");
  const activeTabParam = searchParams.get("tab");

  const isTabActive = (label: string) => {
    if (label === "Home" && pathname === "/" && !activeLang && !activeTabParam) return true;
    if (label === "Hindi" && pathname === "/" && activeLang === "Hindi") return true;
    if (label === "English" && pathname === "/" && activeLang === "English") return true;
    if (label === "Offers" && pathname === "/" && activeTabParam === "offers") return true;
    if (label === "Movies" && (pathname === "/movies" || pathname.startsWith("/movie/"))) return true;
    return false;
  };

  return (
    <>
      <header
        className={`print:hidden sticky top-0 left-0 right-0 z-50 bg-white transition-all duration-300 ${
          scrolled
            ? "shadow-[0px_1px_6px_0px_rgba(0,0,0,0.08)] border-b border-[#ECECEE]"
            : "border-b border-[#F2F2F4]"
        }`}
      >
        <nav className="container-app flex items-center h-[60px] lg:h-[72px] gap-3 lg:gap-7">
          {/* Original Logo */}
          <Link href="/" className="flex items-center group shrink-0 no-underline">
            <div className="relative w-[100px] h-[40px] lg:w-[140px] lg:h-[52px]">
              <Image
                src="/logo.png"
                alt={APP_NAME}
                fill
                sizes="(max-width: 1024px) 100px, 140px"
                className="object-contain object-left"
                priority
              />
            </div>
          </Link>

          {/* Divider (Desktop) */}
          <div className="hidden lg:block w-[1px] h-[28px] bg-[#D0D0D4]" />

          {/* Desktop Tabs — Original clean blue-pill style */}
          <div className="hidden lg:flex items-center gap-2 flex-1 justify-center">
            {NAV_TABS.map((tab) => {
              const active = isTabActive(tab.label);
              return (
                <Link
                  key={tab.label}
                  href={tab.href}
                  className={`flex items-center px-4 py-2 rounded-full text-[16px] font-semibold transition-all duration-200 no-underline whitespace-nowrap ${
                    active
                      ? "bg-[#E2F1FE] text-[#0B70D5]"
                      : "text-[#545459] hover:bg-[#F5F5F6]"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </div>

          {/* Search Bar — Desktop inline with Live Autocomplete Dropdown */}
          <div className="hidden lg:block relative w-[280px]" ref={dropdownRef}>
            <form
              onSubmit={handleSearchSubmit}
              className={`flex items-center h-[42px] px-3.5 border bg-white rounded-xl w-full gap-2 transition-colors ${
                searchOpen ? "border-[#0B70D5]" : "border-[#D0D0D4] hover:border-[#B0B0B4]"
              }`}
            >
              <Search className="w-4 h-4 text-[#0B70D5] shrink-0" />
              <input
                type="text"
                placeholder="Search movies..."
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                className="w-full bg-transparent border-none outline-none text-[14px] text-[#131316] placeholder-[#8E8E93] p-0"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="p-0.5 hover:bg-[#F5F5F6] rounded-full text-[#8E8E93] cursor-pointer border-0 bg-transparent"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {searchOpen && (
              <div className="absolute right-0 top-[48px] w-[340px] bg-white rounded-2xl border border-[#E8E8EA] shadow-xl overflow-hidden z-50">
                <div className="px-4 py-2.5 border-b border-[#F0F0F2] flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E93]">
                    {searchQuery.trim() ? "Matching Movies" : "Now Showing"}
                  </span>
                  {searching && <span className="text-[11px] text-[#0B70D5] font-semibold">Searching...</span>}
                </div>
                {results.length === 0 ? (
                  <div className="p-5 text-center text-sm text-[#8E8E93]">
                    No movies found
                  </div>
                ) : (
                  <div className="max-h-[340px] overflow-y-auto divide-y divide-[#F5F5F6]">
                    {results.map((m) => (
                      <Link
                        key={m.id}
                        href={`/movie/${m.slug}`}
                        onClick={() => setSearchOpen(false)}
                        className="flex items-center gap-3 p-3 hover:bg-[#F8F9FA] transition-colors no-underline"
                      >
                        <div className="relative w-10 h-14 rounded-lg overflow-hidden bg-[#ECECEE] shrink-0">
                          <Image
                            src={m.poster_url || "/images/placeholder-poster.svg"}
                            alt={m.title}
                            fill
                            className="object-cover"
                            sizes="40px"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-[#131316] truncate">{m.title}</p>
                          <p className="text-xs text-[#8E8E93] mt-0.5 truncate">
                            {m.language} • {m.rating || "UA"}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#D0D0D4] shrink-0" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mobile Inline Search Trigger */}
          <button
            type="button"
            onClick={() => {
              setSearchOpen(true);
              setTimeout(() => mobileInputRef.current?.focus(), 60);
            }}
            className="lg:hidden flex-1 flex items-center h-[38px] px-3 border border-[#D0D0D4] bg-[#FAFAFA] rounded-xl gap-2 text-left text-[13px] text-[#8E8E93] cursor-pointer"
          >
            <Search className="w-4 h-4 text-[#0B70D5] shrink-0" />
            <span className="truncate">{searchQuery || "Search movies..."}</span>
          </button>

          {/* Original Circular Profile Icon */}
          <Link
            href={user ? "/profile" : "/login"}
            className="flex w-9 h-9 items-center justify-center rounded-full bg-[#F0F0F2] text-[#545459] hover:bg-[#E2F1FE] hover:text-[#0B70D5] transition-all shrink-0 no-underline"
            aria-label={user ? "My Tickets & Profile" : "Login"}
          >
            <User className="w-[18px] h-[18px]" />
          </Link>
        </nav>

        {/* Mobile Quick Tabs Row */}
        <div className="lg:hidden border-t border-[#F0F0F2]">
          <div className="container-app flex items-center gap-1.5 overflow-x-auto py-2 scrollbar-hide">
            {NAV_TABS.map((tab) => {
              const active = isTabActive(tab.label);
              return (
                <Link
                  key={tab.label}
                  href={tab.href}
                  className={`flex items-center px-3.5 py-1.5 rounded-full text-[13px] font-semibold whitespace-nowrap transition-all no-underline ${
                    active
                      ? "bg-[#E2F1FE] text-[#0B70D5]"
                      : "text-[#545459] hover:bg-[#F5F5F6]"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </div>
        </div>
      </header>

      {/* Mobile Fullscreen Live Search Overlay */}
      {searchOpen && (
        <div className="lg:hidden fixed inset-0 z-[60] bg-white flex flex-col animate-fade-in">
          <div className="flex items-center gap-2 px-4 h-[60px] border-b border-[#E8E8EA]">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1">
              <Search className="w-4 h-4 text-[#0B70D5] shrink-0" />
              <input
                ref={mobileInputRef}
                type="text"
                placeholder="Search movies, language, cast..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent border-none outline-none text-[15px] text-[#131316] placeholder-[#8E8E93]"
                autoFocus
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="p-1 text-[#8E8E93] bg-transparent border-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </form>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="px-2.5 py-1.5 text-sm font-bold text-[#0B70D5] bg-transparent border-0"
            >
              Cancel
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E93] mb-3">
              {searchQuery.trim() ? "Search Results" : "Now Showing"}
            </p>
            {searching ? (
              <div className="py-10 text-center text-sm text-[#8E8E93]">Searching...</div>
            ) : results.length === 0 ? (
              <div className="py-10 text-center">
                <Film className="w-8 h-8 text-[#D0D0D4] mx-auto mb-2" />
                <p className="text-sm text-[#8E8E93]">No movies found</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {results.map((m) => (
                  <Link
                    key={m.id}
                    href={`/movie/${m.slug}`}
                    onClick={() => setSearchOpen(false)}
                    className="flex items-center gap-3 p-2.5 rounded-xl border border-[#E8E8EA] bg-[#FAFAFA] no-underline"
                  >
                    <div className="relative w-12 h-16 rounded-lg overflow-hidden bg-[#ECECEE] shrink-0">
                      <Image
                        src={m.poster_url || "/images/placeholder-poster.svg"}
                        alt={m.title}
                        fill
                        className="object-cover"
                        sizes="48px"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-[#131316] truncate">{m.title}</p>
                      <p className="text-xs text-[#8E8E93] mt-0.5">
                        {m.language} • {m.rating || "UA"}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#8E8E93] shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
