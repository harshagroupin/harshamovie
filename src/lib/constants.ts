export const APP_NAME = "Harsh A Movie";
export const APP_TAGLINE = "Karnal's Premier Cinema — Book Tickets Online";
export const APP_DESCRIPTION =
  "Book movie tickets online at Harsh A Movie, Karnal's premier multiplex cinema on GT Road, Sector 12. 3 luxury screens, Dolby Atmos sound, plush recliners, live seat selection & instant QR entry.";
export const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ||
  (typeof window !== "undefined"
    ? window.location.origin
    : process.env.NODE_ENV === "development"
    ? "http://localhost:3000"
    : "https://harshamovies.com");

// Business Info (expanded for Local SEO, AEO & GEO)
export const BUSINESS = {
  name: "Harsh A Movie",
  legalName: "Harsh A Movie Cinema",
  address: "GT Road, Sector 12, Karnal, Haryana 132001",
  streetAddress: "GT Road, Sector 12",
  city: "Karnal",
  state: "Haryana",
  postalCode: "132001",
  country: "IN",
  phone: "+91 8595540725",
  email: "info@harshamovies.com",
  whatsapp: "918595540725",
  hours: "9:00 AM – 11:00 PM",
  tagline: "Karnal's Premier Luxury Cinema",
  description:
    "Experience cinema at its finest at Harsh A Movie, Karnal. Three state-of-the-art auditoriums with Dolby Atmos surround sound, crystal-clear 2D & 3D projection, luxury recliner seating, and direct online seat booking with instant QR entry.",
  latitude: 29.6857,
  longitude: 76.9905,
  googleMapsUrl:
    "https://www.google.com/maps/search/?api=1&query=Harsh+A+Movie+Sector+12+GT+Road+Karnal+Haryana+132001",
  screens: 3,
  nearbyAreas: [
    "Karnal",
    "Sector 12 Karnal",
    "Model Town Karnal",
    "GT Road Karnal",
    "Gharaunda",
    "Taraori",
    "Nilokheri",
    "Indri",
    "Kurukshetra",
    "Panipat",
  ],
};

// Social links — fill in when available
export const SOCIAL_LINKS = {
  instagram: "",
  facebook: "",
  youtube: "",
  twitter: "",
};

// SEO Keywords organized by intent
export const SEO_KEYWORDS = {
  primary: [
    "Harsh A Movie",
    "Harsh A Movie Karnal",
    "Harsha Movies Karnal",
    "Harsha Cinema Karnal",
    "movie theater Karnal",
    "book movie tickets Karnal",
  ],
  secondary: [
    "Karnal cinema showtimes today",
    "movie tickets online Karnal",
    "Dolby Atmos cinema Karnal",
    "recliner cinema Karnal",
    "best multiplex in Karnal",
    "GT Road Sector 12 cinema Karnal",
    "cinema in Karnal Haryana",
  ],
  longTail: [
    "best cinema hall in Karnal with recliner",
    "latest Bollywood Hollywood Punjabi movies Karnal",
    "online movie ticket booking Karnal without convenience fee",
    "3D movies near me Karnal Haryana",
    "Harsh A Movie ticket price Karnal",
    "movie showtimes Karnal today",
  ],
};

