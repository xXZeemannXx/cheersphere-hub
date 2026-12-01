import { NextResponse } from "next/server";
import { dbListAllServices } from "@/lib/supabaseDb";

export async function GET() {
  const services = await dbListAllServices();
  return NextResponse.json({ services });
}
