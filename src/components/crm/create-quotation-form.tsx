"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createQuotation } from "@/features/crm/quotations/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

interface ItemRow {
  productName: string;
  description: string;
  quantity: string;
  unitPrice: string;
  productType: "education" | "immigration" | "other";
  courseCategory: "study_abroad" | "language_center" | "";
  country: string;
}

const EMPTY_ROW: ItemRow = {
  productName: "",
  description: "",
  quantity: "1",
  unitPrice: "0",
  productType: "other",
  courseCategory: "",
  country: "",
};

/**
 * Create Quotation — SRS-014 (amended) §11. Line items are managed as
 * local React state (add/remove row) rather than raw FormData, since
 * Server Actions can be called directly with a structured JS argument
 * (features/crm/quotations/actions.ts's createQuotation) — no need to
 * serialize an array into a hidden field.
 */
export function CreateQuotationForm({ opportunityId }: { opportunityId: string }) {
  const [items, setItems] = useState<ItemRow[]>([{ ...EMPTY_ROW }]);
  const [discountPercent, setDiscountPercent] = useState("0");
  const [validUntil, setValidUntil] = useState("");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function updateItem(index: number, field: keyof ItemRow, value: string) {
    setItems((current) =>
      current.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  function addRow() {
    setItems((current) => [...current, { ...EMPTY_ROW }]);
  }

  function removeRow(index: number) {
    setItems((current) => current.filter((_, i) => i !== index));
  }

  function handleSubmit() {
    startTransition(async () => {
      const result = await createQuotation({
        opportunityId,
        validUntil,
        discountPercent: Number(discountPercent) || 0,
        items: items.map((row) => ({
          productName: row.productName,
          description: row.description,
          quantity: Number(row.quantity) || 0,
          unitPrice: Number(row.unitPrice) || 0,
          productType: row.productType,
          courseCategory: row.productType === "education" && row.courseCategory ? row.courseCategory : undefined,
          country: row.productType === "education" && row.courseCategory === "study_abroad" && row.country ? row.country : undefined,
        })),
      });

      if (result.success) {
        toast({ title: "Quotation created", variant: "success" });
        setItems([{ ...EMPTY_ROW }]);
        router.refresh();
      } else {
        toast({ title: "Could not create Quotation", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="text-h4 font-semibold">New Quotation</h3>

      <div className="flex flex-col gap-2">
        {items.map((row, index) => (
          <div key={index} className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_auto] gap-2">
            <Input
              placeholder="Product/service"
              value={row.productName}
              onChange={(e) => updateItem(index, "productName", e.target.value)}
            />
            <Input
              type="number"
              placeholder="Qty"
              value={row.quantity}
              onChange={(e) => updateItem(index, "quantity", e.target.value)}
            />
            <Input
              type="number"
              placeholder="Unit price"
              value={row.unitPrice}
              onChange={(e) => updateItem(index, "unitPrice", e.target.value)}
            />
            <select
              value={row.productType}
              onChange={(e) => updateItem(index, "productType", e.target.value)}
              className="h-9 rounded-md border border-border bg-background px-2 text-small outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="education">Education</option>
              <option value="immigration">Immigration</option>
              <option value="other">Other</option>
            </select>
            {row.productType === "education" ? (
              <select
                value={row.courseCategory}
                onChange={(e) => updateItem(index, "courseCategory", e.target.value)}
                className="h-9 rounded-md border border-border bg-background px-2 text-small outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Program type...</option>
                <option value="study_abroad">Study Abroad</option>
                <option value="language_center">Language Center (e.g. Chinese)</option>
              </select>
            ) : (
              <div />
            )}
            {row.productType === "education" && row.courseCategory === "study_abroad" ? (
              <select
                value={row.country}
                onChange={(e) => updateItem(index, "country", e.target.value)}
                className="h-9 rounded-md border border-border bg-background px-2 text-small outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Country...</option>
                <option value="Canada">Canada</option>
                <option value="France">France</option>
                <option value="Belgium">Belgium</option>
                <option value="Taiwan">Taiwan</option>
              </select>
            ) : (
              <div />
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => removeRow(index)}
              disabled={items.length === 1}
            >
              ✕
            </Button>
          </div>
        ))}
      </div>

      <Button type="button" variant="outline" size="sm" onClick={addRow} className="self-start">
        + Add line item
      </Button>

      <div className="flex gap-4">
        <div className="flex flex-col gap-1">
          <label className="text-small font-medium">Discount %</label>
          <Input
            type="number"
            value={discountPercent}
            onChange={(e) => setDiscountPercent(e.target.value)}
            className="w-24"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-small font-medium">Valid until</label>
          <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
        </div>
      </div>

      <Button type="button" onClick={handleSubmit} disabled={isPending} className="self-start">
        {isPending ? "Creating..." : "Create Quotation"}
      </Button>
    </div>
  );
}
