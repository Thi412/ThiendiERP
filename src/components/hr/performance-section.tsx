"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import type { PerformanceReview } from "@/features/hr/types";
import { PERFORMANCE_STATUS_BADGE_VARIANT } from "@/features/hr/types";
import { submitPerformanceReview, acknowledgePerformanceReview } from "@/features/hr/actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

function ReviewRow({ review, currentUserId }: { review: PerformanceReview; currentUserId: string }) {
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function submit() {
    startTransition(async () => {
      const result = await submitPerformanceReview(review.id);
      if (result.success) {
        toast({ title: "Review submitted", variant: "success" });
        router.refresh();
      } else {
        toast({ title: "Could not submit", description: result.error, variant: "danger" });
      }
    });
  }

  function acknowledge() {
    startTransition(async () => {
      const result = await acknowledgePerformanceReview(review.id);
      if (result.success) {
        toast({ title: "Review acknowledged", variant: "success" });
        router.refresh();
      } else {
        toast({ title: "Could not acknowledge", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2 border-b border-border py-3 last:border-b-0">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium">{review.reviewPeriod}</p>
          {review.rating !== null && <p className="text-caption text-neutral-500">Rating: {review.rating}/5</p>}
          {review.comments && <p className="text-small text-neutral-700">{review.comments}</p>}
        </div>
        <Badge variant={PERFORMANCE_STATUS_BADGE_VARIANT[review.status]}>{review.status}</Badge>
      </div>
      {review.status === "draft" && review.reviewerId === currentUserId && (
        <Button size="sm" disabled={isPending} onClick={submit} className="self-start">
          Submit to Employee
        </Button>
      )}
      {review.status === "submitted" && review.userId === currentUserId && (
        <Button size="sm" disabled={isPending} onClick={acknowledge} className="self-start">
          Acknowledge
        </Button>
      )}
    </div>
  );
}

export function PerformanceSection({
  reviews,
  currentUserId,
}: {
  reviews: PerformanceReview[];
  currentUserId: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Performance Reviews</CardTitle>
      </CardHeader>
      <CardContent>
        {reviews.length === 0 ? (
          <p className="text-small text-neutral-500">No Performance Reviews yet.</p>
        ) : (
          <div>
            {reviews.map((r) => (
              <ReviewRow key={r.id} review={r} currentUserId={currentUserId} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
