/**
 * High-Level Impact Ticketing Integration Service
 * Connects Dusane Infotech / Impact Exchange SOAP API with Supabase & Paytm
 */

import { createAdminClient } from "@/lib/supabase/admin";
import { SCREEN_LAYOUTS, AUDI_1 } from "@/lib/seat-layouts";
import { slugify } from "@/lib/utils";
import { notifySearchEngines } from "@/lib/seo/indexnow";
import type { ImpactShowRate as DbImpactShowRate, Showtime } from "@/lib/types";
import {
  getBlankScreenLayout,
  getBlockedTickets,
  getBookingInfo,
  getExhibitorShowRatesDetails,
  getExhibitorTheatreShowDetails,
  getImpactConfig,
  getMovieDetails,
  getReferenceID,
  getShowRatesDetails,
  getShowWiseBlockedSeats,
  getTheaterClassDetails,
  getTheaterDetails,
  getTheaterScreenClassDetails,
  getTheaterScreenDetails,
  getTheaterShowDetails,
  getTheaterShowWebQuota,
  markCancelTransaction,
  releaseBlockedTickets,
} from "./soap-client";
import {
  buildLocalSeatSections,
  inferTierFromClassName,
  parseImpactBlankLayout,
} from "./layout-parser";
import {
  IMPACT_STATUS_CODES,
  type ImpactBlankScreenLayout,
  type ImpactBlockedSeat,
  type LiveSeatMapResponse,
  type SeatSection,
} from "./types";

export function getISTDateString(offsetDays = 0): string {
  const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  istNow.setUTCDate(istNow.getUTCDate() + offsetDays);
  return istNow.toISOString().split("T")[0];
}

/**
 * Format ShowDate (YYYY-MM-DD) + ShowTime (HH:MM:SS) into WCF ISO DateTime string
 */
export function buildImpactShowDateTime(showDate: string, showTime: string): string {
  const cleanDate = showDate.split("T")[0];
  const parts = showTime.split(":");
  const hh = (parts[0] || "00").padStart(2, "0");
  const mm = (parts[1] || "00").padStart(2, "0");
  const ss = (parts[2] || "00").slice(0, 2).padStart(2, "0");
  return `${cleanDate}T${hh}:${mm}:${ss}`;
}

/**
 * Extract HH:MM:SS from Impact's ShowStartTime (e.g. "1900-01-01T18:30:00" or "1900-01-01 18:30:00")
 */
function parseImpactTime(rawTime: string): string {
  const match = rawTime.match(/(\d{2}:\d{2})(?::(\d{2}))?/);
  if (!match) return "12:00:00";
  return `${match[1]}:${match[2] || "00"}`;
}

function parseImpactDate(rawDate: string): string {
  const match = rawDate.match(/\d{4}-\d{2}-\d{2}/);
  if (match) return match[0];
  const d = new Date(rawDate);
  if (!Number.isNaN(d.getTime())) return d.toISOString().split("T")[0];
  return new Date().toISOString().split("T")[0];
}

/**
 * Fetch live seat map for a showtime:
 * - If showtime is linked to Impact (`impact_showkey` + `impact_theater_id`) and Online API is configured,
 *   fetches real-time blocked seats from Impact `GetShowWiseBlockedSeats` and renders the exact
 *   Impact `BlankScreenLayout` per class.
 * - Otherwise seamlessly uses Supabase + local `SCREEN_LAYOUTS`.
 */
