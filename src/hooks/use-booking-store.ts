import { create } from "zustand";
import type {
  BookingState,
  BookingActions,
  Movie,
  Showtime,
  SelectedSeatMeta,
} from "@/lib/types";
import { calculateSubtotal } from "@/lib/seat-layouts";

const initialState: BookingState = {
  movieId: null,
  movieTitle: null,
  moviePoster: null,
  showtimeId: null,
  showDate: null,
  showTime: null,
  screenName: null,
  price: 0,
  price_premium: 0,
  price_gold: 0,
  price_recliner: 0,
  selectedSeats: [],
  selectedSeatMeta: {},
  selectedClassId: null,
  selectedClassName: null,
  selectedRateId: null,
  selectedSeatPrice: null,
  customerName: "",
  phone: "",
  email: "",
  promoCode: "",
  discount: 0,
  discountType: null,
  paymentMode: "paytm",
};

export const useBookingStore = create<BookingState & BookingActions>(
  (set, get) => ({
    ...initialState,

    setMovie: (movie: Pick<Movie, "id" | "title" | "poster_url">) =>
      set({
        movieId: movie.id,
        movieTitle: movie.title,
        moviePoster: movie.poster_url,
      }),

    setShowtime: (showtime: Showtime) =>
      set({
        showtimeId: showtime.id,
        showDate: showtime.show_date,
        showTime: showtime.show_time,
        screenName: showtime.screen_name,
        price: showtime.price,
        price_premium: showtime.price_premium || showtime.price,
        price_gold: showtime.price_gold || showtime.price,
        price_recliner: showtime.price_recliner || showtime.price,
        selectedSeats: [],
        selectedSeatMeta: {},
        selectedClassId: null,
        selectedClassName: null,
        selectedRateId: null,
        selectedSeatPrice: null,
      }),

    toggleSeat: (seatId: string, meta?: SelectedSeatMeta) =>
      set((state) => {
        const exists = state.selectedSeats.includes(seatId);
        if (exists) {
          const nextSeats = state.selectedSeats.filter((s) => s !== seatId);
          const nextMeta = { ...state.selectedSeatMeta };
          delete nextMeta[seatId];

          if (nextSeats.length === 0) {
            return {
              selectedSeats: [],
              selectedSeatMeta: {},
              selectedClassId: null,
              selectedClassName: null,
              selectedRateId: null,
              selectedSeatPrice: null,
            };
          }
          return {
            selectedSeats: nextSeats,
            selectedSeatMeta: nextMeta,
          };
        }

        // Max 10 seats per transaction
        if (state.selectedSeats.length >= 10) {
          return state;
        }

        const nextMeta = { ...state.selectedSeatMeta };
        if (meta) {
          nextMeta[seatId] = meta;
        }

        return {
          selectedSeats: [...state.selectedSeats, seatId],
          selectedSeatMeta: nextMeta,
          selectedClassId: meta?.classId ?? state.selectedClassId,
          selectedClassName: meta?.className ?? state.selectedClassName,
          selectedRateId: meta?.rateId ?? state.selectedRateId,
          selectedSeatPrice: meta?.price ?? state.selectedSeatPrice,
        };
      }),

    clearSeats: () =>
      set({
        selectedSeats: [],
        selectedSeatMeta: {},
        selectedClassId: null,
        selectedClassName: null,
        selectedRateId: null,
        selectedSeatPrice: null,
      }),

    setCustomerInfo: (info) =>
      set({
        customerName: info.name,
        phone: info.phone,
        email: info.email,
      }),

    setPromo: (code, discount, type) =>
      set({ promoCode: code, discount, discountType: type }),

    clearPromo: () =>
      set({ promoCode: "", discount: 0, discountType: null }),

    setPaymentMode: (mode) => set({ paymentMode: mode }),

    getSubtotal: () => {
      const state = get();
      if (state.selectedSeats.length === 0) return 0;

      // Prefer exact per-seat metadata (from Impact live rates or local sections)
      const hasAllMeta = state.selectedSeats.every(
        (s) => state.selectedSeatMeta[s] && state.selectedSeatMeta[s].price > 0
      );
      if (hasAllMeta) {
        return state.selectedSeats.reduce(
          (sum, seatId) => sum + (state.selectedSeatMeta[seatId]?.price || 0),
          0
        );
      }

      return calculateSubtotal(state.selectedSeats, state.screenName, {
        premium: state.price_premium,
        gold: state.price_gold,
        recliner: state.price_recliner,
        base: state.price,
      });
    },

    getFinalAmount: () => {
      const state = get();
      const subtotal = state.getSubtotal();
      if (!state.discount || !state.discountType) return subtotal;
      if (state.discountType === "percentage") {
        return Math.max(0, subtotal - (subtotal * state.discount) / 100);
      }
      return Math.max(0, subtotal - state.discount);
    },

    reset: () => set(initialState),
  })
);
