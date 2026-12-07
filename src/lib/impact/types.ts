/**
 * Dusane Infotech / Impact Exchange Third-Party Web Booking API Types
 * Based on Web Service Documentation (15-Sep-2023)
 */

// ─── Offline Data Service Entity Types ─────────────────────────

export interface ImpactTheater {
  TheaterID: string;
  TheaterName: string;
  Address: string;
  City: string;
  Phone: string;
  EMail: string;
}

export interface ImpactTheaterScreen {
  ScreenID: number;
  ScreenName: string;
  TheaterID: string;
}

export interface ImpactTheaterClass {
  ClassID: number;
  ClassName: string;
  TheaterID: string;
}

export interface ImpactTheaterScreenClass {
  ScreenID: number;
  ClassID: number;
  Capacity: number;
  TheaterID: string;
}

export interface ImpactShowSession {
  ShowSessionID: number;
  ShowSessionName: string;
}

export interface ImpactBlankScreenLayout {
  ScreenID: number;
  ClassID: number;
  RowsMatrix: number;
  ColMatrix: number;
  SeatLayout: string;
  TheaterID: string;
  GroupSeats?: string; // Present in GetBlankScreenLayout_v1
  AccessibilitySeats?: string; // Present in BlankSeatsLayout_v2
}

export interface ImpactMovie {
  MovieID: number;
  MovieName: string;
  Starcast: string;
  Director: string;
  ReleaseDate: string;
  Language: string;
  Certificate: string;
  MovieType: string; // "2D" | "3D"
  MovieLength?: number; // Duration in minutes from GetMovieDetails
}

export interface ImpactTheaterShow {
  Showkey: number;
  ScreenID: number;
  MovieId: number;
  ShowDate: string;
  ShowStartTime: string; // e.g., "1900-01-01T18:30:00"
  ShowSessionID: number;
  TheaterID: string;
  ShowType: string; // e.g., "ATMOS"
}

export interface ImpactShowRate {
  RateID: number;
  Showkey: number;
  ClassID: number;
  Price: number;
  TheaterID: string;
}

export interface ImpactTheaterClassWebQuota {
  TheaterClassID: number;
  SeatTag: string[];
}

export interface ImpactTheaterShowWebQuota {
  Showkey: number;
  TheaterClassWebQuota: ImpactTheaterClassWebQuota[];
}

export interface ImpactConcessionItem {
  CinemaID: string;
  ConcessionID: number;
  ItemDescription: string;
  ItemID: number;
  ItemPrice: number;
  SellingPrice: number;
}

// ─── Online Data Service Entity Types ──────────────────────────

export interface ImpactAuthResponse {
  StatusID: number;
  StatusMessage: string;
  Token: string | null;
}

export interface ImpactBlockedSeat {
  Showkey: number;
  ClassID: number;
  Seat_Alpha: string;
  Seat_Number: number;
  StatusFlag: string; // "D" = Social Distancing Seat Flag
  Certificate?: string;
  StatusID?: number;
  StatusMessage?: string;
}

export interface ImpactBlockTicketsResponse {
  StatusID: number;
  StatusMessage: string;
  Blocked_ID: number | null;
}

export interface ImpactBookingConfirmationResponse {
  StatusID: number;
  StatusMessage: string;
  Reference_ID: string | null;
}

export interface ImpactReleaseTicketsResponse {
  StatusID: number;
  StatusMessage: string;
  Blocked_ID: number | null;
}

export interface ImpactCancelResponse {
  StatusID: number;
  StatusMessage: string;
}

export interface ImpactRefundResponse {
  StatusID: number;
  StatusMessage: string;
}

// ─── Unified Seat Map Representation for Frontend ──────────────

export interface SeatCell {
  seatId: string | null; // e.g. "A-1", or null for aisle/gap
  label: string; // e.g. "1"
  rowLabel: string; // e.g. "A"
  colIndex: number;
  groupIndex?: number;
  isBlocked: boolean;
  isSocialDistancing: boolean;
  isWebQuotaAllowed: boolean;
}

export interface SeatSectionRow {
  rowIndex: number;
  rowLabel: string;
  cells: SeatCell[];
}

export interface SeatSection {
  classId: number;
  className: string;
  tier: "premium" | "gold" | "recliner";
  price: number;
  rateId?: number;
  rowsMatrix: number;
  colMatrix: number;
  rows: SeatSectionRow[];
  totalSeats: number;
  availableSeats: number;
}

export interface LiveSeatMapResponse {
  showtimeId: string;
  source: "impact" | "local";
  theaterId?: string | null;
  showkey?: number | null;
  screenId?: number | null;
  screenName: string;
  showType?: string | null;
  showDate: string;
  showTime: string;
  movie: {
    id: string;
    title: string;
    poster_url: string;
    language: string;
    rating: string;
    duration: number;
    slug: string;
  } | null;
  sections: SeatSection[];
  bookedSeats: string[];
  socialDistancingSeats: string[];
  lastSyncedAt: string;
  singleClassBookingEnforced: boolean;
}

// ─── Status Code Reference Maps ────────────────────────────────

export const IMPACT_STATUS_CODES = {
  AUTH_SUCCESS: 1,
  AUTH_FAIL: 2,
  CONNECTION_ERROR: 3,
  SESSION_EXPIRED: 4,
  BAD_DATA: 5,
  REQUEST_SUCCESS: 6,
  TICKET_NOT_BOOKED: 7,
  NOT_VALID_DATA: 8,
  NO_RECORDS_FOUND: 9,
  MARKED_FOR_REFUND: 10,
  BLOCKED_SUCCESS: 11, // Also 11 = Marked For Cancel in MarkCancelTransaction
  JUST_SOLD_OUT: 12,
  BOOKED_SUCCESS: 13,
  NO_TICKET_TO_RELEASE: 14,
  RELEASED_SUCCESS: 15,
  INPUT_MISMATCH: 16,
  TOKEN_MISMATCH: 17,
  CANCEL_NOT_AVAILABLE: 18,
  CONCESSION_SUCCESS: 19,
  SOCIAL_DISTANCING_VIOLATION: 99,
  RATE_MISMATCH: 100,
} as const;
