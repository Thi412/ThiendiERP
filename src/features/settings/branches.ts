import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/**
 * Branch CRUD — SRS-024 §7 (Multi-Branch & Multi-Company Administration).
 * Company creation itself (multi-tenant bootstrap) remains out of scope —
 * only editing the caller's own Company and managing its Branches.
 */

export interface Branch {
  id: string;
  name: string;
  code: string | null;
  country: string | null;
  status: "active" | "inactive";
}

export interface Company {
  id: string;
  name: string;
  taxCode: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  country: string | null;
}

export const CreateBranchSchema = z.object({
  name: z.string().min(2, "Enter a branch name."),
  code: z.string().optional(),
  country: z.string().optional(),
});

export type CreateBranchInput = z.infer<typeof CreateBranchSchema>;

export async function getBranches(): Promise<Branch[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("branches")
    .select("id, name, code, country, status")
    .order("name");

  if (error) {
    throw new Error(`Failed to load Branches: ${error.message}`);
  }

  return data ?? [];
}

export async function getCompany(): Promise<Company | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("companies")
    .select("id, name, tax_code, phone, email, website, address, country")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load Company: ${error.message}`);
  }

  if (!data) return null;

  return {
    id: data.id,
    name: data.name,
    taxCode: data.tax_code,
    phone: data.phone,
    email: data.email,
    website: data.website,
    address: data.address,
    country: data.country,
  };
}