export async function getLiveSeatMapForShowtime(
  showtimeId: string
): Promise<LiveSeatMapResponse | null> {
  const supabase = createAdminClient();

  // Self-heal expired local seat locks first
  try {
    await supabase.rpc("release_expired_bookings");
  } catch {
    // Non-fatal
  }

  const { data: showtime, error } = await supabase
    .from("showtimes")
    .select("*, movie:movies(*)")
    .eq("id", showtimeId)
    .single();

  if (error || !showtime) return null;

  const st = showtime as Showtime;
  const localBooked = new Set<string>((st.booked_seats as string[]) || []);
  const cfg = getImpactConfig();

  const hasImpactLink = Boolean(
    st.impact_showkey && st.impact_theater_id && st.impact_screen_id
  );

  let impactBlockedSeats: ImpactBlockedSeat[] = [];
  let impactSourceActive = false;

  if (hasImpactLink && cfg.isOnlineConfigured) {
    try {
      const showTimeIso = buildImpactShowDateTime(st.show_date, st.show_time);
      impactBlockedSeats = await getShowWiseBlockedSeats({
        showkey: st.impact_showkey!,
        showTimeIso,
        theaterId: st.impact_theater_id!,
      });
      impactSourceActive = true;
    } catch (err) {
      console.error("[Impact] GetShowWiseBlockedSeats failed, falling back to local:", err);
    }
  }

  // Merge Impact blocked seat IDs into overall bookedSeats array
  const allBookedSet = new Set<string>(localBooked);
  const socialDistancingSet = new Set<string>();

  for (const b of impactBlockedSeats) {
    const id = `${b.Seat_Alpha.trim().toUpperCase()}-${b.Seat_Number}`;
    allBookedSet.add(id);
    if (b.StatusFlag?.toUpperCase() === "D") {
      socialDistancingSet.add(id);
    }
  }

  // Build SeatSection[] from Impact cached screen layouts if available
  let sections: SeatSection[] = [];

  if (hasImpactLink) {
    try {
      const { data: cachedLayouts } = await supabase
        .from("impact_screen_layouts")
        .select("*")
        .eq("theater_id", st.impact_theater_id!)
        .eq("screen_id", st.impact_screen_id!);

      if (cachedLayouts && cachedLayouts.length > 0) {
        const ratesList = (st.impact_rates || []) as DbImpactShowRate[];
        const rateByClass = new Map<number, DbImpactShowRate>();
        ratesList.forEach((r) => rateByClass.set(r.classId, r));

        const webQuota = (st.impact_web_quota || null) as Record<string, string[]> | null;

        sections = cachedLayouts
          .map((cl) => {
            const rate = rateByClass.get(cl.class_id);
            const fallbackPrice =
              inferTierFromClassName(cl.class_name) === "recliner"
                ? st.price_recliner || st.price
                : inferTierFromClassName(cl.class_name) === "gold"
                ? st.price_gold || st.price
                : st.price_premium || st.price;

            const blankLayout: ImpactBlankScreenLayout = {
              ScreenID: cl.screen_id,
              ClassID: cl.class_id,
              RowsMatrix: cl.rows_matrix,
              ColMatrix: cl.col_matrix,
              SeatLayout: cl.seat_layout,
              GroupSeats: cl.group_seats || undefined,
              TheaterID: cl.theater_id,
            };

            return parseImpactBlankLayout({
              layout: blankLayout,
              className: rate?.className || cl.class_name || `Class ${cl.class_id}`,
              price: rate?.price ?? fallbackPrice,
              rateId: rate?.rateId,
              blockedSeats: impactBlockedSeats,
              localBookedSeatIds: localBooked,
              webQuotaSeatTags: webQuota ? webQuota[String(cl.class_id)] : null,
            });
          })
          .filter((sec) => sec.rows.length > 0)
          .sort((a, b) => a.price - b.price);
      }
    } catch (err) {
      console.warn("[Impact] Could not load impact_screen_layouts, using local layout:", err);
    }
  }

  // Fallback to local SCREEN_LAYOUTS if no Impact layout rows exist
  if (sections.length === 0) {
    const localLayout = SCREEN_LAYOUTS[st.screen_name || "Audi 1"] || AUDI_1;
    sections = buildLocalSeatSections({
      layout: localLayout,
      prices: {
        premium: st.price_premium,
        gold: st.price_gold,
        recliner: st.price_recliner,
        base: st.price,
      },
      bookedSeats: allBookedSet,
    });
  }

  return {
    showtimeId: st.id,
    source: impactSourceActive ? "impact" : "local",
    theaterId: st.impact_theater_id || null,
    showkey: st.impact_showkey || null,
    screenId: st.impact_screen_id || null,
    screenName: st.screen_name,
    showType: st.impact_show_type || null,
    showDate: st.show_date,
    showTime: st.show_time,
    movie: st.movie
      ? {
          id: st.movie.id,
          title: st.movie.title,
          poster_url: st.movie.poster_url,
          language: st.movie.language,
          rating: st.movie.rating,
          duration: st.movie.duration,
          slug: st.movie.slug,
        }
      : null,
    sections,
    bookedSeats: Array.from(allBookedSet),
    socialDistancingSeats: Array.from(socialDistancingSet),
    lastSyncedAt: new Date().toISOString(),
    singleClassBookingEnforced: hasImpactLink,
  };
}

/**
 * Block seats at Impact POS right before initiating Paytm payment
 */
