import { createClient } from "@/lib/supabase/server";
import type { Partner, University, Agreement } from "./types";

function toPartner(row: {
  id: string;
  partner_type: Partner["partnerType"];
  name: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  status: Partner["status"];
  default_commission_rate: number;
  notes: string | null;
  created_at: string;
}): Partner {
  return {
    id: row.id,
    partnerType: row.partner_type,
    name: row.name,
    contactName: row.contact_name,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    status: row.status,
    defaultCommissionRate: row.default_commission_rate,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

const PARTNER_COLUMNS =
  "id, partner_type, name, contact_name, contact_email, contact_phone, status, default_commission_rate, notes, created_at";

export async function getPartners(): Promise<Partner[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("partners")
    .from("partners")
    .select(PARTNER_COLUMNS)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to load Partners: ${error.message}`);
  return (data ?? []).map(toPartner);
}

export async function getPartner(partnerId: string): Promise<Partner | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("partners")
    .from("partners")
    .select(PARTNER_COLUMNS)
    .eq("id", partnerId)
    .maybeSingle();

  if (error) throw new Error(`Failed to load Partner: ${error.message}`);
  return data ? toPartner(data) : null;
}

function toUniversity(row: {
  id: string;
  name: string;
  country: string | null;
  website: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  status: University["status"];
  notes: string | null;
  created_at: string;
}): University {
  return {
    id: row.id,
    name: row.name,
    country: row.country,
    website: row.website,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

const UNIVERSITY_COLUMNS = "id, name, country, website, contact_email, contact_phone, status, notes, created_at";

export async function getUniversities(): Promise<University[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("partners")
    .from("universities")
    .select(UNIVERSITY_COLUMNS)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to load Universities: ${error.message}`);
  return (data ?? []).map(toUniversity);
}

export async function getUniversity(universityId: string): Promise<University | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("partners")
    .from("universities")
    .select(UNIVERSITY_COLUMNS)
    .eq("id", universityId)
    .maybeSingle();

  if (error) throw new Error(`Failed to load University: ${error.message}`);
  return data ? toUniversity(data) : null;
}

function toAgreement(row: {
  id: string;
  partner_id: string | null;
  university_id: string | null;
  title: string;
  commission_rate: number;
  start_date: string;
  end_date: string | null;
  status: Agreement["status"];
  terms: string | null;
  created_at: string;
}): Agreement {
  return {
    id: row.id,
    partnerId: row.partner_id,
    universityId: row.university_id,
    title: row.title,
    commissionRate: row.commission_rate,
    startDate: row.start_date,
    endDate: row.end_date,
    status: row.status,
    terms: row.terms,
    createdAt: row.created_at,
  };
}

const AGREEMENT_COLUMNS =
  "id, partner_id, university_id, title, commission_rate, start_date, end_date, status, terms, created_at";

export async function getAgreementsForPartner(partnerId: string): Promise<Agreement[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("partners")
    .from("agreements")
    .select(AGREEMENT_COLUMNS)
    .eq("partner_id", partnerId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to load Agreements: ${error.message}`);
  return (data ?? []).map(toAgreement);
}

export async function getAgreementsForUniversity(universityId: string): Promise<Agreement[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("partners")
    .from("agreements")
    .select(AGREEMENT_COLUMNS)
    .eq("university_id", universityId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to load Agreements: ${error.message}`);
  return (data ?? []).map(toAgreement);
}
