import { NextResponse } from "next/server";
import { z } from "zod";
import { submitAIJob } from "@/features/ai-gateway/service";

/**
 * POST /api/v1/ai/jobs — SRS-019 §12. The one sanctioned entry point for
 * submitting AI work; per API_GUIDELINES.md's Version 2.0 amendment, no
 * other module calls a provider SDK or writes to ai.* directly.
 */

const SubmitJobSchema = z.object({
  featureName: z.string().min(1),
  input: z.record(z.unknown()),
  agentName: z.string().optional(),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = SubmitJobSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: { code: "VALIDATION_ERROR", message: "Invalid request body." } },
      { status: 422 },
    );
  }

  try {
    const job = await submitAIJob(parsed.data);
    return NextResponse.json({ success: true, data: job }, { status: 201 });
  } catch (error) {
    // Per API_GUIDELINES.md — never expose internal error detail to the client.
    console.error("[ai-gateway] submitAIJob failed", error);
    return NextResponse.json(
      { success: false, error: { code: "AI_JOB_FAILED", message: "Unable to submit AI job." } },
      { status: 500 },
    );
  }
}
