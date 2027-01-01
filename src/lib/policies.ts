/**
 * Single source of truth for CheerSphere's payment, fee, and cancellation copy.
 * Keep displayed UI text, legal pages, and email templates driven from here so
 * families never see conflicting rules across pages or payment methods.
 */

export const CANCELLATION_POLICY = {
  headline: "One Policy for Everyone",
  shortSummary:
    "There are no refunds or credits when a parent cancels or does not show up. If a coach cancels, the lesson cannot take place, or a refund is otherwise required, a full refund is issued. Coaches may agree to reschedule instead.",
  footerSummary:
    "No refunds/credits on parent cancels · Full refund if coach cancels",
  parentRule:
    "When a parent or guardian cancels a confirmed private lesson or clinic registration, or if an athlete does not show up, no refunds or credits are issued. Coaches may agree to reschedule your session at their discretion.",
  coachRule:
    "If an independent coach cancels, the lesson cannot take place, or a refund is otherwise required, the parent or guardian receives a full refund (unless both parties agree to reschedule instead). For online Stripe bookings, refunds return to the original payment method.",
  checkoutAcknowledgement:
    "I understand there are no refunds or credits if I cancel or do not show up. Full refunds apply only if the coach cancels, the lesson cannot take place, or a refund is otherwise required (coaches may agree to reschedule instead).",
  manageBookingNotice:
    "Parent cancellations and no-shows are not eligible for refunds or credits. Full refunds apply only if the coach cancels, the lesson cannot take place, or a refund is otherwise required.",
} as const;

export const PAYMENT_POLICY = {
  noParentBookingFeeBadge: "No booking fees for parents",
  noParentBookingFeePill: "No Booking Fees for Parents",
  marketplaceTagline:
    "No Booking Fees for Parents · Pay Online or Directly to Your Coach",
  bookPageEyebrow: "Direct Coach Scheduling · No Booking Fees for Parents",
  bookPageDescription:
    "Select your lesson, gym location, and open time slot — no booking fees for parents. Pay online (card or Apple Pay where available) or directly to your coach.",
  parentFeeClarification:
    "Parents pay $0 in CheerSphere booking fees on both online and in-person bookings. On online Stripe bookings, the coach pays standard Stripe processing fees (2.9% + $0.30) and CheerSphere's 1.5% platform booking fee — never added to the parent's price.",
  refundFeeRule:
    "When an online booking is refunded, CheerSphere refunds its 1.5% platform booking fee on the amount refunded; the coach covers the original Stripe processing fee (2.9% + $0.30).",
  instantBookingRule:
    "Bookings confirm instantly with no booking fees for parents. Where a coach has online checkout enabled, parents may choose full payment upfront via Stripe (card or Apple Pay) or pay the coach directly in person ($0 due online). Direct-only coaches accept payment directly at the lesson (e.g., Venmo, Zelle, or cash). Each coach sets their own minimum booking notice window inside Coach Hub.",
} as const;

const DEFAULT_DIRECT_METHODS = ["Venmo", "Zelle", "Cash at Lesson"];

export function getCoachPaymentSummary(
  coachFirstName: string,
  paymentMethods: string[] | undefined,
  onlineCheckoutEnabled: boolean
): string {
  const methods = (
    paymentMethods && paymentMethods.length > 0
      ? paymentMethods
      : DEFAULT_DIRECT_METHODS
  ).join(", ");
  if (onlineCheckoutEnabled) {
    return `Pay online upfront via Stripe (Card or Apple Pay) or pay ${coachFirstName} directly in person (${methods}) — no booking fees for parents.`;
  }
  return `Pay ${coachFirstName} directly (${methods}, $0 due online) — no booking fees for parents.`;
}