export async function blockSeatsAtImpact(params: {
  showtime: Showtime;
  seats: string[];
  classId: number;
  ipAddress: string;
  rateId?: number;
  rate?: number;
}): Promise<{
  skipped: boolean;
  success: boolean;
  blockedId: number | null;
  statusId?: number;
  message: string;
}> {
  const cfg = getImpactConfig();
  const { showtime, seats, classId, ipAddress, rateId, rate } = params;

  if (
    !cfg.isOnlineConfigured ||
    !showtime.impact_showkey ||
    !showtime.impact_screen_id ||
    !showtime.impact_theater_id
  ) {
    return {
      skipped: true,
      success: true,
      blockedId: null,
      message: "Local booking mode (Impact not linked for this showtime)",
    };
  }

  const showTimeIso = buildImpactShowDateTime(showtime.show_date, showtime.show_time);
  const res = await getBlockedTickets({
    showkey: showtime.impact_showkey,
    classId,
    screenId: showtime.impact_screen_id,
    showTimeIso,
    seats,
    theaterId: showtime.impact_theater_id,
    ipAddress,
    rateId,
    rate,
  });

  if (res.StatusID === IMPACT_STATUS_CODES.BLOCKED_SUCCESS && res.Blocked_ID) {
    return {
      skipped: false,
      success: true,
      blockedId: res.Blocked_ID,
      statusId: res.StatusID,
      message: "Seats blocked at cinema POS",
    };
  }

  // Translate Impact error codes to clear user-friendly messages
  const friendlyErrors: Record<number, string> = {
    [IMPACT_STATUS_CODES.JUST_SOLD_OUT]:
      "One or more selected seats were just sold out. Please select different seats.",
    [IMPACT_STATUS_CODES.SESSION_EXPIRED]:
      "Booking session expired. Please refresh and try again.",
    [IMPACT_STATUS_CODES.SOCIAL_DISTANCING_VIOLATION]:
      "Selected seats violate cinema seating gap rules. Please choose adjacent seats.",
    [IMPACT_STATUS_CODES.RATE_MISMATCH]:
      "Ticket price has changed. Please refresh the seat map and try again.",
    [IMPACT_STATUS_CODES.INPUT_MISMATCH]:
      "Show details have been updated. Please refresh and reselect your seats.",
  };

  return {
    skipped: false,
    success: false,
    blockedId: null,
    statusId: res.StatusID,
    message:
      friendlyErrors[res.StatusID] ||
      res.StatusMessage ||
      "Unable to lock seats with the cinema box office. Please try again.",
  };
}

/**
 * Confirm ticket booking at Impact POS after Paytm TXN_SUCCESS.
 * Automatically tries GetReferenceID recovery if connection error occurs.
 */
export async function confirmBookingAtImpact(params: {
  bookingId: string;
  blockedId?: number | null;
  transactionNo: string;
  receiptNo: string;
  totalAmount: number;
  customerName?: string;
  phone?: string;
  email?: string;
}): Promise<{
  skipped: boolean;
  confirmed: boolean;
  referenceId: string | null;
  statusMessage: string;
}> {
  const cfg = getImpactConfig();
  if (!cfg.isOnlineConfigured || !params.blockedId) {
    return {
      skipped: true,
      confirmed: false,
      referenceId: null,
      statusMessage: "Local booking confirmed",
    };
  }

  try {
    const res = await getBookingInfo({
      transactionNo: params.transactionNo,
      receiptNo: params.receiptNo,
      blockedId: params.blockedId,
      totalAmount: params.totalAmount,
      customerName: params.customerName,
      customerContactNo: params.phone,
      customerEmailId: params.email,
    });

    if (
      (res.StatusID === IMPACT_STATUS_CODES.BOOKED_SUCCESS ||
        res.StatusID === IMPACT_STATUS_CODES.REQUEST_SUCCESS) &&
      res.Reference_ID
    ) {
      return {
        skipped: false,
        confirmed: true,
        referenceId: res.Reference_ID,
        statusMessage: res.StatusMessage || "Booked Successfully",
      };
    }

    // Attempt recovery via GetReferenceID in case theatre booked it but response was unclear
    if (res.StatusID === IMPACT_STATUS_CODES.CONNECTION_ERROR) {
      const recovery = await getReferenceID({
        transactionNumber: params.transactionNo,
        receiptNumber: params.receiptNo,
      });
      if (recovery.Reference_ID) {
        return {
          skipped: false,
          confirmed: true,
          referenceId: recovery.Reference_ID,
          statusMessage: "Recovered Reference ID",
        };
      }
    }

    return {
      skipped: false,
      confirmed: false,
      referenceId: res.Reference_ID,
      statusMessage: res.StatusMessage || `Impact booking status ${res.StatusID}`,
    };
  } catch (err) {
    console.error("[Impact] GetBookingInfo error, attempting GetReferenceID recovery:", err);
    try {
      const recovery = await getReferenceID({
        transactionNumber: params.transactionNo,
        receiptNumber: params.receiptNo,
      });
      if (recovery.Reference_ID) {
        return {
          skipped: false,
          confirmed: true,
          referenceId: recovery.Reference_ID,
          statusMessage: "Recovered Reference ID",
        };
      }
    } catch {
      // Recovery also failed
    }
    return {
      skipped: false,
      confirmed: false,
      referenceId: null,
      statusMessage: err instanceof Error ? err.message : "Impact confirmation error",
    };
  }
}

/**
 * Release previously blocked seats at Impact POS (on payment cancel / failure / timeout)
 */
