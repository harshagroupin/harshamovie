import Link from "next/link";
import { getMovies, getFeaturedMovies } from "@/actions/movies";
import { getActiveVouchers } from "@/actions/vouchers";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { HomeContent } from "./home-content";
import { APP_NAME, APP_URL, HOMEPAGE_FAQS, BUSINESS } from "@/lib/constants";
import {
  generateBreadcrumbSchema,
  generateFAQSchema,
  generateMovieItemListSchema,
} from "@/lib/schema";

export const revalidate = 60;

export default async function HomePage() {
  const [movies, featured, vouchers] = await Promise.all([
    getMovies(),
    getFeaturedMovies(),
    getActiveVouchers(),
  ]);

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", url: APP_URL },
  ]);

  const faqSchema = generateFAQSchema(
    HOMEPAGE_FAQS.map((f) => ({ question: f.question, answer: f.answer }))
  );

  const itemListSchema = generateMovieItemListSchema(movies);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const nowShowingMovies = movies.filter((m) => {
    const rel = new Date(m.release_date);
    rel.setHours(0, 0, 0, 0);
    return rel <= today;
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />

      <Navbar />
      <main>
        <HomeContent
          movies={movies}
          featuredMovies={featured.length > 0 ? featured : nowShowingMovies.slice(0, 5)}
          vouchers={vouchers}
        />

        {/* ===== SERVER-RENDERED SEO / AEO / GEO SECTION ===== */}
        <section className="w-full bg-white border-t border-[#E8E8EA] py-12">
          <div className="container-app space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2">
                <h2 className="text-xl sm:text-2xl font-bold text-[#131316] mb-3">
                  {APP_NAME} — Premium Cinema in {BUSINESS.city}
                </h2>
                <p className="aeo-answer text-[14px] sm:text-[15px] text-[#545459] leading-relaxed">
                  <strong>{APP_NAME}</strong> is a premier movie theater located at{" "}
                  <strong>{BUSINESS.address}</strong>. Featuring{" "}
                  <strong>{BUSINESS.screens} screens</strong> with{" "}
                  <strong>Dolby Atmos surround sound</strong>,{" "}
                  <strong>luxury recliner seating</strong>, and{" "}
                  <strong>2D &amp; 3D projection</strong>, you can book tickets directly online at{" "}
                  <Link href="/" className="text-[#0B70D5] font-semibold hover:underline">
                    harshamovies.com
                  </Link>{" "}
                  with live seat selection and instant QR entry. Ticket prices range from{" "}
                  <strong>₹150 to ₹500</strong>, open daily from <strong>{BUSINESS.hours}</strong>.
                </p>
              </div>

              {nowShowingMovies.length > 0 && (
                <div className="aeo-summary p-5 rounded-2xl bg-[#FAFAFA] border border-[#E8E8EA]">
                  <h3 className="text-sm font-bold text-[#131316] mb-3">
                    Now Showing at {APP_NAME}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {nowShowingMovies.slice(0, 8).map((m) => (
                      <Link
                        key={m.id}
                        href={`/movie/${m.slug}`}
                        className="px-3 py-1 rounded-lg bg-white border border-[#E8E8EA] hover:border-[#0B70D5] text-xs font-semibold text-[#131316] hover:text-[#0B70D5] transition-colors no-underline"
                      >
                        {m.title}
                      </Link>
                    ))}
                  </div>
                  <div className="mt-3.5 flex gap-4 text-xs font-bold">
                    <Link href="/showtimes" className="text-[#0B70D5] hover:underline no-underline">
                      Today&apos;s Showtimes →
                    </Link>
                    <Link href="/movies" className="text-[#545459] hover:text-[#131316] no-underline">
                      All Movies →
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <div>
              <h3 className="text-lg font-bold text-[#131316] mb-4">
                Frequently Asked Questions about {APP_NAME}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {HOMEPAGE_FAQS.map((faq, idx) => (
                  <details
                    key={idx}
                    className="group rounded-xl border border-[#E8E8EA] bg-[#FAFAFA] open:bg-white transition-all"
                  >
                    <summary className="cursor-pointer list-none flex items-center justify-between gap-3 p-4 text-[14px] font-bold text-[#131316]">
                      <span>{faq.question}</span>
                      <span className="text-[#8E8E93] group-open:rotate-45 transition-transform text-lg leading-none shrink-0">
                        +
                      </span>
                    </summary>
                    <p className="px-4 pb-4 text-[13px] text-[#545459] leading-relaxed">
                      {faq.answer}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
