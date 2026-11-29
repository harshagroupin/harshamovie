"use client";

import { useEffect, useState } from "react";
import {
  RefreshCw,
  CheckCircle2,
  XCircle,
  Server,
  ShieldCheck,
  Loader2,
  Film,
  Monitor,
  Clock,
  Globe,
  Download,
  CheckSquare,
  Square,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageTransition } from "@/components/shared/page-transition";
import { formatDate, formatTime, formatCurrency } from "@/lib/utils";
import { toast } from "sonner";

interface ConfigStatus {
  configured: boolean;
  onlineConfigured: boolean;
  userIdSet: boolean;
  passwordSet: boolean;
  accountIdSet?: boolean;
  exhibitorAccountIdSet?: boolean;
  theaterIdSet?: boolean;
  userIdValue?: string;
  accountIdValue?: string;
  exhibitorAccountIdValue?: string;
  theaterIdValue?: string;
  offlineUrl?: string;
  onlineUrl?: string;
  currentSiteMovies: Array<{
    id: string;
    title: string;
    slug: string;
    language: string;
    rating: string;
    release_date: string;
    is_active: boolean;
  }>;
  currentSiteShowtimesCount: number;
}

interface PreviewShow {
  showkey: number;
  screenId: number;
  screenName: string;
  theaterId: string;
  showDate: string;
  showTime: string;
  showType: string;
  rates: Array<{
    rateId: number;
    classId: number;
    className: string;
    price: number;
  }>;
}

interface PreviewMovie {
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
  shows: PreviewShow[];
}

interface SyncSummary {
  theaters: number;
  screens: number;
  classes: number;
  layoutsSynced: number;
  moviesSynced: number;
  showtimesSynced: number;
  newMovieSlugs: string[];
}

