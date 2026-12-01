import { NextRequest, NextResponse } from "next/server";
import {
  dbGetBookingById,
  dbGetCoachById,
  dbUpdateBooking,
} from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const booking = await dbGetBookingById(id);

  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  return NextResponse.json({ booking });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const existing = await dbGetBookingById(id);
  if (!existing) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const body = (await request.json()) as { action?: string; note?: string };
  if (body.action === "cancel") {
    const updated = await dbUpdateBooking(existing.id, {
      status: "cancelled",
      paymentStatus: "cancelled",
    });
    return NextResponse.json({ booking: updated });
  }

  if (body.action === "toggle_paid" || body.action === "toggle_flag") {
    const auth = await verifyRequestUser(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const bookingCoach = await dbGetCoachById(existing.coachId);
    const ownsBooking =
      auth.isAdmin ||
      auth.linkedCoachId === existing.coachId ||
      (bookingCoach &&
        bookingCoach.email.trim().toLowerCase() === auth.email);
    if (!ownsBooking) {
      return NextResponse.json(
        { error: "Forbidden: only the assigned coach or admin can update payment/flag status." },
        { status: 403 }
      );
    }
  }

  if (body.action === "toggle_paid") {
    const updated = await dbUpdateBooking(existing.id, {
      paidDirectly: !existing.paidDirectly,
      nonPaymentFlagged: !existing.paidDirectly
        ? false
        : existing.nonPaymentFlagged,
    });
    return NextResponse.json({ booking: updated });
  }

  if (body.action === "toggle_flag") {
    const nextFlag = !existing.nonPaymentFlagged;
    const updated = await dbUpdateBooking(existing.id, {
      nonPaymentFlagged: nextFlag,
      nonPaymentNote: nextFlag
        ? body.note?.trim() || "Unpaid / no-show flagged by coach"
        : undefined,
      paidDirectly: nextFlag ? false : existing.paidDirectly,
    });
    return NextResponse.json({ booking: updated });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
