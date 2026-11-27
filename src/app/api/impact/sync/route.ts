import { NextRequest, NextResponse } from "next/server";
import { verifyAdmin, createAdminClient } from "@/lib/supabase/admin";
import {
  authenticateImpact,
  getImpactConfig,
  getTheaterDetails,
  getTheaterScreenDetails,
} from "@/lib/impact/soap-client";
import {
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
      userIdValue: cfg.userId || "",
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
    };

    const action = body.action || "sync";
    const daysAhead = Math.min(14, Math.max(1, Number(body.daysAhead) || 7));

    // Save Impact credentials directly from Admin UI
    if (action === "save_credentials") {
      const userId = (body.userId || "").trim();
      const password = (body.password || "").trim();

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

      if (/^IMPACT_USER_ID=/m.test(content)) {
        content = content.replace(/^IMPACT_USER_ID=.*/m, `IMPACT_USER_ID=${userId}`);
      } else {
        content += `\nIMPACT_USER_ID=${userId}`;
      }

      if (/^IMPACT_PASSWORD=/m.test(content)) {
        content = content.replace(/^IMPACT_PASSWORD=.*/m, `IMPACT_PASSWORD=${password}`);
      } else {
        content += `\nIMPACT_PASSWORD=${password}`;
      }

      // Ensure no leftover account/theater IDs
      content = content.replace(/^IMPACT_ACCOUNT_ID=.*\r?\n?/m, "");
      content = content.replace(/^IMPACT_EXHIBITOR_ACCOUNT_ID=.*\r?\n?/m, "");
      content = content.replace(/^IMPACT_THEATER_ID=.*\r?\n?/m, "");

      await fs.writeFile(envPath, content, "utf-8");
      process.env.IMPACT_USER_ID = userId;
      process.env.IMPACT_PASSWORD = password;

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
        message: "Impact User ID और Password सुरक्षित सेव हो गए!",
        auth: authResult,
      });
    }

    if (action === "test") {
      const cfg = getImpactConfig();
      const results: Record<string, unknown> = {
        onlineConfigured: cfg.isOnlineConfigured,
      };

      if (cfg.isOnlineConfigured) {
        const auth = await authenticateImpact();
        results.auth = {
          statusId: auth.StatusID,
          statusMessage: auth.StatusMessage,
          tokenReceived: Boolean(auth.Token),
        };

        try {
          const [theaters, screens] = await Promise.all([
            getTheaterDetails(),
            getTheaterScreenDetails(),
          ]);
          results.theaters = theaters;
          results.screens = screens;
        } catch {
          // Non-fatal if offline endpoints require further authorization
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
