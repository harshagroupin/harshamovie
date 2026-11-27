/* ===== DATABASE TYPES ===== */

export interface Movie {
  id: string;
  title: string;
  slug: string;
  description: string;
  poster_url: string;
  banner_url: string;
  trailer_url: string;
  genre: string[];
  duration: number;
  language: string;
  rating: string;
  release_date: string;
  is_featured: boolean;
  is_active: boolean;
  created_at: string;
  // Extended Impact & SEO metadata (optional for backward compatibility)
  impact_movie_id?: number | null;
  starcast?: string | null;
  director?: string | null;
  movie_format?: string | null;
}

export interface ImpactShowRate {
  rateId: number;
  classId: number;
  className: string;
  price: number;
  tier: "premium" | "gold" | "recliner";
}

export interface Showtime {
  id: string;
  movie_id: string;
  screen_name: string;
  show_date: string;
  show_time: string;
  price: number; // Base price / fallback
  price_premium: number;
  price_gold: number;
  price_recliner: number;
  total_seats: number;
  seats_premium: number;
  seats_gold: number;
  seats_recliner: number;
  booked_seats: string[];
  created_at: string;
  movie?: Movie;
  // Extended Impact Ticketing API fields
  impact_showkey?: number | null;
  impact_screen_id?: number | null;
  impact_theater_id?: string | null;
  impact_show_type?: string | null;
  impact_rates?: ImpactShowRate[] | null;
  impact_layout?: unknown | null;
  impact_web_quota?: Record<number, string[]> | null;
}

export interface Booking {
  id: string;
  booking_id: string;
  showtime_id: string;
  customer_name: string;
  phone: string;
  email: string;
  selected_seats: string[];
  subtotal: number;
  discount: number;
  final_amount: number;
  promo_code_used: string | null;
  payment_mode: "cash" | "paytm";
  payment_status: "completed" | "pending" | "initiated" | "failed";
  booking_status: "confirmed" | "cancelled" | "pending";
  paytm_order_id: string | null;
  created_at: string;
  showtime?: Showtime & { movie?: Movie };
  // Extended Impact Ticketing API fields
  impact_blocked_id?: number | null;
  impact_reference_id?: string | null;
  impact_class_id?: number | null;
  impact_showkey?: number | null;
  impact_theater_id?: string | null;
  impact_sync_status?: string | null;
}

export interface PromoCode {
  id: string;
  code: string;
  discount_type: "percentage" | "fixed";
  discount_value: number;
  usage_limit: number;
  times_used: number;
  expiry_date: string | null;
  is_active: boolean;
}

export interface Voucher {
  id: string;
  title: string;
  description: string;
  image_url: string;
  terms: string;
  price: number;
  code: string;
  is_active: boolean;
  expiry_date?: string | null;
  usage_limit?: number;
  times_used?: number;
  limit_per_user?: number;
  voucher_type?: "ticket" | "food";
  created_at: string;
}

export interface UserVoucher {
  id: string;
  voucher_id: string | null;
  voucher_code: string;
  voucher_title: string;
  customer_name: string;
  phone: string;
  email: string;
  price: number;
  payment_status: "initiated" | "pending" | "completed" | "failed";
  payment_mode: string;
  paytm_order_id: string;
  is_redeemed?: boolean;
  redeemed_at?: string | null;
  created_at: string;
  voucher?: Voucher;
}

export interface Admin {
  id: string;
  email: string;
  role: string;
}

export interface SelectedSeatMeta {
  seatId: string;
  classId?: number;
  className?: string;
  rateId?: number;
  price: number;
}

export interface BookingState {
  movieId: string | null;
  movieTitle: string | null;
  moviePoster: string | null;
  showtimeId: string | null;
  showDate: string | null;
  showTime: string | null;
  screenName: string | null;
  price: number;
  price_premium: number;
  price_gold: number;
  price_recliner: number;
  selectedSeats: string[];
  selectedSeatMeta: Record<string, SelectedSeatMeta>;
  selectedClassId: number | null;
  selectedClassName: string | null;
  selectedRateId: number | null;
  selectedSeatPrice: number | null;
  customerName: string;
  phone: string;
  email: string;
  promoCode: string;
  discount: number;
  discountType: "percentage" | "fixed" | null;
  paymentMode: "cash" | "paytm";
}

export interface BookingActions {
  setMovie: (movie: Pick<Movie, "id" | "title" | "poster_url">) => void;
  setShowtime: (showtime: Showtime) => void;
  toggleSeat: (seatId: string, meta?: SelectedSeatMeta) => void;
  clearSeats: () => void;
  setCustomerInfo: (info: { name: string; phone: string; email: string }) => void;
  setPromo: (code: string, discount: number, type: "percentage" | "fixed") => void;
  clearPromo: () => void;
  setPaymentMode: (mode: "cash" | "paytm") => void;
  getSubtotal: () => number;
  getFinalAmount: () => number;
  reset: () => void;
}

export interface DashboardStats {
  totalMovies: number;
  totalBookings: number;
  todayBookings: number;
  totalRevenue: number;
}

export interface MovieCardProps {
  movie: Movie;
  variant?: "poster" | "banner" | "compact";
}

export interface SeatProps {
  id: string;
  status: "available" | "selected" | "booked";
  onSelect: (id: string) => void;
}

export interface PaymentTransaction {
  id: string;
  booking_id: string;
  order_id: string;
  txn_id: string | null;
  txn_amount: number;
  status: "initiated" | "pending" | "success" | "failed" | "expired";
  gateway_response: Record<string, unknown>;
  checksum: string | null;
  ip_address: string | null;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
}
