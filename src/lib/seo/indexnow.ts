/**
 * Instant SEO / AEO / GEO Indexing Engine
 * - IndexNow API (instant indexing for Bing, ChatGPT Search, Perplexity, DuckDuckGo, Yandex)
 * - Next.js Cache Revalidation for sitemap.xml, llms.txt, llms-full.txt, homepage & movie pages
 */

import { revalidatePath } from "next/cache";
import { APP_URL } from "@/lib/constants";

export function getIndexNowKey(): string {
  return (
    process.env.INDEXNOW_KEY?.replace(/^['"]|['"]$/g, "").trim() ||
    "harshamovies-karnal-indexnow-key-2026"
  );
}

/**
 * Notify IndexNow search engines immediately whenever a movie or showtime is added/updated.
 * Runs asynchronously without failing the main request if offline/dev.
 */
export async function notifySearchEngines(urls: string[]): Promise<{
  submitted: boolean;
  urls: string[];
  status?: number;
}> {
  const baseUrl = APP_URL.replace(/\/$/, "");
  const fullUrls = Array.from(
    new Set(
      urls.map((u) => (u.startsWith("http") ? u : `${baseUrl}${u.startsWith("/") ? "" : "/"}${u}`))
    )
  );

  // Always revalidate key Next.js SEO endpoints
  try {
    revalidatePath("/", "layout");
    revalidatePath("/movies");
    revalidatePath("/showtimes");
    revalidatePath("/sitemap.xml");
    revalidatePath("/llms.txt");
    revalidatePath("/llms-full.txt");
  } catch {
    // May be called outside Next.js request lifecycle
  }

  // Skip external IndexNow ping on localhost
  if (baseUrl.includes("localhost") || baseUrl.includes("127.0.0.1")) {
    return { submitted: false, urls: fullUrls };
  }

  try {
    const host = new URL(baseUrl).hostname;
    const key = getIndexNowKey();
    const keyLocation = `${baseUrl}/indexnow-key.txt`;

    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host,
        key,
        keyLocation,
        urlList: fullUrls,
      }),
    });

    return {
      submitted: res.ok || res.status === 202,
      urls: fullUrls,
      status: res.status,
    };
  } catch (err) {
    console.warn("[IndexNow] Ping failed (non-fatal):", err);
    return { submitted: false, urls: fullUrls };
  }
}

export async function pingMovieSEO(slug: string) {
  return notifySearchEngines([
    `/movie/${slug}`,
    "/",
    "/movies",
    "/showtimes",
  ]);
}