export async function releaseSeatsAtImpact(params: {
  showkey?: number | null;
  classId?: number | null;
  showDate?: string | null;
  showTime?: string | null;
  seats: string[];
  theaterId?: string | null;
}): Promise<boolean> {
  const cfg = getImpactConfig();
  if (
    !cfg.isOnlineConfigured ||
    !params.showkey ||
    !params.classId ||
    !params.showDate ||
    !params.theaterId
  ) {
    return false;
  }

  try {
    const showDateIso = buildImpactShowDateTime(
      params.showDate,
      params.showTime || "00:00:00"
    );
    const res = await releaseBlockedTickets({
      showkey: params.showkey,
      classId: params.classId,
      showDateIso,
      seats: params.seats,
      theaterId: params.theaterId,
    });
    return (
      res.StatusID === IMPACT_STATUS_CODES.RELEASED_SUCCESS ||
      res.StatusID === IMPACT_STATUS_CODES.NO_TICKET_TO_RELEASE
    );
  } catch (err) {
    console.error("[Impact] ReleaseBlockedTickets error:", err);
    return false;
  }
}

/**
 * Cancel a confirmed ticket (>4 hours before show start time per PDF Page 14)
 */
export async function cancelTicketAtImpact(params: {
  transactionNumber: string;
  receiptNumber: string;
}): Promise<{ cancelled: boolean; statusId: number; message: string }> {
  const cfg = getImpactConfig();
  if (!cfg.isOnlineConfigured) {
    return { cancelled: true, statusId: 11, message: "Local cancellation completed" };
  }

  const res = await markCancelTransaction({
    transactionNumber: params.transactionNumber,
    receiptNumber: params.receiptNumber,
  });

  if (res.StatusID === 11) {
    return {
      cancelled: true,
      statusId: 11,
      message: "Ticket cancelled with cinema POS",
    };
  }

  return {
    cancelled: false,
    statusId: res.StatusID,
    message:
      res.StatusID === IMPACT_STATUS_CODES.CANCEL_NOT_AVAILABLE
        ? "Cancellation is not enabled for this cinema."
        : res.StatusMessage || "Could not cancel ticket at cinema POS.",
  };
}

function matchesTheater(
  itemTheaterId: string | undefined,
  targetTheaterId: string
): boolean {
  return !targetTheaterId || !itemTheaterId || itemTheaterId === targetTheaterId;
}

function buildTheaterLookups(
  screens: Awaited<ReturnType<typeof getTheaterScreenDetails>>,
  classes: Awaited<ReturnType<typeof getTheaterClassDetails>>,
  targetTheaterId: string
) {
  const screenNameMap = new Map<number, string>();
  screens
    .filter((s) => matchesTheater(s.TheaterID, targetTheaterId))
    .forEach((s) => screenNameMap.set(s.ScreenID, s.ScreenName || `Audi ${s.ScreenID}`));

  const classNameMap = new Map<number, string>();
  classes
    .filter((c) => matchesTheater(c.TheaterID, targetTheaterId))
    .forEach((c) => classNameMap.set(c.ClassID, c.ClassName || `Class ${c.ClassID}`));

  return { screenNameMap, classNameMap };
}

/**
 * Fetch running shows, rates, and web quotas from Impact Offline Service.
 * Runs date queries in parallel batches to avoid serverless request timeouts,
 * and falls back to single-AccountID GetTheaterShowDetails/GetShowRatesDetails if empty.
 */
