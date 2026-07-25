import { NextResponse } from "next/server";
import { getAIJob } from "@/features/ai-gateway/service";

/** GET /api/v1/ai/jobs/{id} — poll job status/result (SRS-019 §12). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const job = await getAIJob(id);

    if (!job) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "AI job not found." } },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, data: job });
  } catch (error) {
    console.error("[ai-gateway] getAIJob failed", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Unable to fetch AI job." } },
      { status: 500 },
    );
  }
}
