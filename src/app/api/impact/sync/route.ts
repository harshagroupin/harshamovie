import { NextRequest, NextResponse } from "next/server";
import { verifyAdmin, createAdminClient } from "@/lib/supabase/admin";
import {
  authenticateImpact,
  getExhibitorTheatreShowDetails,
  getImpactConfig,
  getShowWiseBlockedSeats,
  getTheaterDetails,
  getTheaterScreenDetails,
} from "@/lib/impact/soap-client";
import {
  buildImpactShowDateTime,
  getISTDateString,
  previewImpactCatalog,
  syncImpactCatalogToSupabase,
} from "@/lib/impact/service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    await verifyAdmin();
    const cfg = getImpactConfig();
    const supabase = createAdminClient();
    const today = getISTDateString(0);

    const [moviesRes, showtimesRes] = await Promise.all([
      supabase
        .from("movies")
        .select("id, title, slug, language, rating, release_date, is_active, poster_url")
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("showtimes")
        .select("id, movie_id, screen_name, show_date, show_time, price_premium, price_gold, price_recliner")
        .gte("show_date", today)
        .order("show_date", { ascending: true }),
    ]);

    return NextResponse.json({
      configured: cfg.isFullyConfigured,
      offlineConfigured: cfg.isOfflineConfigured,
      onlineConfigured: cfg.isOnlineConfigured,
      userIdSet: Boolean(cfg.userId),
      passwordSet: Boolean(cfg.password),
      accountIdSet: Boolean(cfg.accountId),
      exhibitorAccountIdSet: Boolean(cfg.exhibitorAccountId),
      theaterIdSet: Boolean(cfg.theaterId),
      userIdValue: cfg.userId || "",
      accountIdValue: cfg.accountId || "",
      exhibitorAccountIdValue: cfg.exhibitorAccountId || "",
      theaterIdValue: cfg.theaterId || "",
      offlineUrl: cfg.offlineUrl,
      onlineUrl: cfg.onlineUrl,
      proxyEnabled: cfg.isProxyEnabled,
      proxyUrl: cfg.proxyUrl,
      currentSiteMovies: moviesRes.data || [],
      currentSiteShowtimesCount: showtimesRes.data?.length || 0,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    const status = msg.toLowerCase().includes("unauthorized") ? 401 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function POST(request: NextRequest) {
  try {
    await verifyAdmin();
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      daysAhead?: number;
      selectedMovieIds?: number[];
      selectedShowkeys?: number[];
      syncLayouts?: boolean;
    };

    const action = body.action || "sync";
    const daysAhead = Math.min(14, Math.max(1, Number(body.daysAhead) || 7));

    if (action === "save_credentials") {
      return NextResponse.json(
        {
          error:
            "Runtime updates to .env.local are disabled. Please configure Impact API environment variables in your hosting platform settings.",
        },
        { status: 400 }
      );
    }

    if (action === "test") {
      const cfg = getImpactConfig();
      const results: Record<string, unknown> = {
        onlineConfigured: cfg.isOnlineConfigured,
        accountId: cfg.accountId,
        exhibitorAccountId: cfg.exhibitorAccountId,
        theaterId: cfg.theaterId || cfg.exhibitorAccountId,
        offlineUrl: cfg.offlineUrl,
        onlineUrl: cfg.onlineUrl,
        proxyEnabled: cfg.isProxyEnabled,
      };

      if (cfg.isOnlineConfigured) {
        const auth = await authenticateImpact();
        results.auth = {
          statusId: auth.StatusID,
          statusMessage: auth.StatusMessage,
          tokenReceived: Boolean(auth.Token),
        };

        try {
          const todayIso = `${getISTDateString(0)}T00:00:00`;
          const targetTheater = cfg.theaterId || cfg.exhibitorAccountId;
          const [theaters, screens, todayShows] = await Promise.all([
            getTheaterDetails(),
            getTheaterScreenDetails(),
            getExhibitorTheatreShowDetails(todayIso).catch(() => []),
          ]);
          results.theaters = theaters;
          results.screens = targetTheater
            ? screens.filter((s) => !s.TheaterID || s.TheaterID === targetTheater)
            : screens;
          results.todayShowsCount = todayShows.length;
          results.todayShowsSample = todayShows.slice(0, 3);

          if (todayShows[0]) {
            const firstShow = todayShows[0];
            const timePart = firstShow.ShowStartTime.match(/\d{2}:\d{2}:\d{2}/)?.[0] || "12:00:00";
            const datePart = firstShow.ShowDate.split("T")[0];
            try {
              const blocked = await getShowWiseBlockedSeats({
                showkey: firstShow.Showkey,
                showTimeIso: buildImpactShowDateTime(datePart, timePart),
                theaterId: firstShow.TheaterID || targetTheater,
              });
              results.sampleBlockedSeatsCount = blocked.length;
              results.sampleBlockedSeats = blocked.slice(0, 5);
            } catch (bsErr) {
              results.blockedSeatsWarning =
                bsErr instanceof Error ? bsErr.message : "Blocked seats fetch failed";
            }
          }
        } catch (diagErr) {
          results.diagnosticsWarning =
            diagErr instanceof Error ? diagErr.message : "Offline check failed";
        }
      }

      return NextResponse.json({ success: true, ...results });
    }

    if (action === "preview") {
      const preview = await previewImpactCatalog(daysAhead);
      return NextResponse.json({ success: true, preview });
    }

    const summary = await syncImpactCatalogToSupabase(daysAhead, {
      selectedMovieIds: body.selectedMovieIds,
      selectedShowkeys: body.selectedShowkeys,
      syncLayouts: body.syncLayouts,
    });
    return NextResponse.json({ success: true, summary });
  } catch (err) {
    console.error("[API /impact/sync] Error:", err);
    const msg = err instanceof Error ? err.message : "Sync failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