async function fetchImpactShowsAndRates(daysAhead: number, targetTheaterId: string) {
  const dateTargets: Array<{ dateStr: string; dateIso: string }> = [];
  for (let d = 0; d < daysAhead; d++) {
    const dateStr = getISTDateString(d);
    dateTargets.push({ dateStr, dateIso: `${dateStr}T00:00:00` });
  }

  const collected: Array<{
    show: Awaited<ReturnType<typeof getExhibitorTheatreShowDetails>>[number];
    rates: Awaited<ReturnType<typeof getExhibitorShowRatesDetails>>;
    quotas: Awaited<ReturnType<typeof getTheaterShowWebQuota>>;
  }> = [];

  let anyShowQuerySucceeded = false;
  let firstShowError: unknown = null;

  const BATCH_SIZE = 4;
  for (let i = 0; i < dateTargets.length; i += BATCH_SIZE) {
    const batch = dateTargets.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(async ({ dateStr, dateIso }) => {
        const [dayShows, dayRates, dayQuotas] = await Promise.all([
          getExhibitorTheatreShowDetails(dateIso)
            .then((res) => {
              anyShowQuerySucceeded = true;
              return res;
            })
            .catch((err) => {
              if (!firstShowError) firstShowError = err;
              console.warn(`[Impact] GetExhibitorTheaterShowDetails failed for ${dateStr}:`, err);
              return [];
            }),
          getExhibitorShowRatesDetails(dateIso).catch(() => []),
          getTheaterShowWebQuota(dateIso).catch(() => []),
        ]);
        return { dayShows, dayRates, dayQuotas };
      })
    );

    for (const { dayShows, dayRates, dayQuotas } of batchResults) {
      for (const show of dayShows) {
        if (!matchesTheater(show.TheaterID, targetTheaterId)) continue;
        collected.push({
          show,
          rates: dayRates.filter(
            (r) =>
              r.Showkey === show.Showkey &&
              (!r.TheaterID || !show.TheaterID || r.TheaterID === show.TheaterID)
          ),
          quotas: dayQuotas.filter((q) => q.Showkey === show.Showkey),
        });
      }
    }
  }

  if (collected.length === 0) {
    const [fallbackShows, fallbackRates] = await Promise.all([
      getTheaterShowDetails()
        .then((res) => {
          anyShowQuerySucceeded = true;
          return res;
        })
        .catch((err) => {
          if (!firstShowError) firstShowError = err;
          return [];
        }),
      getShowRatesDetails().catch(() => []),
    ]);
    for (const show of fallbackShows) {
      if (!matchesTheater(show.TheaterID, targetTheaterId)) continue;
      collected.push({
        show,
        rates: fallbackRates.filter(
          (r) =>
            r.Showkey === show.Showkey &&
            (!r.TheaterID || !show.TheaterID || r.TheaterID === show.TheaterID)
        ),
        quotas: [],
      });
    }
  }

  if (collected.length === 0 && !anyShowQuerySucceeded && firstShowError) {
    throw firstShowError instanceof Error
      ? firstShowError
      : new Error("Failed to connect to Impact POS web service.");
  }

  return collected;
}

/**
 * Preview available Movies, Showtimes, Rates & Layouts from Impact POS
 * without modifying Supabase — lets the Admin selectively pick which
 * movies, showtimes, and layouts to publish manually!
 */
export async function previewImpactCatalog(daysAhead = 7): Promise<{
  theaters: Awaited<ReturnType<typeof getTheaterDetails>>;
  screens: Awaited<ReturnType<typeof getTheaterScreenDetails>>;
  classes: Awaited<ReturnType<typeof getTheaterClassDetails>>;
  layoutsCount: number;
  movies: Array<{
    impactMovieId: number;
    title: string;
    language: string;
    certificate: string;
    movieType: string;
    starcast: string;
    director: string;
    releaseDate: string;
    alreadyInDb: boolean;
    showCount: number;
    shows: Array<{
      showkey: number;
      screenId: number;
      screenName: string;
      theaterId: string;
      showDate: string;
      showTime: string;
      showType: string;
      rates: DbImpactShowRate[];
    }>;
  }>;
}> {
  const cfg = getImpactConfig();
  if (!cfg.isFullyConfigured) {
    throw new Error(
      "IMPACT_USER_ID or IMPACT_PASSWORD is not configured. Please set the Impact API environment variables in your hosting platform settings."
    );
  }

  const supabase = createAdminClient();
  // Probe GetTheaterDetails first so unreachable/non-whitelisted endpoints fail fast instead of stalling 25+ calls
  const theaters = await getTheaterDetails();
  const [screens, classes, blankLayouts, existingMoviesRes] = await Promise.all([
    getTheaterScreenDetails().catch((e) => {
      console.warn("[Impact] getTheaterScreenDetails fallback:", e?.message);
      return [];
    }),
    getTheaterClassDetails().catch((e) => {
      console.warn("[Impact] getTheaterClassDetails fallback:", e?.message);
      return [];
    }),
    getBlankScreenLayout(undefined, true).catch((e) => {
      console.warn("[Impact] getBlankScreenLayout fallback:", e?.message);
      return [];
    }),
    supabase.from("movies").select("slug, impact_movie_id"),
  ]);

  const targetTheaterId =
    cfg.theaterId || cfg.exhibitorAccountId || theaters[0]?.TheaterID || "";
  const { screenNameMap, classNameMap } = buildTheaterLookups(
    screens,
    classes,
    targetTheaterId
  );
  const theaterLayoutsCount = blankLayouts.filter((bl) =>
    matchesTheater(bl.TheaterID, targetTheaterId)
  ).length;

  const existingIds = new Set<number>();
  const existingSlugs = new Set<string>();
  (existingMoviesRes.data || []).forEach((m: { slug?: string; impact_movie_id?: number | null }) => {
    if (m.impact_movie_id) existingIds.add(m.impact_movie_id);
    if (m.slug) existingSlugs.add(m.slug);
  });

  const showsByMovie = new Map<
    number,
    Array<{
      showkey: number;
      screenId: number;
      screenName: string;
      theaterId: string;
      showDate: string;
      showTime: string;
      showType: string;
      rates: DbImpactShowRate[];
    }>
  >();

  const fetchedShows = await fetchImpactShowsAndRates(daysAhead, targetTheaterId);
  for (const { show, rates: rawRates } of fetchedShows) {
    const rates: DbImpactShowRate[] = rawRates.map((r) => {
      const cName = classNameMap.get(r.ClassID) || `Class ${r.ClassID}`;
      return {
        rateId: r.RateID,
        classId: r.ClassID,
        className: cName,
        price: r.Price,
        tier: inferTierFromClassName(cName),
      };
    });

    if (!showsByMovie.has(show.MovieId)) showsByMovie.set(show.MovieId, []);
    showsByMovie.get(show.MovieId)!.push({
      showkey: show.Showkey,
      screenId: show.ScreenID,
      screenName: screenNameMap.get(show.ScreenID) || `Audi ${show.ScreenID}`,
      theaterId: show.TheaterID || targetTheaterId,
      showDate: parseImpactDate(show.ShowDate),
      showTime: parseImpactTime(show.ShowStartTime),
      showType: show.ShowType || "",
      rates,
    });
  }

  const movieEntries = Array.from(showsByMovie.entries());
  const movieDetails = await Promise.all(
    movieEntries.map(([impactMovieId]) =>
      getMovieDetails(impactMovieId).catch(() => null)
    )
  );

  const movies = movieEntries.flatMap(([impactMovieId, shows], idx) => {
    const imp = movieDetails[idx];
    if (!imp || !imp.MovieName) return [];
    const sl = slugify(imp.MovieName);
    return [
      {
        impactMovieId,
        title: imp.MovieName,
        language: imp.Language || "Hindi",
        certificate: imp.Certificate || "UA",
        movieType: imp.MovieType || "2D",
        starcast: imp.Starcast || "",
        director: imp.Director || "",
        releaseDate: parseImpactDate(imp.ReleaseDate),
        alreadyInDb: existingIds.has(impactMovieId) || existingSlugs.has(sl),
        showCount: shows.length,
        shows,
      },
    ];
  });

  return {
    theaters: theaters.filter((t) => matchesTheater(t.TheaterID, targetTheaterId)),
    screens: screens.filter((s) => matchesTheater(s.TheaterID, targetTheaterId)),
    classes: classes.filter((c) => matchesTheater(c.TheaterID, targetTheaterId)),
    layoutsCount: theaterLayoutsCount,
    movies,
  };
}

