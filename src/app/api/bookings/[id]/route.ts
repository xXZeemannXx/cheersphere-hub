import { NextRequest, NextResponse } from "next/server";
import {
  dbGetBookingById,
  dbGetCoachById,
  dbUpdateBooking,
} from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";
import { addMinutes } from "@/lib/availability";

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

  const body = (await request.json()) as {
    action?: string;
    note?: string;
    date?: string;
    startTime?: string;
  };
  if (body.action === "cancel") {
    const updated = await dbUpdateBooking(existing.id, {
      status: "cancelled",
      paymentStatus: "cancelled",
    });
    return NextResponse.json({ booking: updated });
  }

  if (
    body.action === "toggle_paid" ||
    body.action === "toggle_flag" ||
    body.action === "reschedule"
  ) {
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
        { error: "Forbidden: only the assigned coach or admin can modify this booking." },
        { status: 403 }
      );
    }
  }

  if (body.action === "reschedule") {
    const nextDate = body.date?.trim() || existing.date;
    const nextStart = body.startTime?.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate) || !nextStart || !/^\d{2}:\d{2}$/.test(nextStart)) {
      return NextResponse.json(
        { error: "Valid date (YYYY-MM-DD) and startTime (HH:mm) are required." },
        { status: 400 }
      );
    }
    const nextEnd = addMinutes(nextStart, existing.durationMinutes || 60);
    const updated = await dbUpdateBooking(existing.id, {
      date: nextDate,
      startTime: nextStart,
      endTime: nextEnd,
      rescheduledFrom: {
        date: existing.date,
        startTime: existing.startTime,
        endTime: existing.endTime,
        updatedAt: new Date().toISOString(),
      },
    });
    return NextResponse.json({ booking: updated });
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