export function getSelectedPaymentCopy(params: {
  coachName: string;
  paymentMethods?: string[];
  onlineEnabled: boolean;
  choice: "online" | "in_person";
}) {
  const firstName = params.coachName.split(" ")[0];
  const methodsDot = (
    params.paymentMethods && params.paymentMethods.length > 0
      ? params.paymentMethods
      : DEFAULT_DIRECT_METHODS
  ).join(" · ");
  const willPayOnline = params.onlineEnabled && params.choice === "online";

  return {
    willPayOnline,
    step3Intro: willPayOnline
      ? "No account required. Complete full payment upfront via secure Stripe checkout (Card or Apple Pay) — or switch to Pay Coach in Person below. Parents pay no booking fees."
      : "No credit card or account required. Reserve your time slot now ($0 due online) and pay your coach directly — parents pay no booking fees.",
    rateSubtext: willPayOnline
      ? "Full payment upfront · Card or Apple Pay · $0 parent fee"
      : "Pay coach directly · $0 due online · $0 parent fee",
    rateSubtextLines: willPayOnline
      ? ["Full payment upfront", "Card or Apple Pay - $0 parent fee"]
      : ["Pay coach directly", "$0 due online - $0 parent fee"],
    summaryMethodText: willPayOnline
      ? "Paying online via Stripe: Card or Apple Pay · $0 booking fee for parents"
      : `Accepted by ${firstName}: ${methodsDot} · $0 due online`,
    mobilePriceSuffix: willPayOnline ? "online" : "at lesson",
    popupWaiverPaymentText: willPayOnline
      ? "I agree to the gym waiver and understand full payment is collected upfront via Stripe (no booking fees for parents)."
      : "I agree to the gym waiver and understand payment is made directly to the coach ($0 due online, no booking fees for parents).",
  };
}

export function getBookingPaymentDisplay(booking: {
  status: string;
  paymentStatus?: string;
  paidDirectly?: boolean;
  coachName: string;
  coachPaymentMethods?: string[];
  contactEmail?: string;
}) {
  const isCancelled = booking.status === "cancelled";
  const isRefunded = booking.paymentStatus === "refunded";
  const isPaidOnline =
    booking.paymentStatus === "paid" && !booking.paidDirectly;
  const methodsLine = (
    booking.coachPaymentMethods && booking.coachPaymentMethods.length > 0
      ? booking.coachPaymentMethods
      : DEFAULT_DIRECT_METHODS
  ).join(" · ");

  if (isRefunded) {
    return {
      headerSubtext:
        "This reservation was cancelled and a full refund has been initiated.",
      sectionHeading: isPaidOnline ? "Paid Online (Stripe)" : "Payment",
      statusLabel: "Refunded",
      methodsLine: "Returned to original payment method (Stripe)",
      showCoachInstructions: false,
      icsPaymentNote: "Cancelled and refunded.",
    };
  }

  if (isPaidOnline) {
    return {
      headerSubtext: isCancelled
        ? "Your time slot has been released back to the coach's calendar."
        : `Your spot with ${booking.coachName} is confirmed${
            booking.contactEmail ? ` for ${booking.contactEmail}` : ""
          }. Paid online via Stripe — no booking fees for parents.`,
      sectionHeading: "Paid Online (Stripe)",
      statusLabel: isCancelled ? "Cancelled · Paid Online" : "Paid Online ✓",
      methodsLine: "Card or Apple Pay via Stripe · $0 parent booking fee",
      showCoachInstructions: false,
      icsPaymentNote: "Paid online via Stripe.",
    };
  }

  return {
    headerSubtext: isCancelled
      ? "Your time slot has been released back to the coach's calendar."
      : `Your spot with ${booking.coachName} is confirmed${
          booking.contactEmail ? ` for ${booking.contactEmail}` : ""
        }. $0 was charged online — pay your coach directly.`,
    sectionHeading: "Pay Coach Directly",
    statusLabel: isCancelled
      ? "Cancelled"
      : booking.paidDirectly
      ? "Paid Directly ✓"
      : "Due at Lesson",
    methodsLine: `${methodsLine} · $0 parent booking fee`,
    showCoachInstructions: true,
    icsPaymentNote: "Pay coach directly.",
  };
}