/**
 * Full or Selective Catalog Sync from Impact Offline Data Service into Supabase.
 * Pass `selectedMovieIds` and/or `selectedShowkeys` to sync ONLY chosen items!
 */
export async function syncImpactCatalogToSupabase(
  daysAhead = 7,
  options?: {
    selectedMovieIds?: number[];
    selectedShowkeys?: number[];
    syncLayouts?: boolean;
  }
): Promise<{
  theaters: number;
  screens: number;
  classes: number;
  layoutsSynced: number;
  moviesSynced: number;
  showtimesSynced: number;
  newMovieSlugs: string[];
}> {
  const cfg = getImpactConfig();
  if (!cfg.isFullyConfigured) {
    throw new Error(
      "IMPACT_USER_ID or IMPACT_PASSWORD is not configured. Please set the Impact API environment variables in your hosting platform settings."
    );
  }

  const movieFilter =
    options?.selectedMovieIds && options.selectedMovieIds.length > 0
      ? new Set(options.selectedMovieIds)
      : null;
  const showkeyFilter =
    options?.selectedShowkeys && options.selectedShowkeys.length > 0
      ? new Set(options.selectedShowkeys)
      : null;
  const shouldSyncLayouts = options?.syncLayouts !== false;

  const supabase = createAdminClient();

  // 1. Fetch master theatre metadata (fail fast if Offline service is unreachable)
  const theaters = await getTheaterDetails();
  const [screens, classes, screenClasses, blankLayouts] = await Promise.all([
    getTheaterScreenDetails().catch(() => []),
    getTheaterClassDetails().catch(() => []),
    getTheaterScreenClassDetails().catch(() => []),
    shouldSyncLayouts ? getBlankScreenLayout(undefined, true).catch(() => []) : Promise.resolve([]),
  ]);

  const targetTheaterId =
    cfg.theaterId || cfg.exhibitorAccountId || theaters[0]?.TheaterID || "";

  const theaterScreens = screens.filter((s) => matchesTheater(s.TheaterID, targetTheaterId));
  const theaterClasses = classes.filter((c) => matchesTheater(c.TheaterID, targetTheaterId));
  const theaterScreenClasses = screenClasses.filter((sc) =>
    matchesTheater(sc.TheaterID, targetTheaterId)
  );
  const { screenNameMap, classNameMap } = buildTheaterLookups(
    theaterScreens,
    theaterClasses,
    targetTheaterId
  );

  const capacityMap = new Map<string, number>();
  theaterScreenClasses.forEach((sc) =>
    capacityMap.set(`${sc.ScreenID}:${sc.ClassID}`, sc.Capacity)
  );

  // 2. Upsert blank screen layouts into impact_screen_layouts
  let layoutsSynced = 0;
  for (const bl of blankLayouts) {
    if (!matchesTheater(bl.TheaterID, targetTheaterId)) continue;

    const { error } = await supabase.from("impact_screen_layouts").upsert(
      {
        theater_id: bl.TheaterID || targetTheaterId,
        screen_id: bl.ScreenID,
        screen_name: screenNameMap.get(bl.ScreenID) || `Audi ${bl.ScreenID}`,
        class_id: bl.ClassID,
        class_name: classNameMap.get(bl.ClassID) || `Class ${bl.ClassID}`,
        rows_matrix: bl.RowsMatrix,
        col_matrix: bl.ColMatrix,
        seat_layout: bl.SeatLayout,
        group_seats: bl.GroupSeats || "",
        capacity: capacityMap.get(`${bl.ScreenID}:${bl.ClassID}`) || 0,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "theater_id,screen_id,class_id" }
    );
    if (!error) layoutsSynced++;
  }

  // 3. Fetch shows, rates & web quotas for today + next N days (with GetTheaterShowDetails fallback)
  const fetched = await fetchImpactShowsAndRates(daysAhead, targetTheaterId);
  const movieIdSet = new Set<number>();
  const allShows = fetched.filter(({ show }) => {
    if (movieFilter && !movieFilter.has(show.MovieId)) return false;
    if (showkeyFilter && !showkeyFilter.has(show.Showkey)) return false;
    movieIdSet.add(show.MovieId);
    return true;
  });

  // 4. Upsert movies (preserving manually uploaded poster/banner/trailer/description!)
  const impactToDbMovieId = new Map<number, string>();
  const newMovieSlugs: string[] = [];
  let moviesSynced = 0;

  const uniqueMovieIds = Array.from(movieIdSet);
  const movieDetailsList = await Promise.all(
    uniqueMovieIds.map((id) => getMovieDetails(id).catch(() => null))
  );

  for (let i = 0; i < uniqueMovieIds.length; i++) {
    const impactMovieId = uniqueMovieIds[i];
    const impMovie = movieDetailsList[i];
    if (!impMovie || !impMovie.MovieName) continue;

    try {
      const baseSlug = slugify(impMovie.MovieName);

      // Check if movie already exists by impact_movie_id OR matching slug
      const { data: existing } = await supabase
        .from("movies")
        .select("id, slug, poster_url, banner_url, description")
        .or(`impact_movie_id.eq.${impactMovieId},slug.eq.${baseSlug}`)
        .limit(1)
        .maybeSingle();

      if (existing) {
        const { error: updErr } = await supabase
          .from("movies")
          .update({
            impact_movie_id: impactMovieId,
            starcast: impMovie.Starcast || undefined,
            director: impMovie.Director || undefined,
            movie_format: impMovie.MovieType || "2D",
            language: impMovie.Language || "Hindi",
            rating: impMovie.Certificate || "UA",
            is_active: true,
          })
          .eq("id", existing.id);

        if (updErr) {
          console.warn(`[Impact Sync] Movie ${impactMovieId} update failed:`, updErr.message);
        } else {
          impactToDbMovieId.set(impactMovieId, existing.id);
          moviesSynced++;
        }
      } else {
        const autoDesc = `${impMovie.MovieName} (${impMovie.Language || "Hindi"}, ${impMovie.MovieType || "2D"}) now showing at Harsh A Movie, Karnal.${
          impMovie.Starcast ? ` Starring ${impMovie.Starcast}.` : ""
        }${impMovie.Director ? ` Directed by ${impMovie.Director}.` : ""} Book tickets online for instant QR entry.`;

        const { data: inserted, error: insErr } = await supabase
          .from("movies")
          .insert({
            title: impMovie.MovieName,
            slug: baseSlug,
            description: autoDesc,
            poster_url: "",
            banner_url: "",
            trailer_url: "",
            genre: [],
            duration: impMovie.MovieLength && impMovie.MovieLength > 0 ? impMovie.MovieLength : 135,
            language: impMovie.Language || "Hindi",
            rating: impMovie.Certificate || "UA",
            release_date: parseImpactDate(impMovie.ReleaseDate),
            is_featured: false,
            is_active: true,
            impact_movie_id: impactMovieId,
            starcast: impMovie.Starcast || "",
            director: impMovie.Director || "",
            movie_format: impMovie.MovieType || "2D",
          })
          .select("id, slug")
          .single();

        if (!insErr && inserted) {
          impactToDbMovieId.set(impactMovieId, inserted.id);
          newMovieSlugs.push(inserted.slug);
          moviesSynced++;
        } else if (insErr) {
          console.warn(`[Impact Sync] Movie ${impactMovieId} insert failed:`, insErr.message);
        }
      }
    } catch (mErr) {
      console.warn(`[Impact Sync] Movie ${impactMovieId} sync failed:`, mErr);
    }
  }

  // 5. Upsert showtimes with live rates & web quotas
  let showtimesSynced = 0;

  for (const { show, rates, quotas } of allShows) {
    const dbMovieId = impactToDbMovieId.get(show.MovieId);
    if (!dbMovieId) continue;

    const screenName = screenNameMap.get(show.ScreenID) || `Audi ${show.ScreenID}`;
    const showDate = parseImpactDate(show.ShowDate);
    const showTime = parseImpactTime(show.ShowStartTime);

    const formattedRates: DbImpactShowRate[] = rates.map((r) => {
      const cName = classNameMap.get(r.ClassID) || `Class ${r.ClassID}`;
      return {
        rateId: r.RateID,
        classId: r.ClassID,
        className: cName,
        price: r.Price,
        tier: inferTierFromClassName(cName),
      };
    });

    const pricePremium =
      formattedRates.find((r) => r.tier === "premium")?.price ||
      formattedRates[0]?.price ||
      150;
    const priceGold =
      formattedRates.find((r) => r.tier === "gold")?.price ||
      formattedRates[0]?.price ||
      200;
    const priceRecliner =
      formattedRates.find((r) => r.tier === "recliner")?.price ||
      formattedRates[formattedRates.length - 1]?.price ||
      350;
    const basePrice =
      formattedRates.length > 0
        ? Math.min(...formattedRates.map((r) => r.price))
        : pricePremium;

    // Sum capacities for this screen
    let seatsPremium = 0;
    let seatsGold = 0;
    let seatsRecliner = 0;
    for (const sc of theaterScreenClasses.filter((x) => x.ScreenID === show.ScreenID)) {
      const tier = inferTierFromClassName(classNameMap.get(sc.ClassID) || "");
      if (tier === "recliner") seatsRecliner += sc.Capacity;
      else if (tier === "gold") seatsGold += sc.Capacity;
      else seatsPremium += sc.Capacity;
    }
    const totalSeats = seatsPremium + seatsGold + seatsRecliner || 150;

    // Map web quota per classId
    const webQuotaMap: Record<number, string[]> = {};
    for (const q of quotas) {
      for (const cq of q.TheaterClassWebQuota || []) {
        if (cq.SeatTag.length > 0) {
          webQuotaMap[cq.TheaterClassID] = cq.SeatTag;
        }
      }
    }

    const showTheaterId = show.TheaterID || targetTheaterId;
    const showPayload = {
      movie_id: dbMovieId,
      screen_name: screenName,
      show_date: showDate,
      show_time: showTime,
      price: basePrice,
      price_premium: pricePremium,
      price_gold: priceGold,
      price_recliner: priceRecliner,
      total_seats: totalSeats,
      seats_premium: seatsPremium,
      seats_gold: seatsGold,
      seats_recliner: seatsRecliner,
      impact_showkey: show.Showkey,
      impact_screen_id: show.ScreenID,
      impact_theater_id: showTheaterId,
      impact_show_type: show.ShowType || "",
      impact_rates: formattedRates,
      impact_web_quota: Object.keys(webQuotaMap).length > 0 ? webQuotaMap : null,
    };

    const { data: existingShow } = await supabase
      .from("showtimes")
      .select("id")
      .eq("impact_theater_id", showTheaterId)
      .eq("impact_showkey", show.Showkey)
      .maybeSingle();

    const { error: stErr } = existingShow
      ? await supabase.from("showtimes").update(showPayload).eq("id", existingShow.id)
      : await supabase.from("showtimes").insert(showPayload);

    if (stErr) {
      console.warn(`[Impact Sync] Showtime ${show.Showkey} upsert failed:`, stErr.message);
    } else {
      showtimesSynced++;
    }
  }

  // 6. Immediately notify search engines (IndexNow + Next.js sitemap/llms.txt revalidation)
  await notifySearchEngines([
    "/",
    "/movies",
    "/showtimes",
    ...newMovieSlugs.map((slug) => `/movie/${slug}`),
  ]);

  return {
    theaters: theaters.filter((t) => matchesTheater(t.TheaterID, targetTheaterId)).length,
    screens: theaterScreens.length,
    classes: theaterClasses.length,
    layoutsSynced,
    moviesSynced,
    showtimesSynced,
    newMovieSlugs,
  };
}
