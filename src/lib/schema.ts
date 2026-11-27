import { APP_NAME, APP_URL, BUSINESS, SOCIAL_LINKS } from "./constants";
import type { Movie, Showtime } from "./types";

function extractYouTubeId(url?: string | null): string | null {
  if (!url) return null;
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/))([^&\s?]+)/);
  return match?.[1] || null;
}

// ─── Organization Schema ──────────────────────────────────────────
export function generateOrganizationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${APP_URL}/#organization`,
    name: APP_NAME,
    alternateName: ["Harsha Movies", "Harsha Cinema Karnal", "Harsh A Movie Karnal"],
    url: APP_URL,
    logo: {
      "@type": "ImageObject",
      url: `${APP_URL}/logo.png`,
      width: 512,
      height: 512,
    },
    description: BUSINESS.description,
    telephone: BUSINESS.phone,
    email: BUSINESS.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: BUSINESS.streetAddress,
      addressLocality: BUSINESS.city,
      addressRegion: BUSINESS.state,
      postalCode: BUSINESS.postalCode,
      addressCountry: "IN",
    },
    sameAs: Object.values(SOCIAL_LINKS).filter(Boolean),
    contactPoint: {
      "@type": "ContactPoint",
      telephone: BUSINESS.phone,
      contactType: "customer service",
      availableLanguage: ["Hindi", "English", "Punjabi"],
      areaServed: "IN",
    },
  };
}

// ─── WebSite Schema (with SearchAction for Google Sitelinks) ──────
export function generateWebSiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${APP_URL}/#website`,
    name: APP_NAME,
    alternateName: "Harsh A Movie Karnal",
    url: APP_URL,
    description: BUSINESS.description,
    inLanguage: "en-IN",
    publisher: {
      "@id": `${APP_URL}/#organization`,
    },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${APP_URL}/movies?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

// ─── MovieTheater / LocalBusiness Schema (Local SEO + GEO) ────────
export function generateMovieTheaterSchema() {
  return {
    "@context": "https://schema.org",
    "@type": ["MovieTheater", "LocalBusiness"],
    "@id": `${APP_URL}/#movietheater`,
    name: APP_NAME,
    alternateName: ["Harsha Movies Karnal", "Harsh A Movie Cinema"],
    url: APP_URL,
    logo: `${APP_URL}/logo.png`,
    image: `${APP_URL}/og-image.png`,
    description: BUSINESS.description,
    address: {
      "@type": "PostalAddress",
      streetAddress: BUSINESS.streetAddress,
      addressLocality: BUSINESS.city,
      addressRegion: BUSINESS.state,
      postalCode: BUSINESS.postalCode,
      addressCountry: "IN",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: BUSINESS.latitude,
      longitude: BUSINESS.longitude,
    },
    telephone: BUSINESS.phone,
    email: BUSINESS.email,
    priceRange: "₹150-₹500",
    currenciesAccepted: "INR",
    paymentAccepted: "UPI, Credit Card, Debit Card, Netbanking, Paytm",
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [
          "Monday", "Tuesday", "Wednesday", "Thursday",
          "Friday", "Saturday", "Sunday",
        ],
        opens: "09:00",
        closes: "23:00",
      },
    ],
    screenCount: BUSINESS.screens,
    amenityFeature: [
      { "@type": "LocationFeatureSpecification", name: "Dolby Atmos Sound", value: true },
      { "@type": "LocationFeatureSpecification", name: "Luxury Recliner Seating", value: true },
      { "@type": "LocationFeatureSpecification", name: "2D & 3D Digital Projection", value: true },
      { "@type": "LocationFeatureSpecification", name: "Live Online Seat Selection", value: true },
      { "@type": "LocationFeatureSpecification", name: "Instant QR Code Ticket Entry", value: true },
      { "@type": "LocationFeatureSpecification", name: "Central Air Conditioning", value: true },
    ],
    hasMap: BUSINESS.googleMapsUrl,
    areaServed: [
      {
        "@type": "GeoCircle",
        geoMidpoint: {
          "@type": "GeoCoordinates",
          latitude: BUSINESS.latitude,
          longitude: BUSINESS.longitude,
        },
        geoRadius: "40000",
      },
      ...BUSINESS.nearbyAreas.map((area) => ({
        "@type": "Place",
        name: `${area}, Haryana, India`,
      })),
    ],
    speakable: {
      "@type": "SpeakableSpecification",
      cssSelector: ["h1", ".aeo-answer", ".aeo-summary"],
    },
  };
}

// ─── ItemList Schema (Google Movie Carousel Eligibility) ──────────
export function generateMovieItemListSchema(movies: Movie[], listName = "Movies Now Showing at Harsh A Movie Karnal") {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: listName,
    numberOfItems: movies.length,
    itemListElement: movies.slice(0, 24).map((movie, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `${APP_URL}/movie/${movie.slug}`,
      item: {
        "@type": "Movie",
        name: movie.title,
        url: `${APP_URL}/movie/${movie.slug}`,
        image: movie.poster_url || `${APP_URL}/og-image.png`,
        datePublished: movie.release_date,
        inLanguage: movie.language || "Hindi",
        contentRating: movie.rating || "UA",
        genre: movie.genre?.length ? movie.genre : undefined,
      },
    })),
  };
}