export default function AdminImpactSyncPage() {
  const [status, setStatus] = useState<ConfigStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [fetchingPreview, setFetchingPreview] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [daysAhead, setDaysAhead] = useState(7);
  const [userIdInput, setUserIdInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [accountIdInput, setAccountIdInput] = useState("");
  const [exhibitorAccountIdInput, setExhibitorAccountIdInput] = useState("");
  const [offlineUrlInput, setOfflineUrlInput] = useState("");
  const [onlineUrlInput, setOnlineUrlInput] = useState("");
  const [savingCredentials, setSavingCredentials] = useState(false);

  const [previewMovies, setPreviewMovies] = useState<PreviewMovie[]>([]);
  const [layoutsCount, setLayoutsCount] = useState(0);
  const [selectedMovieIds, setSelectedMovieIds] = useState<number[]>([]);
  const [selectedShowkeys, setSelectedShowkeys] = useState<number[]>([]);
  const [syncLayouts, setSyncLayouts] = useState(true);

  const [testResult, setTestResult] = useState<Record<string, unknown> | null>(null);
  const [syncSummary, setSyncSummary] = useState<SyncSummary | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/impact/sync");
      const data = await res.json();
      if (res.ok) {
        setStatus(data);
        if (data.userIdValue) setUserIdInput(data.userIdValue);
        if (data.accountIdValue) setAccountIdInput(data.accountIdValue);
        if (data.exhibitorAccountIdValue || data.theaterIdValue) {
          setExhibitorAccountIdInput(data.theaterIdValue || data.exhibitorAccountIdValue);
        }
        if (data.offlineUrl) setOfflineUrlInput(data.offlineUrl);
        if (data.onlineUrl) setOnlineUrlInput(data.onlineUrl);
      }
    } catch {
      toast.error("Failed to check Impact API status");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCredentials = async () => {
    if (!userIdInput.trim() || !passwordInput.trim()) {
      toast.error("कृपया User ID और Password दोनों डालें");
      return;
    }
    setSavingCredentials(true);
    try {
      const res = await fetch("/api/impact/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_credentials",
          userId: userIdInput.trim(),
          password: passwordInput.trim(),
          accountId: accountIdInput.trim() || passwordInput.trim(),
          exhibitorAccountId: exhibitorAccountIdInput.trim(),
          theaterId: exhibitorAccountIdInput.trim(),
          offlineUrl: offlineUrlInput.trim(),
          onlineUrl: onlineUrlInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save credentials");
      toast.success(data.message || "Impact credentials saved!");
      await loadStatus();
      if (data.auth?.tokenReceived) {
        toast.success("Impact API Authenticated Successfully!");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save credentials");
    } finally {
      setSavingCredentials(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/impact/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Connection test failed");
      setTestResult(data);
      toast.success("Impact Web Service connection verified!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Test failed");
    } finally {
      setTesting(false);
    }
  };

  // Step 1: Fetch preview of all available Movies, Showtimes & Prices from Impact POS
  const handleFetchPreview = async () => {
    setFetchingPreview(true);
    setPreviewMovies([]);
    try {
      const res = await fetch("/api/impact/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "preview", daysAhead }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not fetch movies from Impact POS");

      const movies: PreviewMovie[] = data.preview?.movies || [];
      setPreviewMovies(movies);
      setLayoutsCount(data.preview?.layoutsCount || 0);
      // Pre-select nothing by default? Or pre-select all so admin can uncheck — let's pre-select all and let admin toggle!
      setSelectedMovieIds(movies.map((m) => m.impactMovieId));
      setSelectedShowkeys(movies.flatMap((m) => m.shows.map((s) => s.showkey)));
      toast.success(`Fetched ${movies.length} movies from Impact POS. Select which ones to sync!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to fetch Impact catalog");
    } finally {
      setFetchingPreview(false);
    }
  };

  const toggleMovie = (movie: PreviewMovie) => {
    const isSelected = selectedMovieIds.includes(movie.impactMovieId);
    const movieShowkeys = movie.shows.map((s) => s.showkey);
    if (isSelected) {
      setSelectedMovieIds((prev) => prev.filter((id) => id !== movie.impactMovieId));
      setSelectedShowkeys((prev) => prev.filter((sk) => !movieShowkeys.includes(sk)));
    } else {
      setSelectedMovieIds((prev) => [...prev, movie.impactMovieId]);
      setSelectedShowkeys((prev) => Array.from(new Set([...prev, ...movieShowkeys])));
    }
  };

  const toggleShowkey = (movieId: number, showkey: number) => {
    setSelectedShowkeys((prev) => {
      const next = prev.includes(showkey)
        ? prev.filter((k) => k !== showkey)
        : [...prev, showkey];
      if (!selectedMovieIds.includes(movieId) && next.includes(showkey)) {
        setSelectedMovieIds((m) => [...m, movieId]);
      }
      return next;
    });
  };

  // Step 2: Manually Sync ONLY Selected Movies & Showtimes
  const handleSyncSelected = async () => {
    if (previewMovies.length > 0 && selectedMovieIds.length === 0 && !syncLayouts) {
      toast.error("Please select at least one movie or layout to sync.");
      return;
    }

    setSyncing(true);
    setSyncSummary(null);
    try {
      const res = await fetch("/api/impact/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync",
          daysAhead,
          selectedMovieIds: previewMovies.length > 0 ? selectedMovieIds : undefined,
          selectedShowkeys: previewMovies.length > 0 ? selectedShowkeys : undefined,
          syncLayouts,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");
      setSyncSummary(data.summary);
      toast.success(
        `Synced ${data.summary.moviesSynced} movies & ${data.summary.showtimesSynced} showtimes to your site!`
      );
      loadStatus();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <PageTransition>
      <div className="space-y-6 max-w-5xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-[#0F1117] tracking-tight">
              Impact Ticketing POS Sync (Manual &amp; Selective)
            </h1>
            <p className="text-sm text-[#6B7280] mt-0.5">
              Fetch movies, showtimes, seat layouts &amp; rates from Impact POS — choose exactly which movies to publish!
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={handleTest}
              disabled={testing || !status?.configured}
              className="rounded-xl font-bold gap-2"
            >
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4 text-[#16A34A]" />}
              Test Connection
            </Button>
            <Button
              onClick={handleFetchPreview}
              disabled={fetchingPreview || !status?.configured}
              className="rounded-xl bg-[#0B70D5] hover:bg-[#095EB5] text-white font-bold gap-2"
            >
              {fetchingPreview ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Fetch Movies from Impact
            </Button>
          </div>
        </div>

        {/* Credentials Status & Direct Setup */}
        <Card className="bg-white border-[#E5E7EB]">
          <CardHeader>
            <CardTitle className="text-base flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#0B70D5]" />
                Impact API Credentials
              </span>
              {status?.configured && (
                <span className="text-xs font-semibold px-2.5 py-1 bg-[#F0FDF4] text-[#15803D] rounded-full flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <div className="py-6 text-center text-sm text-[#6B7280]">Checking configuration…</div>
            ) : status ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  {[
                    { label: "IMPACT_USER_ID", ok: status.userIdSet },
                    { label: "IMPACT_ACCOUNT_ID", ok: Boolean(status.accountIdSet) },
                    { label: "EXHIBITOR / THEATER ID", ok: Boolean(status.exhibitorAccountIdSet || status.theaterIdSet) },
                    { label: "Impact POS Ready", ok: status.configured && status.passwordSet },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-mono font-bold ${
                        item.ok
                          ? "bg-[#F0FDF4] border-[#16A34A]/25 text-[#15803D]"
                          : "bg-[#FEF2F2] border-[#EF4444]/25 text-[#B91C1C]"
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                      {item.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                    </div>
                  ))}
                </div>

                {/* Direct Credentials Input Form */}
                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                  <div className="text-xs font-semibold text-[#1E293B]">
                    {status.configured ? "Impact क्रेडेंशियल्स अपडेट करें:" : "अपनी Impact IDs और Password डालें:"}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                        Impact User ID (Token Auth)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. filmyticket"
                        value={userIdInput}
                        onChange={(e) => setUserIdInput(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-xl outline-none focus:border-[#0B70D5] text-[#0F172A]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                        Impact Password
                      </label>
                      <input
                        type="password"
                        placeholder="अपना Password डालें"
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-xl outline-none focus:border-[#0B70D5] text-[#0F172A]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                        Account ID (Data Sync)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 132100770184"
                        value={accountIdInput}
                        onChange={(e) => setAccountIdInput(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-xl outline-none focus:border-[#0B70D5] text-[#0F172A]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                        Exhibitor / Theater ID (Cinema)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 042100510475"
                        value={exhibitorAccountIdInput}
                        onChange={(e) => setExhibitorAccountIdInput(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-xl outline-none focus:border-[#0B70D5] text-[#0F172A]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                        Offline Service URL
                      </label>
                      <input
                        type="text"
                        placeholder="http://.../service.svc"
                        value={offlineUrlInput}
                        onChange={(e) => setOfflineUrlInput(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#CBD5E1] rounded-xl outline-none focus:border-[#0B70D5] text-[#0F172A]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                        Online Service URL
                      </label>
                      <input
                        type="text"
                        placeholder="http://.../Service.svc"
                        value={onlineUrlInput}
                        onChange={(e) => setOnlineUrlInput(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#CBD5E1] rounded-xl outline-none focus:border-[#0B70D5] text-[#0F172A]"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-[#64748B]">
                      User ID token ke liye, Account ID data ke liye, aur Exhibitor ID theatre ke liye use hoti hai.
                    </span>
                    <Button
                      onClick={handleSaveCredentials}
                      disabled={savingCredentials || !userIdInput.trim() || !passwordInput.trim()}
                      className="bg-[#0B70D5] hover:bg-[#095EB5] text-white font-bold rounded-xl text-xs px-4 py-2 h-auto"
                    >
                      {savingCredentials && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                      Save &amp; Connect
                    </Button>
                  </div>
                </div>

                {!status.configured && (
                  <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#F59E0B]/30 text-xs text-[#92400E] leading-relaxed">
                    <strong>नोट:</strong> बस अपनी Impact <strong>User ID</strong> और <strong>Password</strong> ऊपर डालकर <strong>&ldquo;Save &amp; Connect&rdquo;</strong> दबाएँ। कनेक्ट होते ही ऊपर <strong>&ldquo;Fetch Movies from Impact&rdquo;</strong> बटन चालू हो जाएगा!
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-[#6B7280]">
                    Fetch window for Impact shows:
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[3, 7, 14].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDaysAhead(d)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          daysAhead === d
                            ? "bg-[#131316] text-white border-[#131316]"
                            : "bg-white text-[#545459] border-[#E5E7EB]"
                        }`}
                      >
                        Next {d} Days
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : null}
          </CardContent>
        </Card>

        {/* Selective Movie & Showtime Picker (Appears after clicking Fetch Movies from Impact) */}
        {previewMovies.length > 0 && (
          <Card className="bg-white border-[#0B70D5]/30 shadow-sm">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F0F0F2]">
              <div>
                <CardTitle className="text-base text-[#131316]">
                  Select Movies &amp; Showtimes to Publish ({selectedMovieIds.length}/{previewMovies.length} movies selected)
                </CardTitle>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Only the checked movies &amp; showtimes below will be synced to your website.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#374151] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncLayouts}
                    onChange={(e) => setSyncLayouts(e.target.checked)}
                  />
                  Sync Screen Layouts ({layoutsCount})
                </label>
                <Button
                  onClick={handleSyncSelected}
                  disabled={syncing}
                  className="rounded-xl bg-[#131316] hover:bg-black text-white font-bold gap-2"
                >
                  {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  Sync Selected ({selectedShowkeys.length} Shows)
                </Button>
              </div>
            </CardHeader>

            <CardContent className="divide-y divide-[#F0F0F2] pt-2">
              {previewMovies.map((movie) => {
                const checked = selectedMovieIds.includes(movie.impactMovieId);
                return (
                  <div key={movie.impactMovieId} className="py-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleMovie(movie)}
                        className="flex items-start gap-3 text-left bg-transparent border-0 cursor-pointer p-0"
                      >
                        {checked ? (
                          <CheckSquare className="w-5 h-5 text-[#0B70D5] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-5 h-5 text-[#9CA3AF] shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-[#111827]">{movie.title}</span>
                            <span className="px-2 py-0.5 rounded bg-[#F3F4F6] text-[10px] font-bold text-[#374151]">
                              {movie.language} • {movie.certificate} • {movie.movieType}
                            </span>
                            {movie.alreadyInDb && (
                              <span className="px-2 py-0.5 rounded bg-[#E2F1FE] text-[10px] font-bold text-[#0B70D5]">
                                Already on Site (Will Update)
                              </span>
                            )}
                          </div>
                          {(movie.starcast || movie.director) && (
                            <p className="text-xs text-[#6B7280] mt-1">
                              {movie.starcast ? `Cast: ${movie.starcast}` : ""}
                              {movie.director ? ` • Dir: ${movie.director}` : ""}
                            </p>
                          )}
                        </div>
                      </button>
                      <span className="text-xs font-bold text-[#6B7280] shrink-0">
                        {movie.showCount} shows
                      </span>
                    </div>

                    {/* Individual Showtimes + Exact Prices */}
                    <div className="pl-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {movie.shows.map((st) => {
                        const stChecked = selectedShowkeys.includes(st.showkey);
                        return (
                          <button
                            key={st.showkey}
                            type="button"
                            onClick={() => toggleShowkey(movie.impactMovieId, st.showkey)}
                            className={`text-left p-2.5 rounded-xl border text-xs transition-all cursor-pointer ${
                              stChecked
                                ? "bg-[#E2F1FE]/50 border-[#0B70D5] text-[#111827]"
                                : "bg-[#F9FAFB] border-[#E5E7EB] text-[#6B7280]"
                            }`}
                          >
                            <div className="flex items-center justify-between font-bold">
                              <span>
                                {formatDate(st.showDate)} • {formatTime(st.showTime)}
                              </span>
                              <span className="text-[10px] text-[#0B70D5]">{st.screenName}</span>
                            </div>
                            {st.rates.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mt-1.5">
                                {st.rates.map((r) => (
                                  <span
                                    key={`${st.showkey}-${r.classId}`}
                                    className="px-1.5 py-0.5 rounded bg-white border border-[#E5E7EB] text-[10px] font-semibold"
                                  >
                                    {r.className}: {formatCurrency(r.price)}
                                  </span>
                                ))}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        {/* Sync Summary */}
        {syncSummary && (
          <Card className="bg-white border-[#16A34A]/30">
            <CardHeader>
              <CardTitle className="text-base text-[#15803D] flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5" /> Selected Items Published Successfully
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { icon: Monitor, label: "Screens", val: syncSummary.screens },
                  { icon: Server, label: "Layouts", val: syncSummary.layoutsSynced },
                  { icon: Film, label: "Movies Synced", val: syncSummary.moviesSynced },
                  { icon: Clock, label: "Showtimes Synced", val: syncSummary.showtimesSynced },
                ].map((s) => {
                  const Icon = s.icon;
                  return (
                    <div key={s.label} className="p-3.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
                      <Icon className="w-4 h-4 text-[#0B70D5] mb-1.5" />
                      <p className="text-2xl font-black text-[#111827]">{s.val}</p>
                      <p className="text-xs text-[#6B7280] font-semibold">{s.label}</p>
                    </div>
                  );
                })}
              </div>

              {syncSummary.newMovieSlugs.length > 0 && (
                <div className="p-3 rounded-xl bg-[#F0FDF4] border border-[#16A34A]/20 text-xs text-[#166534] flex items-start gap-2">
                  <Globe className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Auto-Submitted to Search Engines:</strong>{" "}
                    {syncSummary.newMovieSlugs.map((s) => `/movie/${s}`).join(", ")}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Currently Published Movies on Website */}
        {status && status.currentSiteMovies.length > 0 && (
          <Card className="bg-white border-[#E5E7EB]">
            <CardHeader>
              <CardTitle className="text-base flex items-center justify-between">
                <span>Currently Live on Your Website ({status.currentSiteMovies.length} Movies)</span>
                <span className="text-xs font-semibold text-[#0B70D5]">
                  {status.currentSiteShowtimesCount} upcoming showtimes
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {status.currentSiteMovies.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#111827] truncate">{m.title}</p>
                      <p className="text-xs text-[#6B7280]">
                        {m.language} • {m.rating}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        m.is_active ? "bg-[#DCFCE7] text-[#15803D]" : "bg-[#F3F4F6] text-[#6B7280]"
                      }`}
                    >
                      {m.is_active ? "Live" : "Hidden"}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {testResult && (
          <Card className="bg-white border-[#E5E7EB]">
            <CardHeader>
              <CardTitle className="text-base">Connection Diagnostics</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="text-xs bg-[#0F1117] text-[#E5E7EB] p-4 rounded-xl overflow-x-auto max-h-80">
                {JSON.stringify(testResult, null, 2)}
              </pre>
            </CardContent>
          </Card>
        )}
      </div>
    </PageTransition>
  );
}
