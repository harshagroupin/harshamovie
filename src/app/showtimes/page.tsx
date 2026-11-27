import type { Metadata } from "next";
import { getUpcomingShowtimesPublic } from "@/actions/showtimes";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { ShowtimesSchedule } from "./showtimes-schedule";
import { APP_NAME, APP_URL, BUSINESS } from "@/lib/constants";
import { generateBreadcrumbSchema, generateScreeningEventSchema } from "@/lib/schema";

export const revalidate = 60;

export const metadata: Metadata = {
  title: `Today's Movie Showtimes in ${BUSINESS.city} — Live Schedule`,
  description: `Check today's live movie showtimes at ${APP_NAME}, ${BUSINESS.streetAddress}, ${BUSINESS.city}. View Audi 1, Audi 2 & Audi 3 timings, ticket prices, Dolby Atmos shows, and book seats online instantly.`,
  keywords: [
    `${APP_NAME} showtimes today`,
    `movie showtimes ${BUSINESS.city} today`,
    `cinema timings ${BUSINESS.city}`,
    `Harsha movie timings Karnal`,
    `online ticket booking ${BUSINESS.city}`,
  ],
  alternates: { canonical: `${APP_URL}/showtimes` },
  openGraph: {
    title: `Today's Showtimes at ${APP_NAME}, ${BUSINESS.city}`,
    description: `Live daily movie schedule across 3 screens with instant seat booking and QR entry.`,
    url: `${APP_URL}/showtimes`,
  },
};

export default async function ShowtimesPage() {
  const showtimes = await getUpcomingShowtimesPublic();

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", url: APP_URL },
    { name: "Showtimes", url: `${APP_URL}/showtimes` },
  ]);

  const screeningSchemas = showtimes.slice(0, 15).map((st) =>
    generateScreeningEventSchema(st.movie, st)
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      {screeningSchemas.map((schema, i) => (
        <script
          key={`st-schema-${i}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}

      <Navbar />
      <main className="min-h-screen bg-white pb-20 lg:pb-16">
        <div className="container-app pt-6 md:pt-8 space-y-6">
          <h1 className="text-xl md:text-2xl font-semibold text-[#131316]">
            Showtimes
          </h1>
          <ShowtimesSchedule showtimes={showtimes} />
        </div>
      </main>
      <Footer />
    </>
  );
}
