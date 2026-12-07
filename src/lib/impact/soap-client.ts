/**
 * Dusane Infotech / Impact Exchange WCF SOAP 1.1 Client
 * Supports both IOfflineDataService and IOnlineDataService
 */

import { XMLParser } from "fast-xml-parser";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  ImpactAuthResponse,
  ImpactBlankScreenLayout,
  ImpactBlockedSeat,
  ImpactBlockTicketsResponse,
  ImpactBookingConfirmationResponse,
  ImpactCancelResponse,
  ImpactConcessionItem,
  ImpactMovie,
  ImpactRefundResponse,
  ImpactReleaseTicketsResponse,
  ImpactShowRate,
  ImpactShowSession,
  ImpactTheater,
  ImpactTheaterClass,
  ImpactTheaterScreen,
  ImpactTheaterScreenClass,
  ImpactTheaterShow,
  ImpactTheaterShowWebQuota,
} from "./types";
import { IMPACT_STATUS_CODES } from "./types";

const DEFAULT_OFFLINE_URL =
  "http://cloudtestsyncticketduniyawebservice.impactexchange.com/service.svc";
const DEFAULT_ONLINE_URL =
  "http://cloudtestticketduniyawebservice.impactexchange.com/Service.svc";

const SOAP_TIMEOUT_MS = 25_000;
const PROXY_SOAP_TIMEOUT_MS = 28_000;

const xmlParser = new XMLParser({
  ignoreAttributes: true,
  removeNSPrefix: true,
  parseTagValue: false, // Keep exact string values so IDs / leading zeros aren't mangled
  trimValues: true,
});

function cleanEnv(val?: string): string {
  return (val || "").trim().replace(/^['"]+|['"]+$/g, "").trim();
}

function resolveProxyEndpoint(rawUrl: string): string {
  const trimmed = rawUrl.replace(/\/+$/, "");
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (!parsed.pathname || parsed.pathname === "/") {
      parsed.pathname = "/soap";
    }
    return parsed.toString();
  } catch {
    return `${trimmed}/soap`;
  }
}

export function getImpactConfig() {
  const offlineUrl = cleanEnv(process.env.IMPACT_OFFLINE_URL) || DEFAULT_OFFLINE_URL;
  const onlineUrl = cleanEnv(process.env.IMPACT_ONLINE_URL) || DEFAULT_ONLINE_URL;
  const proxyUrl = cleanEnv(process.env.IMPACT_PROXY_URL);
  const proxySecret = cleanEnv(process.env.IMPACT_PROXY_SECRET);
  const userId = cleanEnv(process.env.IMPACT_USER_ID);
  const password = cleanEnv(process.env.IMPACT_PASSWORD);
  // AccountID is used by Offline data calls (often matches Password/Account code); Theater/Exhibitor ID scopes shows & rates
  const accountId = cleanEnv(process.env.IMPACT_ACCOUNT_ID) || password || userId;
  const theaterId =
    cleanEnv(process.env.IMPACT_THEATER_ID) ||
    cleanEnv(process.env.IMPACT_EXHIBITOR_ACCOUNT_ID);
  const exhibitorAccountId =
    cleanEnv(process.env.IMPACT_EXHIBITOR_ACCOUNT_ID) || theaterId || accountId;

  const isConfigured = Boolean(userId && password);

  return {
    offlineUrl,
    onlineUrl,
    proxyUrl,
    proxySecret,
    isProxyEnabled: Boolean(proxyUrl),
    accountId,
    exhibitorAccountId,
    theaterId,
    userId,
    password,
    isOfflineConfigured: isConfigured,
    isOnlineConfigured: isConfigured,
    isFullyConfigured: isConfigured,
  };
}

function escapeXml(value: string | number | boolean): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildSoapEnvelope(
  operation: string,
  url: string,
  soapAction: string,
  params: Record<string, string | number | boolean | undefined>
): string {
  const paramXml = Object.entries(params)
    .filter(([, val]) => val !== undefined && val !== null)
    .map(([key, val]) => `<${key}>${escapeXml(val!)}</${key}>`)
    .join("");

  return `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:a="http://www.w3.org/2005/08/addressing">
  <s:Header>
    <a:Action s:mustUnderstand="1">${soapAction}</a:Action>
    <a:To s:mustUnderstand="1">${url}</a:To>
  </s:Header>
  <s:Body>
    <${operation} xmlns="http://tempuri.org/">${paramXml}</${operation}>
  </s:Body>
</s:Envelope>`;
}

function toArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null || val === "") return [];
  return Array.isArray(val) ? val : [val];
}

