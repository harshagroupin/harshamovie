import { NextRequest, NextResponse } from "next/server";
import { verifyAdmin, createAdminClient } from "@/lib/supabase/admin";
import {
  authenticateImpact,
  clearCachedImpactToken,
  getExhibitorTheatreShowDetails,
  getImpactConfig,
  getShowWiseBlockedSeats,
  getTheaterDetails,
  getTheaterScreenDetails,
} from "@/lib/impact/soap-client";
import {
  buildImpactShowDateTime,
  previewImpactCatalog,
  syncImpactCatalogToSupabase,
} from "@/lib/impact/service";
import fs from "fs/promises";
import path from "path";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await verifyAdmin();
    const cfg = getImpactConfig();
    const supabase = createAdminClient();
    const today = new Date().toISOString().split("T")[0];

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
      currentSiteMovies: moviesRes.data || [],
      currentSiteShowtimesCount: showtimesRes.data?.length || 0,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: 401 });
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
      userId?: string;
      password?: string;
      accountId?: string;
      exhibitorAccountId?: string;
      theaterId?: string;
      offlineUrl?: string;
      onlineUrl?: string;
    };

    const action = body.action || "sync";
    const daysAhead = Math.min(14, Math.max(1, Number(body.daysAhead) || 7));

    // Save Impact credentials directly from Admin UI
    if (action === "save_credentials") {
      const userId = (body.userId || "").trim();
      const password = (body.password || "").trim();
      const accountId = (body.accountId || password).trim();
      const exhibitorAccountId = (body.exhibitorAccountId || body.theaterId || "").trim();
      const theaterId = (body.theaterId || exhibitorAccountId).trim();
      const offlineUrl = (body.offlineUrl || "").trim();
      const onlineUrl = (body.onlineUrl || "").trim();

      if (!userId || !password) {
        return NextResponse.json(
          { error: "User ID और Password दोनों ज़रूरी हैं" },
          { status: 400 }
        );
      }

      const envPath = path.join(process.cwd(), ".env.local");
      let content = "";
      try {
        content = await fs.readFile(envPath, "utf-8");
      } catch {
        content = "";
      }

      const setEnvKey = (key: string, val: string) => {
        if (!val) return;
        const regex = new RegExp(`^${key}=.*`, "m");
        if (regex.test(content)) {
          content = content.replace(regex, `${key}=${val}`);
        } else {
          content += `\n${key}=${val}`;
        }
        process.env[key] = val;
      };

      setEnvKey("IMPACT_USER_ID", userId);
      setEnvKey("IMPACT_PASSWORD", password);
      setEnvKey("IMPACT_ACCOUNT_ID", accountId);
      if (exhibitorAccountId) setEnvKey("IMPACT_EXHIBITOR_ACCOUNT_ID", exhibitorAccountId);
      if (theaterId) setEnvKey("IMPACT_THEATER_ID", theaterId);
      if (offlineUrl) setEnvKey("IMPACT_OFFLINE_URL", offlineUrl);
      if (onlineUrl) setEnvKey("IMPACT_ONLINE_URL", onlineUrl);

      await fs.writeFile(envPath, content, "utf-8");
      clearCachedImpactToken();

      // Test auth right away
      let authResult: { statusId: number; statusMessage: string; tokenReceived: boolean } | null = null;
      try {
        const auth = await authenticateImpact();
        authResult = {
          statusId: auth.StatusID,
          statusMessage: auth.StatusMessage,
          tokenReceived: Boolean(auth.Token),
        };
      } catch (authErr) {
        console.warn("[Impact Auth Test Error]", authErr);
      }

      return NextResponse.json({
        success: true,
        message: "Impact Credentials सुरक्षित सेव हो गए!",
        auth: authResult,
      });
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
      };

      if (cfg.isOnlineConfigured) {
        const auth = await authenticateImpact();
        results.auth = {
          statusId: auth.StatusID,
          statusMessage: auth.StatusMessage,
          tokenReceived: Boolean(auth.Token),
        };

        try {
          const todayIso = `${new Date().toISOString().split("T")[0]}T00:00:00`;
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
            const blocked = await getShowWiseBlockedSeats({
              showkey: firstShow.Showkey,
              showTimeIso: buildImpactShowDateTime(datePart, timePart),
              theaterId: firstShow.TheaterID || targetTheater,
            }).catch(() => []);
            results.sampleBlockedSeatsCount = blocked.length;
            results.sampleBlockedSeats = blocked.slice(0, 5);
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