// ─── BreadcrumbList Schema ────────────────────────────────────────
export function generateBreadcrumbSchema(
  items: { name: string; url: string }[]
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

// ─── FAQPage Schema (AEO + Google Rich Results) ───────────────────
export function generateFAQSchema(
  faqs: { question: string; answer: string }[]
) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

// ─── Movie Schema (Rich Results + Cast + Director + Trailer + Dynamic Prices)
export function generateMovieSchema(movie: Movie, showtimes: Showtime[] = []) {
  const durationHours = movie.duration ? Math.floor(movie.duration / 60) : 2;
  const durationMinutes = movie.duration ? movie.duration % 60 : 15;
  const isoDuration = `PT${durationHours}H${durationMinutes}M`;

  // Compute real low/high prices from live showtimes
  const allPrices = showtimes
    .flatMap((st) => [st.price_premium, st.price_gold, st.price_recliner, st.price])
    .filter((p) => typeof p === "number" && p > 0);
  const lowPrice = allPrices.length > 0 ? Math.min(...allPrices) : 150;
  const highPrice = allPrices.length > 0 ? Math.max(...allPrices) : 500;

  const actors = movie.starcast
    ? movie.starcast
        .split(/[,|]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ "@type": "Person", name }))
    : undefined;

  const directors = movie.director
    ? movie.director
        .split(/[,|]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ "@type": "Person", name }))
    : undefined;

  const ytId = extractYouTubeId(movie.trailer_url);
  const trailerSchema = ytId
    ? {
        "@type": "VideoObject",
        name: `${movie.title} — Official Trailer`,
        description: `Watch the official trailer of ${movie.title} (${movie.language || "Hindi"}) playing at ${APP_NAME}, ${BUSINESS.city}.`,
        thumbnailUrl: movie.banner_url || movie.poster_url || `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
        uploadDate: movie.release_date || new Date().toISOString().split("T")[0],
        embedUrl: `https://www.youtube.com/embed/${ytId}`,
        contentUrl: movie.trailer_url,
      }
    : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "Movie",
    "@id": `${APP_URL}/movie/${movie.slug}#movie`,
    name: movie.title,
    description:
      movie.description ||
      `Book ${movie.title} (${movie.language || "Hindi"}) movie tickets online at ${APP_NAME}, ${BUSINESS.city}.`,
    image: [movie.poster_url, movie.banner_url].filter(Boolean),
    datePublished: movie.release_date,
    dateCreated: movie.release_date,
    genre: movie.genre?.length ? movie.genre : undefined,
    duration: isoDuration,
    inLanguage: movie.language || "Hindi",
    contentRating: movie.rating || "UA",
    url: `${APP_URL}/movie/${movie.slug}`,
    actor: actors,
    director: directors,
    trailer: trailerSchema,
    releasedEvent: {
      "@type": "PublicationEvent",
      startDate: movie.release_date,
      location: {
        "@type": "MovieTheater",
        name: APP_NAME,
        address: {
          "@type": "PostalAddress",
          streetAddress: BUSINESS.streetAddress,
          addressLocality: BUSINESS.city,
          addressRegion: BUSINESS.state,
          postalCode: BUSINESS.postalCode,
          addressCountry: "IN",
        },
      },
    },
    offers: {
      "@type": "AggregateOffer",
      url: `${APP_URL}/movie/${movie.slug}#showtimes`,
      priceCurrency: "INR",
      lowPrice: String(lowPrice),
      highPrice: String(highPrice),
      offerCount: showtimes.length || 1,
      availability: "https://schema.org/InStock",
      seller: {
        "@type": "Organization",
        name: APP_NAME,
        "@id": `${APP_URL}/#organization`,
      },
    },
    provider: {
      "@type": "MovieTheater",
      name: APP_NAME,
      "@id": `${APP_URL}/#movietheater`,
    },
  };
}

// ─── ScreeningEvent Schema (Individual Showtimes for Rich Snippets)
export function generateScreeningEventSchema(
  movie: Pick<Movie, "title" | "slug" | "poster_url" | "language" | "movie_format">,
  showtime: Showtime
) {
  const bookedCount = (showtime.booked_seats as string[])?.length || 0;
  const availableSeats = Math.max(0, showtime.total_seats - bookedCount);
  const validPrices = [
    showtime.price_premium,
    showtime.price_gold,
    showtime.price_recliner,
    showtime.price,
  ].filter((p) => p > 0);
  const minPrice = validPrices.length > 0 ? Math.min(...validPrices) : 150;

  return {
    "@context": "https://schema.org",
    "@type": "ScreeningEvent",
    name: `${movie.title} (${movie.language || "Hindi"}) — ${showtime.screen_name} at ${APP_NAME} Karnal`,
    startDate: `${showtime.show_date}T${showtime.show_time}+05:30`,
    videoFormat: showtime.impact_show_type || movie.movie_format || "2D",
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "MovieTheater",
      "@id": `${APP_URL}/#movietheater`,
      name: `${APP_NAME} — ${showtime.screen_name}`,
      address: {
        "@type": "PostalAddress",
        streetAddress: BUSINESS.streetAddress,
        addressLocality: BUSINESS.city,
        addressRegion: BUSINESS.state,
        postalCode: BUSINESS.postalCode,
        addressCountry: "IN",
      },
    },
    workPerformed: {
      "@type": "Movie",
      name: movie.title,
      url: `${APP_URL}/movie/${movie.slug}`,
      image: movie.poster_url || `${APP_URL}/og-image.png`,
    },
    offers: {
      "@type": "Offer",
      url: `${APP_URL}/booking/seats?showtime=${showtime.id}`,
      priceCurrency: "INR",
      price: minPrice,
      availability:
        availableSeats > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/SoldOut",
      validFrom: showtime.show_date,
    },
  };
}