// Homepage FAQ data for AEO & GEO (server-rendered + JSON-LD)
export const HOMEPAGE_FAQS = [
  {
    question: "What is Harsh A Movie Karnal?",
    answer:
      "Harsh A Movie is Karnal's premier multiplex cinema located on GT Road, Sector 12, Karnal, Haryana 132001. It features 3 modern auditoriums (Audi 1, Audi 2, and Audi 3) equipped with Dolby Atmos surround sound, 2D & 3D projection, and luxury recliner seating.",
  },
  {
    question: "How can I book movie tickets online at Harsh A Movie?",
    answer:
      "You can book movie tickets directly on harshamovies.com with live seat selection. Pick any movie, choose your preferred showtime, select your exact seats (Premium, Gold, or Recliner), pay securely via Paytm (UPI, Cards, Netbanking), and receive an instant scannable QR code E-Ticket.",
  },
  {
    question: "Do I need to print my ticket at the box office?",
    answer:
      "No! After booking online at harshamovies.com, you receive a digital E-Ticket with a scannable QR code. Simply show the QR code on your phone at the cinema entrance for direct entry.",
  },
  {
    question: "What are the ticket prices at Harsh A Movie Karnal?",
    answer:
      "Ticket prices at Harsh A Movie Karnal typically range from ₹150 to ₹500 depending on the movie, showtime, and seating class — Premium, Gold, or Luxury Recliner.",
  },
  {
    question: "Where is Harsh A Movie located and what are the opening hours?",
    answer:
      "Harsh A Movie is located at GT Road, Sector 12, Karnal, Haryana 132001, easily accessible from Model Town, Sector 12, Gharaunda, Taraori, and NH-44. The cinema is open daily from 9:00 AM to 11:00 PM.",
  },
  {
    question: "Does Harsh A Movie have Dolby Atmos sound and luxury recliners?",
    answer:
      "Yes! Harsh A Movie offers immersive Dolby Atmos surround sound, crystal-clear 2D and 3D digital projection, and extra-wide plush recliner seats for maximum comfort.",
  },
  {
    question: "Can I cancel my movie ticket booked on Harsh A Movie?",
    answer:
      "Yes, eligible online bookings can be cancelled up to 4 hours before the scheduled show start time directly from your E-Ticket page, subject to cinema cancellation policy.",
  },
  {
    question: "Which movies are currently showing at Harsh A Movie Karnal?",
    answer:
      "Visit harshamovies.com/movies or harshamovies.com/showtimes to view all latest Bollywood, Hollywood, Punjabi, and Haryanvi movies currently playing with live seat availability and daily showtimes.",
  },
];

export const ROWS = 10;
export const COLS = 10;

export const SEAT_ROWS = Array.from({ length: ROWS }, (_, i) =>
  String.fromCharCode(65 + i)
);

export const NAV_LINKS = [
  { label: "Home", href: "/" },
  { label: "Movies", href: "/movies" },
  { label: "Showtimes", href: "/showtimes" },
  { label: "Offers", href: "/?tab=offers" },
  { label: "About", href: "/about" },
];

export const ADMIN_NAV_LINKS = [
  { label: "Dashboard", href: "/admin", icon: "LayoutDashboard" },
  { label: "Movies", href: "/admin/movies", icon: "Film" },
  { label: "Showtimes", href: "/admin/showtimes", icon: "Clock" },
  { label: "Bookings", href: "/admin/bookings", icon: "Ticket" },
  { label: "Impact Sync", href: "/admin/impact-sync", icon: "RefreshCw" },
  { label: "Promo Codes", href: "/admin/promos", icon: "Tag" },
  { label: "Banners", href: "/admin/banners", icon: "Image" },
];

export const PAYMENT_MODES = [
  { value: "paytm", label: "Pay Online (UPI / Cards / Paytm)" },
];

export const GENRES = [
  "Action", "Adventure", "Animation", "Comedy", "Crime",
  "Devotional", "Documentary", "Drama", "Family", "Fantasy",
  "Historical", "Horror", "Musical", "Mystery", "Romance",
  "Sci-Fi", "Sport", "Thriller", "War",
];

export const LANGUAGES = [
  "Hindi", "English", "Punjabi", "Haryanvi", "Tamil",
  "Telugu", "Kannada", "Malayalam", "Bengali", "Marathi", "Gujarati",
];

export const FORMATS = ["2D", "3D", "Dolby Atmos"];

export const RATINGS = ["U", "UA", "UA 13+", "UA 16+", "A", "S"];

export const SCREENS = ["Audi 1", "Audi 2", "Audi 3"];
