import type { Metadata } from "next";
import Link from "next/link";
import {
  MapPin,
  Phone,
  Mail,
  Clock,
  Volume2,
  Armchair,
  Monitor,
  QrCode,
  Navigation,
  MessageCircle,
  ChevronRight,
  Ticket,
} from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { APP_NAME, APP_URL, BUSINESS, HOMEPAGE_FAQS } from "@/lib/constants";
import { generateBreadcrumbSchema, generateFAQSchema } from "@/lib/schema";

export const metadata: Metadata = {
  title: `About ${APP_NAME} ${BUSINESS.city} — Address, Screens, Facilities & Contact`,
  description: `Discover ${APP_NAME} on ${BUSINESS.address}. Learn about our 3 luxury auditoriums, Dolby Atmos sound, plush recliner seats, ticket prices, opening hours, directions & direct online ticket booking.`,
  alternates: { canonical: `${APP_URL}/about` },
};

export default function AboutPage() {
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", url: APP_URL },
    { name: "About", url: `${APP_URL}/about` },
  ]);
  const faqSchema = generateFAQSchema(HOMEPAGE_FAQS);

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

      <Navbar />
      <main className="min-h-screen bg-[#FAFAFB] pb-20 lg:pb-16">
        <section className="bg-[#0E0E12] text-white py-12 md:py-16">
          <div className="container-app space-y-4">
            <nav className="flex items-center gap-1.5 text-xs text-white/50">
              <Link href="/" className="hover:text-white no-underline text-white/55">Home</Link>
              <ChevronRight className="w-3 h-3" />
              <span className="text-white">About</span>
            </nav>

            <h1 className="text-3xl sm:text-5xl font-black tracking-tight max-w-3xl">
              {APP_NAME} — {BUSINESS.city}&apos;s Premier Multiplex Cinema
            </h1>
            <p className="aeo-answer text-sm sm:text-base text-white/75 max-w-2xl leading-relaxed">
              {BUSINESS.description}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/showtimes"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#D91E36] hover:bg-[#B5152A] text-white text-sm font-extrabold no-underline"
              >
                <Ticket className="w-4 h-4" /> Book Tickets Now
              </Link>
              <a
                href={BUSINESS.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-sm font-bold no-underline"
              >
                <Navigation className="w-4 h-4" /> Get Directions
              </a>
            </div>
          </div>
        </section>

        <div className="container-app py-10 space-y-10">
          {/* Features */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                icon: Monitor,
                title: "3 Modern Auditoriums",
                desc: "Audi 1, Audi 2, and Audi 3 engineered with razor-sharp 2D & 3D digital projection.",
              },
              {
                icon: Volume2,
                title: "Dolby Atmos Audio",
                desc: "Multi-dimensional overhead surround sound that puts you inside every scene.",
              },
              {
                icon: Armchair,
                title: "Plush Luxury Recliners",
                desc: "Choose from Premium, Gold, or ultra-comfortable Recliner seating with extra legroom.",
              },
              {
                icon: QrCode,
                title: "Direct QR E-Tickets",
                desc: "Book directly on harshamovies.com and walk straight into the hall with your mobile QR code.",
              },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="bg-white rounded-2xl border border-[#E6E7EC] p-6 space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-[#FEF1F3] flex items-center justify-center">
                    <Icon className="w-5 h-5 text-[#D91E36]" />
                  </div>
                  <h2 className="text-base font-extrabold text-[#0E0E12]">{f.title}</h2>
                  <p className="text-sm text-[#4B4F5C] leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>

          {/* Location & Contact Card */}
          <div className="bg-white rounded-3xl border border-[#E6E7EC] p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <h2 className="text-xl font-extrabold text-[#0E0E12]">Location &amp; Contact Details</h2>
              <div className="space-y-3 text-sm text-[#4B4F5C]">
                <p className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#D91E36] mt-0.5 shrink-0" />
                  <span><strong>Address:</strong> {BUSINESS.address}</span>
                </p>
                <p className="flex items-center gap-3">
                  <Clock className="w-4 h-4 text-[#D91E36] shrink-0" />
                  <span><strong>Hours:</strong> Daily {BUSINESS.hours} (Open All 7 Days)</span>
                </p>
                <p className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-[#D91E36] shrink-0" />
                  <a href={`tel:${BUSINESS.phone}`} className="text-[#0E0E12] font-bold no-underline hover:underline">
                    {BUSINESS.phone}
                  </a>
                </p>
                <p className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-[#D91E36] shrink-0" />
                  <a href={`mailto:${BUSINESS.email}`} className="text-[#0E0E12] font-bold no-underline hover:underline">
                    {BUSINESS.email}
                  </a>
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <a
                  href={`https://wa.me/${BUSINESS.whatsapp}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16A34A] text-white text-xs font-bold no-underline"
                >
                  <MessageCircle className="w-4 h-4" /> Chat on WhatsApp
                </a>
                <a
                  href={BUSINESS.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E0E12] text-white text-xs font-bold no-underline"
                >
                  <Navigation className="w-4 h-4" /> Open in Google Maps
                </a>
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-xl font-extrabold text-[#0E0E12]">Areas We Serve</h2>
              <p className="text-sm text-[#4B4F5C] leading-relaxed">
                Conveniently situated right on GT Road (NH-44) in Sector 12, {APP_NAME} welcomes moviegoers from across Karnal district and neighboring cities:
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {BUSINESS.nearbyAreas.map((area) => (
                  <span
                    key={area}
                    className="px-3 py-1.5 rounded-xl bg-[#FAFAFB] border border-[#E6E7EC] text-xs font-semibold text-[#0E0E12]"
                  >
                    {area}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* FAQs */}
          <div className="bg-white rounded-3xl border border-[#E6E7EC] p-6 sm:p-8">
            <h2 className="text-xl font-extrabold text-[#0E0E12] mb-5">Frequently Asked Questions</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {HOMEPAGE_FAQS.map((faq, i) => (
                <div key={i} className="p-4 rounded-2xl bg-[#FAFAFB] border border-[#ECEEF2]">
                  <h3 className="text-sm font-extrabold text-[#0E0E12] mb-1.5">{faq.question}</h3>
                  <p className="text-xs sm:text-[13px] text-[#4B4F5C] leading-relaxed">{faq.answer}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
