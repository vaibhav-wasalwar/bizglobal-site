import { NextResponse } from "next/server";
import { getPlans } from "@/lib/plans";

export const revalidate = 300;

export async function GET() {
  return NextResponse.json(await getPlans());
}
