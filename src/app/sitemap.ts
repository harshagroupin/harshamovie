import { MetadataRoute } from "next";
import { getMovies } from "@/actions/movies";
import { getActiveVouchers } from "@/actions/vouchers";
import { APP_URL } from "@/lib/constants";

export const revalidate = 60; // Auto-refresh sitemap every 60s for rapid search indexing

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = APP_URL.replace(/\/$/, "");
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/movies`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.95,
    },
    {
      url: `${baseUrl}/showtimes`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.95,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    },
  ];

  try {
    const [movies, vouchers] = await Promise.all([
      getMovies(),
      getActiveVouchers().catch(() => []),
    ]);

    const movieUrls: MetadataRoute.Sitemap = movies.map((movie) => {
      const images = [movie.poster_url, movie.banner_url].filter(
        (img): img is string => Boolean(img && img.startsWith("http"))
      );
      return {
        url: `${baseUrl}/movie/${movie.slug}`,
        lastModified: new Date(movie.created_at || movie.release_date || now),
        changeFrequency: "daily",
        priority: 0.9,
        images: images.length > 0 ? images : undefined,
      };
    });

    const offerUrls: MetadataRoute.Sitemap = vouchers.map((v) => ({
      url: `${baseUrl}/offers/${v.id}`,
      lastModified: new Date(v.created_at || now),
      changeFrequency: "weekly",
      priority: 0.7,
      images: v.image_url?.startsWith("http") ? [v.image_url] : undefined,
    }));

    return [...staticRoutes, ...movieUrls, ...offerUrls];
  } catch (error) {
    console.error("Error generating sitemap:", error);
    return staticRoutes;
  }
}