function toInt(val: unknown, fallback = 0): number {
  const n = parseInt(String(val ?? ""), 10);
  return Number.isNaN(n) ? fallback : n;
}

function toFloat(val: unknown, fallback = 0): number {
  const n = parseFloat(String(val ?? ""));
  return Number.isNaN(n) ? fallback : n;
}

function toStr(val: unknown): string {
  if (val === undefined || val === null) return "";
  return String(val).trim();
}

/**
 * Unwrap WCF array containers like { Theater: [...] } or direct array
 */
function unwrapWcfList(resultNode: unknown): Record<string, unknown>[] {
  if (!resultNode || typeof resultNode !== "object") return [];
  if (Array.isArray(resultNode)) return resultNode as Record<string, unknown>[];

  const obj = resultNode as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length === 0) return [];
  // WCF wraps arrays inside a single child element named after the DataContract class
  if (keys.length === 1) {
    const inner = obj[keys[0]];
    if (Array.isArray(inner)) return inner as Record<string, unknown>[];
    if (inner && typeof inner === "object") return [inner as Record<string, unknown>];
    return [];
  }
  return [obj];
}

async function callSoapOperation(params: {
  url: string;
  interfaceName: "IOfflineDataService" | "IOnlineDataService";
  operation: string;
  payload: Record<string, string | number | boolean | undefined>;
}): Promise<unknown> {
  const { url, interfaceName, operation, payload } = params;
  const soapAction = `http://tempuri.org/${interfaceName}/${operation}`;
  const body = buildSoapEnvelope(operation, url, soapAction, payload);
  const cfg = getImpactConfig();
  const proxyEndpoint = resolveProxyEndpoint(cfg.proxyUrl);
  const timeoutMs = proxyEndpoint ? PROXY_SOAP_TIMEOUT_MS : SOAP_TIMEOUT_MS;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = proxyEndpoint
      ? await fetch(proxyEndpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(cfg.proxySecret ? { "x-proxy-secret": cfg.proxySecret } : {}),
          },
          body: JSON.stringify({
            targetUrl: url,
            soapAction,
            xml: body,
          }),
          cache: "no-store",
          signal: controller.signal,
        })
      : await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": `application/soap+xml; charset=utf-8; action="${soapAction}"`,
          },
          body,
          cache: "no-store",
          signal: controller.signal,
        });

    const text = await response.text();

    if (!response.ok) {
      throw new Error(
        `Impact SOAP HTTP ${response.status} on ${operation}: ${text.slice(0, 300)}`
      );
    }

    const parsed = xmlParser.parse(text);
    const soapBody = parsed?.Envelope?.Body || parsed?.Body;

    if (!soapBody) {
      throw new Error(`Invalid SOAP response for ${operation}`);
    }

    if (soapBody.Fault) {
      const faultMsg =
        soapBody.Fault.faultstring ||
        soapBody.Fault.Reason?.Text ||
        soapBody.Fault.Text ||
        JSON.stringify(soapBody.Fault);
      throw new Error(`Impact SOAP Fault on ${operation}: ${faultMsg}`);
    }

    const responseKey = `${operation}Response`;
    const resultKey = `${operation}Result`;
    const opResponse = soapBody[responseKey] ?? soapBody;
    if (!opResponse) return null;

    return opResponse[resultKey] ?? opResponse;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        `Impact ${operation} timed out after ${timeoutMs / 1000}s (${url}) — cinema POS may be offline or unreachable.`
      );
    }
    if (err instanceof Error) {
      const cause = (err as Error & { cause?: { code?: string; message?: string } }).cause;
      if (cause && (cause.code || cause.message)) {
        throw new Error(
          `Impact ${operation} connection failed (${url}): ${cause.code || cause.message}`
        );
      }
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

// ─── 24-Hour Token Cache (In-Memory + Supabase DB) ─────────────

let memoryToken: { token: string; expiresAt: number } | null = null;

export function clearCachedImpactToken() {
  memoryToken = null;
}

export async function authenticateImpact(): Promise<ImpactAuthResponse> {
  const cfg = getImpactConfig();
  if (!cfg.isOnlineConfigured) {
    throw new Error(
      "Impact Online API credentials (IMPACT_USER_ID / IMPACT_PASSWORD) are not configured."
    );
  }

  const raw = (await callSoapOperation({
    url: cfg.onlineUrl,
    interfaceName: "IOnlineDataService",
    operation: "Authentication",
    payload: {
      UserID: cfg.userId,
      Password: cfg.password,
    },
  })) as Record<string, unknown> | null;

  const statusId = toInt(raw?.StatusID ?? raw?.statusID, 0);
  const statusMessage = toStr(raw?.StatusMessage ?? raw?.statusMessage);
  const token = toStr(raw?.Token ?? raw?.token) || null;

  if (token) {
    // PDF Page 9: Token is valid for 24 hrs; cache for 23 hrs for safety margin
    const expiresAtMs = Date.now() + 23 * 60 * 60 * 1000;
    memoryToken = { token, expiresAt: expiresAtMs };

    try {
      const supabase = createAdminClient();
      await supabase.from("impact_token_cache").upsert({
        id: "default",
        token,
        expires_at: new Date(expiresAtMs).toISOString(),
        updated_at: new Date().toISOString(),
      });
    } catch {
      // Table may not exist before migration; in-memory cache still works
    }
  }

  return {
    StatusID: statusId,
    StatusMessage: statusMessage,
    Token: token,
  };
}

export async function getValidImpactToken(forceRefresh = false): Promise<string> {
  const now = Date.now();

  if (!forceRefresh && memoryToken && memoryToken.expiresAt > now + 60_000) {
    return memoryToken.token;
  }

  if (!forceRefresh) {
    try {
      const supabase = createAdminClient();
      const { data } = await supabase
        .from("impact_token_cache")
        .select("token, expires_at")
        .eq("id", "default")
        .maybeSingle();

      if (data?.token && data?.expires_at) {
        const expMs = new Date(data.expires_at).getTime();
        if (expMs > now + 60_000) {
          memoryToken = { token: data.token, expiresAt: expMs };
          return data.token;
        }
      }
    } catch {
      // Fallback to fresh auth
    }
  }

  const auth = await authenticateImpact();
  if (!auth.Token) {
    throw new Error(
      `Impact Authentication failed (Status ${auth.StatusID}): ${auth.StatusMessage || "No token returned"}`
    );
  }
  return auth.Token;
}

/**
 * Helper to execute an online call with automatic re-auth on Token Mismatch / Session Expired / Auth Fail
 */
async function withAutoTokenRetry<T>(
  fn: (token: string, isRetry: boolean) => Promise<{ statusId?: number; result: T }>
): Promise<T> {
  const token = await getValidImpactToken(false);
  const first = await fn(token, false);
  if (
    first.statusId === IMPACT_STATUS_CODES.TOKEN_MISMATCH ||
    first.statusId === IMPACT_STATUS_CODES.SESSION_EXPIRED ||
    first.statusId === IMPACT_STATUS_CODES.AUTH_FAIL
  ) {
    clearCachedImpactToken();
    const freshToken = await getValidImpactToken(true);
    const second = await fn(freshToken, true);
    return second.result;
  }
  return first.result;
}

// ─── Offline Data Service Methods ──────────────────────────────

export async function getTheaterDetails(
  accountId?: string
): Promise<ImpactTheater[]> {
  const cfg = getImpactConfig();
  const raw = await callSoapOperation({
    url: cfg.offlineUrl,
    interfaceName: "IOfflineDataService",
    operation: "GetTheaterDetails",
    payload: { AccountID: accountId || cfg.accountId },
  });

  return unwrapWcfList(raw).map((r) => ({
    TheaterID: toStr(r.TheaterID),
    TheaterName: toStr(r.TheaterName),
    Address: toStr(r.Address),
    City: toStr(r.City),
    Phone: toStr(r.Phone),
    EMail: toStr(r.EMail),
  }));
}

export async function getTheaterScreenDetails(
  accountId?: string
): Promise<ImpactTheaterScreen[]> {
  const cfg = getImpactConfig();
  const raw = await callSoapOperation({
    url: cfg.offlineUrl,
    interfaceName: "IOfflineDataService",
    operation: "GetTheaterScreenDetails",
    payload: { AccountID: accountId || cfg.accountId },
  });

  return unwrapWcfList(raw).map((r) => ({
    ScreenID: toInt(r.ScreenID),
    ScreenName: toStr(r.ScreenName),
    TheaterID: toStr(r.TheaterID),
  }));
}

export async function getTheaterClassDetails(
  accountId?: string
): Promise<ImpactTheaterClass[]> {
  const cfg = getImpactConfig();
  const raw = await callSoapOperation({
    url: cfg.offlineUrl,
    interfaceName: "IOfflineDataService",
    operation: "GetTheaterClassDetails",
    payload: { AccountID: accountId || cfg.accountId },
  });

  return unwrapWcfList(raw).map((r) => ({
    ClassID: toInt(r.ClassID),
    ClassName: toStr(r.ClassName),
    TheaterID: toStr(r.TheaterID),
  }));
}

export async function getTheaterScreenClassDetails(
  accountId?: string
): Promise<ImpactTheaterScreenClass[]> {
  const cfg = getImpactConfig();
  const raw = await callSoapOperation({
    url: cfg.offlineUrl,
    interfaceName: "IOfflineDataService",
    operation: "GetTheaterScreenClassDetails",
    payload: { AccountID: accountId || cfg.accountId },
  });

  return unwrapWcfList(raw).map((r) => ({
    ScreenID: toInt(r.ScreenID),
    ClassID: toInt(r.ClassID),
    Capacity: toInt(r.Capacity),
    TheaterID: toStr(r.TheaterID),
  }));
}

export async function getShowSessionDetails(
  accountId?: string
): Promise<ImpactShowSession[]> {
  const cfg = getImpactConfig();
  const raw = await callSoapOperation({
    url: cfg.offlineUrl,
    interfaceName: "IOfflineDataService",
    operation: "GetShowSessionDetails",
    payload: { AccountID: accountId || cfg.accountId },
  });

  return unwrapWcfList(raw).map((r) => ({
    ShowSessionID: toInt(r.ShowSessionID),
    ShowSessionName: toStr(r.ShowSessionName),
  }));
}

export async function getBlankScreenLayout(
  accountId?: string,
  useV1 = true
): Promise<ImpactBlankScreenLayout[]> {
  const cfg = getImpactConfig();
  const operation = useV1 ? "GetBlankScreenLayout_v1" : "GetBlankScreenLayout";

  try {
    const raw = await callSoapOperation({
      url: cfg.offlineUrl,
      interfaceName: "IOfflineDataService",
      operation,
      payload: { AccountID: accountId || cfg.accountId },
    });

    return unwrapWcfList(raw).map((r) => ({
      ScreenID: toInt(r.ScreenID),
      ClassID: toInt(r.ClassID),
      RowsMatrix: toInt(r.RowsMatrix),
      ColMatrix: toInt(r.ColMatrix),
      SeatLayout: toStr(r.SeatLayout),
      TheaterID: toStr(r.TheaterID),
      GroupSeats: r.GroupSeats ? toStr(r.GroupSeats) : undefined,
      AccessibilitySeats: r.AccessibilitySeats ? toStr(r.AccessibilitySeats) : undefined,
    }));
  } catch (err) {
    if (useV1) {
      // Fallback to v0 if _v1 is unavailable on a specific server
      return getBlankScreenLayout(accountId, false);
    }
    throw err;
  }
}

export async function getMovieDetails(movieId: number): Promise<ImpactMovie | null> {
  const cfg = getImpactConfig();
  const raw = await callSoapOperation({
    url: cfg.offlineUrl,
    interfaceName: "IOfflineDataService",
    operation: "GetMovieDetails",
    payload: { MovieID: movieId },
  });

  // WSDL returns ArrayOfMovie (wrapped inside Movie node) or direct object
  const row =
    (raw && typeof raw === "object" && "MovieName" in raw
      ? (raw as Record<string, unknown>)
      : unwrapWcfList(raw)[0]) || null;

  if (!row || !row.MovieName) return null;

  return {
    MovieID: toInt(row.MovieID ?? row.MovieId, movieId),
    MovieName: toStr(row.MovieName),
    Starcast: toStr(row.Starcast),
    Director: toStr(row.Director),
    ReleaseDate: toStr(row.ReleaseDate),
    Language: toStr(row.Language) || "Hindi",
    Certificate: toStr(row.Certificate) || "UA",
    MovieType: toStr(row.MovieType) || "2D",
    MovieLength: toInt(row.MovieLength, 0) || undefined,
  };
}

function mapTheaterShows(raw: unknown): ImpactTheaterShow[] {
  return unwrapWcfList(raw).map((r) => ({
    Showkey: toInt(r.Showkey),
    ScreenID: toInt(r.ScreenID),
    MovieId: toInt(r.MovieId ?? r.MovieID),
    ShowDate: toStr(r.ShowDate),
    ShowStartTime: toStr(r.ShowStartTime),
    ShowSessionID: toInt(r.ShowSessionID),
    TheaterID: toStr(r.TheaterID),
    ShowType: toStr(r.ShowType),
  }));
}

export async function getTheaterShowDetails(
  accountId?: string
): Promise<ImpactTheaterShow[]> {
  const cfg = getImpactConfig();
  const raw = await callSoapOperation({
    url: cfg.offlineUrl,
    interfaceName: "IOfflineDataService",
    operation: "GetTheaterShowDetails",
    payload: { AccountID: accountId || cfg.accountId },
  });
  return mapTheaterShows(raw);
}

export async function getExhibitorTheatreShowDetails(
  showDateIso: string,
  accountId?: string,
  exhibitorAccountId?: string
): Promise<ImpactTheaterShow[]> {
  const cfg = getImpactConfig();
  // Live WSDL spelling is "GetExhibitorTheaterShowDetails" (American spelling)
  const raw = await callSoapOperation({
    url: cfg.offlineUrl,
    interfaceName: "IOfflineDataService",
    operation: "GetExhibitorTheaterShowDetails",
    payload: {
      AccountID: accountId || cfg.accountId,
      ExhibitorAccountID: exhibitorAccountId || cfg.exhibitorAccountId,
      Showkey_Date: showDateIso,
    },
  });

  return mapTheaterShows(raw);
}

export async function getShowRatesDetails(
  accountId?: string
): Promise<ImpactShowRate[]> {
  const cfg = getImpactConfig();
  const raw = await callSoapOperation({
    url: cfg.offlineUrl,
    interfaceName: "IOfflineDataService",
    operation: "GetShowRatesDetails",
    payload: { AccountID: accountId || cfg.accountId },
  });

  return unwrapWcfList(raw).map((r) => ({
    RateID: toInt(r.RateID),
    Showkey: toInt(r.Showkey),
    ClassID: toInt(r.ClassID),
    Price: toFloat(r.Price),
    TheaterID: toStr(r.TheaterID),
  }));
}

export async function getExhibitorShowRatesDetails(
  showDateIso: string,
  accountId?: string,
  exhibitorAccountId?: string
): Promise<ImpactShowRate[]> {
  const cfg = getImpactConfig();
  const raw = await callSoapOperation({
    url: cfg.offlineUrl,
    interfaceName: "IOfflineDataService",
    operation: "GetExhibitorShowRatesDetails",
    payload: {
      AccountID: accountId || cfg.accountId,
      ExhibitorAccountID: exhibitorAccountId || cfg.exhibitorAccountId,
      Showkey_Date: showDateIso,
    },
  });

  return unwrapWcfList(raw).map((r) => ({
    RateID: toInt(r.RateID),
    Showkey: toInt(r.Showkey),
    ClassID: toInt(r.ClassID),
    Price: toFloat(r.Price),
    TheaterID: toStr(r.TheaterID),
  }));
}

export async function getTheaterShowWebQuota(
  showDateIso: string,
  accountId?: string,
  exhibitorAccountId?: string
): Promise<ImpactTheaterShowWebQuota[]> {
  const cfg = getImpactConfig();
  const raw = await callSoapOperation({
    url: cfg.offlineUrl,
    interfaceName: "IOfflineDataService",
    operation: "GetTheaterShowWebQuota",
    payload: {
      AccountID: accountId || cfg.accountId,
      ExhibitorAccountID: exhibitorAccountId || cfg.exhibitorAccountId,
      Showkey_Date: showDateIso,
    },
  });

  return unwrapWcfList(raw).map((r) => {
    // Live WCF WSDL defines child element as <TheaterClass>, while PDF doc called it <TheaterClassWebQuota>
    const classQuotas = unwrapWcfList(r.TheaterClass ?? r.TheaterClassWebQuota).map((cq) => {
      const rawTags = cq.SeatTag as Record<string, unknown> | string[] | string | undefined;
      let tags: string[] = [];
      if (Array.isArray(rawTags)) {
        tags = rawTags.map((t) => toStr(t)).filter(Boolean);
      } else if (typeof rawTags === "string") {
        tags = rawTags.split(",").map((s) => s.trim()).filter(Boolean);
      } else if (rawTags && typeof rawTags === "object") {
        const vals = Object.values(rawTags);
        tags = toArray(vals[0] as string | string[]).map((t) => toStr(t)).filter(Boolean);
      }
      return {
        TheaterClassID: toInt(cq.TheaterClassID),
        SeatTag: tags,
      };
    });

    return {
      Showkey: toInt(r.Showkey),
      TheaterClassWebQuota: classQuotas,
    };
  });
}

export async function getTheaterConcessionDetails(): Promise<ImpactConcessionItem[]> {
  const cfg = getImpactConfig();
  const raw = await callSoapOperation({
    url: cfg.offlineUrl,
    interfaceName: "IOfflineDataService",
    operation: "GetTheaterConcessionDetails",
    payload: {},
  });

  return unwrapWcfList(raw).map((r) => ({
    CinemaID: toStr(r.CinemaID),
    ConcessionID: toInt(r.ConcessionID),
    ItemDescription: toStr(r.ItemDescription),
    ItemID: toInt(r.ItemID),
    ItemPrice: toFloat(r.ItemPrice),
    SellingPrice: toFloat(r.SellingPrice),
  }));
}

// ─── Online Data Service Methods ───────────────────────────────

function extractBlockedSeatsStatus(
  list: Record<string, unknown>[],
  operation: string,
  isRetry: boolean
) {
  const firstStatus = (list[0]?.getResponseStatus ?? list[0]?.GetResponseStatus) as
    | Record<string, unknown>
    | undefined;
  const statusId = firstStatus ? toInt(firstStatus.StatusID) : undefined;
  const statusMsg = firstStatus ? toStr(firstStatus.StatusMessage) : "";

  if (
    statusId === IMPACT_STATUS_CODES.CONNECTION_ERROR ||
    (isRetry &&
      (statusId === IMPACT_STATUS_CODES.AUTH_FAIL ||
        statusId === IMPACT_STATUS_CODES.SESSION_EXPIRED ||
        statusId === IMPACT_STATUS_CODES.TOKEN_MISMATCH))
  ) {
    throw new Error(
      `Impact ${operation} error (Status ${statusId}): ${statusMsg || "Cinema POS unreachable"}`
    );
  }
  return statusId;
}

export async function getShowWiseBlockedSeats(params: {
  showkey: number;
  showTimeIso: string;
  theaterId: string;
}): Promise<ImpactBlockedSeat[]> {
  const cfg = getImpactConfig();

  return withAutoTokenRetry(async (token, isRetry) => {
    const raw = await callSoapOperation({
      url: cfg.onlineUrl,
      interfaceName: "IOnlineDataService",
      operation: "GetShowWiseBlockedSeats",
      payload: {
        Showkey: params.showkey,
        ShowTime: params.showTimeIso,
        TheaterID: params.theaterId,
        Token: token,
      },
    });

    const list = unwrapWcfList(raw);
    const statusId = extractBlockedSeatsStatus(list, "GetShowWiseBlockedSeats", isRetry);

    const seats: ImpactBlockedSeat[] = list
      .filter((r) => toStr(r.Seat_Alpha) && toInt(r.Seat_Number, -1) >= 0)
      .map((r) => {
        const rs = (r.getResponseStatus ?? r.GetResponseStatus) as
          | Record<string, unknown>
          | undefined;
        return {
          Showkey: toInt(r.Showkey, params.showkey),
          ClassID: toInt(r.ClassID),
          Seat_Alpha: toStr(r.Seat_Alpha),
          Seat_Number: toInt(r.Seat_Number),
          StatusFlag: toStr(r.StatusFlag),
          Certificate: toStr(r.Certificate),
          StatusID: rs ? toInt(rs.StatusID) : undefined,
          StatusMessage: rs ? toStr(rs.StatusMessage) : undefined,
        };
      });

    return { statusId, result: seats };
  });
}

export async function getBlockedSeatsForLayout(params: {
  showkey: number;
  classId: number;
  screenId: number;
  showTimeIso: string;
  theaterId: string;
}): Promise<ImpactBlockedSeat[]> {
  const cfg = getImpactConfig();

  return withAutoTokenRetry(async (token, isRetry) => {
    const raw = await callSoapOperation({
      url: cfg.onlineUrl,
      interfaceName: "IOnlineDataService",
      operation: "GetBlockedSeatsForLayout",
      payload: {
        Showkey: params.showkey,
        ClassID: params.classId,
        ScreenID: params.screenId,
        ShowTime: params.showTimeIso,
        TheaterID: params.theaterId,
        Token: token,
      },
    });

    const list = unwrapWcfList(raw);
    const statusId = extractBlockedSeatsStatus(list, "GetBlockedSeatsForLayout", isRetry);

    const seats: ImpactBlockedSeat[] = list
      .filter((r) => toStr(r.Seat_Alpha) && toInt(r.Seat_Number, -1) >= 0)
      .map((r) => ({
        Showkey: toInt(r.Showkey, params.showkey),
        ClassID: toInt(r.ClassID, params.classId),
        Seat_Alpha: toStr(r.Seat_Alpha),
        Seat_Number: toInt(r.Seat_Number),
        StatusFlag: toStr(r.StatusFlag),
      }));

    return { statusId, result: seats };
  });
}

export async function getBlockedTickets(params: {
  showkey: number;
  classId: number;
  screenId: number;
  showTimeIso: string;
  seats: string[]; // e.g. ["A-1", "A-2"]
  theaterId: string;
  ipAddress: string;
  rateId?: number;
  rate?: number;
}): Promise<ImpactBlockTicketsResponse> {
  const cfg = getImpactConfig();
  const seatsStr = params.seats.join(",");
  const useV1 = Boolean(params.rateId && params.rate !== undefined);

  return withAutoTokenRetry(async (token) => {
    const raw = (await callSoapOperation({
      url: cfg.onlineUrl,
      interfaceName: "IOnlineDataService",
      operation: useV1 ? "GetBlockedTickets_v1" : "GetBlockedTickets",
      payload: useV1
        ? {
            Showkey: params.showkey,
            ClassID: params.classId,
            ScreenID: params.screenId,
            ShowTime: params.showTimeIso,
            Seats: seatsStr,
            TheaterID: params.theaterId,
            IPAddress: params.ipAddress,
            RateID: params.rateId!,
            Rate: params.rate!,
            Token: token,
            TicketCount: params.seats.length,
          }
        : {
            Showkey: params.showkey,
            ClassID: params.classId,
            ScreenID: params.screenId,
            ShowTime: params.showTimeIso,
            Seats: seatsStr,
            TheaterID: params.theaterId,
            IPAddress: params.ipAddress,
            Token: token,
          },
    })) as Record<string, unknown> | null;

    const statusId = toInt(raw?.StatusID, 3);
    const blockedId = raw?.Blocked_ID ? toInt(raw.Blocked_ID, 0) || null : null;

    return {
      statusId,
      result: {
        StatusID: statusId,
        StatusMessage: toStr(raw?.StatusMessage),
        Blocked_ID: blockedId,
      },
    };
  });
}

export async function getBookingInfo(params: {
  transactionNo: string;
  receiptNo: string;
  blockedId: number;
  totalAmount: number;
  customerName?: string;
  customerContactNo?: string;
  customerEmailId?: string;
}): Promise<ImpactBookingConfirmationResponse> {
  const cfg = getImpactConfig();

  return withAutoTokenRetry(async (token) => {
    const raw = (await callSoapOperation({
      url: cfg.onlineUrl,
      interfaceName: "IOnlineDataService",
      operation: "GetBookingInfo",
      payload: {
        Vpc_transactionno: params.transactionNo,
        Vpc_receiptno: params.receiptNo,
        Blocked_ID: params.blockedId,
        TotalAmount: params.totalAmount,
        Token: token,
        CustomerName: params.customerName || "",
        CustomerContactNo: params.customerContactNo || "",
        CustomerEmailId: params.customerEmailId || "",
      },
    })) as Record<string, unknown> | null;

    const statusId = toInt(raw?.StatusID, 3);
    return {
      statusId,
      result: {
        StatusID: statusId,
        StatusMessage: toStr(raw?.StatusMessage),
        Reference_ID: toStr(raw?.Reference_ID) || null,
      },
    };
  });
}

export async function releaseBlockedTickets(params: {
  showkey: number;
  classId: number;
  showDateIso: string;
  seats: string[];
  theaterId: string;
}): Promise<ImpactReleaseTicketsResponse> {
  const cfg = getImpactConfig();
  const raw = (await callSoapOperation({
    url: cfg.onlineUrl,
    interfaceName: "IOnlineDataService",
    operation: "ReleaseBlockedTickets",
    payload: {
      Showkey: params.showkey,
      ClassID: params.classId,
      ShowDate: params.showDateIso,
      Seat: params.seats.join(","),
      TheaterID: params.theaterId,
    },
  })) as Record<string, unknown> | null;

  return {
    StatusID: toInt(raw?.StatusID, 3),
    StatusMessage: toStr(raw?.StatusMessage),
    Blocked_ID: raw?.Blocked_ID ? toInt(raw.Blocked_ID, 0) || null : null,
  };
}

export async function getReferenceID(params: {
  transactionNumber: string;
  receiptNumber: string;
}): Promise<ImpactBookingConfirmationResponse> {
  const cfg = getImpactConfig();

  return withAutoTokenRetry(async (token) => {
    const raw = (await callSoapOperation({
      url: cfg.onlineUrl,
      interfaceName: "IOnlineDataService",
      operation: "GetReferenceID",
      payload: {
        transactionno: params.transactionNumber,
        receiptno: params.receiptNumber,
        Token: token,
      },
    })) as Record<string, unknown> | null;

    const statusId = toInt(raw?.StatusID, 3);
    return {
      statusId,
      result: {
        StatusID: statusId,
        StatusMessage: toStr(raw?.StatusMessage),
        Reference_ID: toStr(raw?.Reference_ID) || null,
      },
    };
  });
}

export async function markCancelTransaction(params: {
  transactionNumber: string;
  receiptNumber: string;
}): Promise<ImpactCancelResponse> {
  const cfg = getImpactConfig();

  return withAutoTokenRetry(async (token) => {
    const raw = (await callSoapOperation({
      url: cfg.onlineUrl,
      interfaceName: "IOnlineDataService",
      operation: "MarkCancelTransaction",
      payload: {
        transactionno: params.transactionNumber,
        receiptno: params.receiptNumber,
        Token: token,
      },
    })) as Record<string, unknown> | null;

    const statusId = toInt(raw?.StatusID, 3);
    return {
      statusId,
      result: {
        StatusID: statusId,
        StatusMessage: toStr(raw?.StatusMessage),
      },
    };
  });
}

export async function markRefundTransaction(params: {
  transactionNumber: string;
  receiptNumber: string;
}): Promise<ImpactRefundResponse> {
  const cfg = getImpactConfig();

  return withAutoTokenRetry(async (token) => {
    const raw = (await callSoapOperation({
      url: cfg.onlineUrl,
      interfaceName: "IOnlineDataService",
      operation: "MarkRefundTransaction",
      payload: {
        transactionno: params.transactionNumber,
        receiptno: params.receiptNumber,
        Token: token,
      },
    })) as Record<string, unknown> | null;

    const statusId = toInt(raw?.StatusID, 3);
    return {
      statusId,
      result: {
        StatusID: statusId,
        StatusMessage: toStr(raw?.StatusMessage),
      },
    };
  });
}
