"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Tag,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Clock,
  Lock,
  Calendar,
  Monitor,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageTransition } from "@/components/shared/page-transition";
import { useBookingStore } from "@/hooks/use-booking-store";
import { validatePromoCode } from "@/actions/promos";
import { formatCurrency, formatDate, formatTime } from "@/lib/utils";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

export function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const store = useBookingStore();
  const {
    movieTitle,
    moviePoster,
    selectedSeats,
    selectedClassId,
    selectedClassName,
    selectedRateId,
    showDate,
    showTime,
    screenName,
    showtimeId,
    promoCode,
    setCustomerInfo,
    setPromo,
    clearPromo,
    getSubtotal,
    getFinalAmount,
  } = store;

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [promoInput, setPromoInput] = useState("");
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoMessage, setPromoMessage] = useState<{ text: string; success: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [holdSeconds, setHoldSeconds] = useState(600); // 10 min hold indicator

  useEffect(() => {
    const timer = setInterval(() => {
      setHoldSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const error = searchParams.get("error");
    if (error === "payment_failed") toast.error("Payment failed. Please try again.");
    else if (error === "callback_error") toast.error("Payment processing error. Please contact support.");
    else if (error === "transaction_not_found") toast.error("Transaction not found.");
    else if (error === "invalid_callback") toast.error("Invalid payment response.");
  }, [searchParams]);

  useEffect(() => {
    const fetchUser = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        if (user.email) setEmail(user.email);
        if (user.user_metadata?.full_name) setName(user.user_metadata.full_name);
        if (user.user_metadata?.phone) setPhone(user.user_metadata.phone);
      }
    };
    fetchUser();
  }, []);

  const subtotal = getSubtotal();
  const finalAmount = getFinalAmount();
  const discountAmount = Math.max(0, subtotal - finalAmount);

  if (!showtimeId || selectedSeats.length === 0) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center gap-4 bg-[#FAFAFB] px-4 text-center">
        <p className="text-[#4B4F5C] font-medium">
          No seats selected yet. Please choose a movie and seats first.
        </p>
        <Link href="/showtimes">
          <Button className="bg-[#D91E36] hover:bg-[#B5152A] rounded-xl font-bold px-6">
            Browse Showtimes
          </Button>
        </Link>
      </div>
    );
  }

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!name.trim() || name.trim().length < 2) newErrors.name = "Enter your full name";
    if (!phone.trim()) newErrors.phone = "Phone number is required";
    else if (!/^\d{10}$/.test(phone.trim())) newErrors.phone = "Enter a valid 10-digit mobile number";
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) newErrors.email = "Enter a valid email";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleApplyPromo = async () => {
    if (!promoInput.trim()) return;
    setPromoLoading(true);
    try {
      const result = await validatePromoCode(promoInput.trim());
      if (result.valid) {
        setPromo(promoInput.trim().toUpperCase(), result.discount, result.type);
        setPromoMessage({ text: result.message, success: true });
      } else {
        clearPromo();
        setPromoMessage({ text: result.message, success: false });
      }
    } catch {
      setPromoMessage({ text: "Error validating promo code", success: false });
    }
    setPromoLoading(false);
  };

  const handleSubmit = async () => {
    if (!validate()) {
      toast.error("Please check your contact details");
      return;
    }
    setSubmitting(true);

    try {
      setCustomerInfo({ name, phone, email });

      const res = await fetch("/api/paytm/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          showtimeId: showtimeId!,
          selectedSeats,
          customerName: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          subtotal,
          discount: discountAmount,
          finalAmount,
          promoCode: promoCode || undefined,
          classId: selectedClassId || undefined,
          rateId: selectedRateId || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create order");

      loadPaytmCheckout(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Payment initiation failed.";
      toast.error(msg);
      setSubmitting(false);
    }
  };

  const loadPaytmCheckout = (data: {
    txnToken: string;
    orderId: string;
    mid: string;
    amount: string;
  }) => {
    const old = document.getElementById("paytm-checkout-js");
    if (old) old.remove();

    const script = document.createElement("script");
    script.id = "paytm-checkout-js";
    script.src = `https://secure.paytmpayments.com/merchantpgpui/checkoutjs/merchants/${data.mid}.js`;
    script.crossOrigin = "anonymous";

    script.onload = () => {
      const config = {
        root: "",
        flow: "DEFAULT",
        data: {
          orderId: data.orderId,
          token: data.txnToken,
          tokenType: "TXN_TOKEN",
          amount: data.amount,
        },
        handler: {
          transactionStatus: function () {
            window.location.href = `/booking/payment-status?orderId=${data.orderId}`;
          },
          notifyMerchant: function (eventName: string) {
            if (eventName === "APP_CLOSED") {
              window.location.href = `/booking/payment-status?orderId=${data.orderId}`;
            }
          },
        },
      };

      const paytm = (window as unknown as { Paytm?: { CheckoutJS?: { onLoad?: (cb: () => void) => void; init?: (cfg: unknown) => Promise<void>; invoke?: () => void } } }).Paytm;
      if (paytm?.CheckoutJS) {
        const initCheckout = () => {
          if (typeof paytm.CheckoutJS?.init === "function") {
            paytm.CheckoutJS.init(config)
              .then(() => paytm.CheckoutJS?.invoke?.())
              .catch(() => {
                toast.error("Failed to open payment gateway");
                setSubmitting(false);
              });
          } else {
            toast.error("Payment gateway initialization failed");
            setSubmitting(false);
          }
        };

        if (typeof paytm.CheckoutJS.onLoad === "function") {
          paytm.CheckoutJS.onLoad(() => initCheckout());
        } else {
          initCheckout();
        }
      } else {
        toast.error("Payment gateway not available");
        setSubmitting(false);
      }
    };

    script.onerror = () => {
      toast.error("Failed to load payment gateway. Please try again.");
      setSubmitting(false);
    };

    document.body.appendChild(script);
  };

  const holdMin = Math.floor(holdSeconds / 60);
  const holdSec = holdSeconds % 60;

  return (
    <PageTransition>
      <div className="min-h-screen pt-4 pb-28 lg:pb-14 bg-[#FAFAFB]">
        <div className="container-app max-w-5xl">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-4 mb-6">
            <button
              type="button"
              onClick={() => router.back()}
              className="flex items-center gap-2 text-[#4B4F5C] hover:text-[#0E0E12] transition-colors text-sm font-bold cursor-pointer bg-transparent border-0"
            >
              <ArrowLeft className="w-4 h-4" /> Change Seats
            </button>

            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E2F1FE] border border-[#0B70D5]/20 text-xs font-bold text-[#0B70D5]">
              <Clock className="w-3.5 h-3.5" />
              {String(holdMin).padStart(2, "0")}:{String(holdSec).padStart(2, "0")} left
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Form */}
            <div className="lg:col-span-2 space-y-5">
              {/* Mobile Movie Summary Card */}
              <div className="lg:hidden bg-white rounded-2xl border border-[#E6E7EC] p-4 flex gap-3.5 items-center">
                {moviePoster && (
                  <div className="relative w-14 h-20 rounded-xl overflow-hidden shrink-0 border border-[#E6E7EC]">
                    <Image src={moviePoster} alt={movieTitle || ""} fill className="object-cover" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold text-sm text-[#0E0E12] truncate">{movieTitle}</p>
                  <p className="text-xs text-[#717582] mt-1">
                    {showDate && formatDate(showDate)} • {showTime && formatTime(showTime)}
                  </p>
                  <p className="text-xs font-bold text-[#D91E36] mt-0.5">
                    {screenName} {selectedClassName ? `• ${selectedClassName}` : ""}
                  </p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {[...selectedSeats].sort().map((seat) => (
                      <span
                        key={seat}
                        className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#FEF1F3] text-[#D91E36] font-bold"
                      >
                        {seat}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Contact Details */}
              <div className="bg-white rounded-2xl border border-[#E6E7EC] p-5 sm:p-6">
                <h1 className="font-extrabold text-lg sm:text-xl text-[#0E0E12] mb-1">
                  Ticket Holder Details
                </h1>
                <p className="text-xs text-[#717582] mb-5">
                  Your QR E-Ticket will be linked to this mobile number &amp; email
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="name" className="text-[#4B4F5C] text-xs font-bold uppercase tracking-wider">
                      Full Name *
                    </Label>
                    <Input
                      id="name"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      className="h-11 rounded-xl bg-[#FAFAFB] border-[#E6E7EC] text-[#0E0E12] focus:bg-white focus:border-[#D91E36]"
                    />
                    {errors.name && <p className="text-xs text-[#EF4444] font-medium">{errors.name}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="phone" className="text-[#4B4F5C] text-xs font-bold uppercase tracking-wider">
                      Mobile Number *
                    </Label>
                    <Input
                      id="phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                      placeholder="10-digit mobile number"
                      maxLength={10}
                      className="h-11 rounded-xl bg-[#FAFAFB] border-[#E6E7EC] text-[#0E0E12] focus:bg-white focus:border-[#D91E36]"
                    />
                    {errors.phone && <p className="text-xs text-[#EF4444] font-medium">{errors.phone}</p>}
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="email" className="text-[#4B4F5C] text-xs font-bold uppercase tracking-wider">
                      Email (For Ticket History)
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="your@email.com (optional)"
                      className="h-11 rounded-xl bg-[#FAFAFB] border-[#E6E7EC] text-[#0E0E12] focus:bg-white focus:border-[#D91E36]"
                    />
                    {errors.email && <p className="text-xs text-[#EF4444] font-medium">{errors.email}</p>}
                  </div>
                </div>
              </div>

              {/* Promo Code */}
              <div className="bg-white rounded-2xl border border-[#E6E7EC] p-5 sm:p-6">
                <h2 className="font-extrabold text-base text-[#0E0E12] mb-3 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-[#D91E36]" /> Have a Promo Code?
                </h2>
                <div className="flex gap-2.5">
                  <Input
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder="ENTER CODE"
                    className="h-11 rounded-xl uppercase font-mono font-bold bg-[#FAFAFB] border-[#E6E7EC] focus:bg-white"
                  />
                  <Button
                    type="button"
                    onClick={handleApplyPromo}
                    disabled={promoLoading}
                    variant="outline"
                    className="h-11 px-5 rounded-xl border-[#E6E7EC] font-bold text-[#0E0E12] hover:bg-[#F4F5F8]"
                  >
                    {promoLoading ? "..." : "Apply"}
                  </Button>
                </div>
                {promoMessage && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex items-center gap-2 mt-3 text-xs font-bold ${
                      promoMessage.success ? "text-[#16A34A]" : "text-[#EF4444]"
                    }`}
                  >
                    {promoMessage.success ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    {promoMessage.text}
                  </motion.div>
                )}
              </div>

              {/* Security Assurance */}
              <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#F0FDF4] border border-[#16A34A]/20 text-xs text-[#166534] font-medium">
                <ShieldCheck className="w-5 h-5 text-[#16A34A] shrink-0" />
                <span>
                  100% Secure Payment via Paytm Gateway (UPI, GPay, PhonePe, Cards &amp; Netbanking). Instant QR E-Ticket generated immediately after payment.
                </span>
              </div>
            </div>

            {/* Desktop Order Summary Sidebar */}
            <div className="lg:col-span-1">
              <div className="bg-white rounded-2xl border border-[#E6E7EC] p-6 lg:sticky lg:top-24 shadow-sm">
                <h2 className="font-extrabold text-base text-[#0E0E12] mb-4 pb-3 border-b border-[#F0F1F5]">
                  Booking Summary
                </h2>

                {moviePoster && (
                  <div className="hidden lg:flex gap-3 mb-4">
                    <div className="relative w-14 h-20 rounded-xl overflow-hidden shrink-0 border border-[#E6E7EC]">
                      <Image src={moviePoster} alt={movieTitle || ""} fill className="object-cover" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-extrabold text-sm text-[#0E0E12] leading-snug">{movieTitle}</p>
                      <p className="text-xs text-[#717582] mt-1 flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> {showDate && formatDate(showDate)}
                      </p>
                      <p className="text-xs text-[#717582] flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {showTime && formatTime(showTime)}
                      </p>
                      <p className="text-xs text-[#D91E36] mt-0.5 font-bold flex items-center gap-1">
                        <Monitor className="w-3 h-3" /> {screenName}
                      </p>
                    </div>
                  </div>
                )}

                <div className="hidden lg:flex flex-wrap gap-1.5 mb-4 pb-4 border-b border-[#F0F1F5]">
                  {[...selectedSeats].sort().map((seat) => (
                    <span
                      key={seat}
                      className="px-2 py-0.5 text-[11px] font-mono rounded-md bg-[#FEF1F3] text-[#D91E36] border border-[#D91E36]/20 font-bold"
                    >
                      {seat}
                    </span>
                  ))}
                </div>

                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#717582]">
                      Tickets ({selectedSeats.length}{selectedClassName ? ` × ${selectedClassName}` : ""})
                    </span>
                    <span className="font-bold text-[#0E0E12]">{formatCurrency(subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#717582]">Convenience Fee</span>
                    <span className="font-bold text-[#16A34A]">FREE</span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-[#16A34A] font-semibold">
                      <span>Promo ({promoCode})</span>
                      <span>-{formatCurrency(discountAmount)}</span>
                    </div>
                  )}
                  <div className="border-t border-[#E6E7EC] pt-3 mt-2 flex justify-between items-center">
                    <span className="font-extrabold text-[#0E0E12]">Total Payable</span>
                    <span className="text-xl font-black text-[#D91E36]">
                      {formatCurrency(finalAmount)}
                    </span>
                  </div>
                </div>

                <Button
                  size="lg"
                  className="hidden lg:flex w-full rounded-xl bg-[#131316] hover:bg-[#2C2C30] text-white font-bold text-[15px] py-6 mt-6 gap-2"
                  onClick={handleSubmit}
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Locking Seats…
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      Pay {formatCurrency(finalAmount)}
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* ===== STICKY MOBILE PAY BAR ===== */}
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-lg border-t border-[#E6E7EC] shadow-[0_-8px_28px_rgba(14,14,18,0.1)] pb-safe">
          <div className="px-4 py-3 flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#717582]">
                Total Payable
              </p>
              <p className="text-xl font-black text-[#0E0E12] leading-tight">
                {formatCurrency(finalAmount)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="flex-1 max-w-[230px] py-3.5 px-5 rounded-xl bg-[#131316] hover:bg-[#2C2C30] text-white font-bold text-sm flex items-center justify-center gap-2 border-0 cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Locking Seats…
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  Pay Now
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
