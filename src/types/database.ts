/**
 * Hand-written placeholder matching the Phase 1 migrations
 * (supabase/migrations/00000000000001–009). Once a real Supabase project is
 * linked, regenerate this file from the live schema instead of maintaining
 * it by hand:
 *
 *   pnpm supabase gen types typescript --linked > src/types/database.ts
 *
 * Keeping this placeholder reasonably accurate in the meantime is what lets
 * the rest of the codebase (lib/supabase/*.ts) type-check against real
 * table shapes rather than `any`.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: Record<string, never>;
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  core: {
    Tables: {
      companies: {
        Row: {
          id: string;
          name: string;
          tax_code: string | null;
          phone: string | null;
          email: string | null;
          logo_url: string | null;
          website: string | null;
          address: string | null;
          country: string | null;
          status: "active" | "inactive";
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["core"]["Tables"]["companies"]["Row"]> & { name: string };
        Update: Partial<Database["core"]["Tables"]["companies"]["Row"]>;
      };
      branches: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          code: string | null;
          address: string | null;
          country: string | null;
          status: "active" | "inactive";
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["core"]["Tables"]["branches"]["Row"]> & {
          company_id: string;
          name: string;
        };
        Update: Partial<Database["core"]["Tables"]["branches"]["Row"]>;
      };
      roles: {
        Row: {
          id: string;
          name: string;
          display_name: string;
          description: string | null;
          is_system_role: boolean;
          is_ai_actor: boolean;
          cross_branch_visible: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["core"]["Tables"]["roles"]["Row"]> & {
          name: string;
          display_name: string;
        };
        Update: Partial<Database["core"]["Tables"]["roles"]["Row"]>;
      };
      permissions: {
        Row: {
          id: string;
          code: string;
          module: string;
          action: "view" | "create" | "update" | "delete" | "export" | "approve";
          description: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["core"]["Tables"]["permissions"]["Row"]> & {
          code: string;
          module: string;
          action: "view" | "create" | "update" | "delete" | "export" | "approve";
        };
        Update: Partial<Database["core"]["Tables"]["permissions"]["Row"]>;
      };
      role_permissions: {
        Row: {
          id: string;
          role_id: string;
          permission_id: string;
          created_at: string;
          created_by: string | null;
        };
        Insert: Partial<Database["core"]["Tables"]["role_permissions"]["Row"]> & {
          role_id: string;
          permission_id: string;
        };
        Update: Partial<Database["core"]["Tables"]["role_permissions"]["Row"]>;
      };
      users: {
        Row: {
          id: string;
          auth_id: string;
          employee_code: string | null;
          first_name: string | null;
          last_name: string | null;
          full_name: string | null;
          email: string;
          phone: string | null;
          avatar_url: string | null;
          date_of_birth: string | null;
          gender: string | null;
          role_id: string | null;
          branch_id: string | null;
          company_id: string;
          status: "active" | "inactive" | "suspended";
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["core"]["Tables"]["users"]["Row"]> & {
          auth_id: string;
          email: string;
          company_id: string;
        };
        Update: Partial<Database["core"]["Tables"]["users"]["Row"]>;
      };
      settings: {
        Row: {
          id: string;
          company_id: string;
          key: string;
          value: Json;
          description: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
        };
        Insert: Partial<Database["core"]["Tables"]["settings"]["Row"]> & {
          company_id: string;
          key: string;
          value: Json;
        };
        Update: Partial<Database["core"]["Tables"]["settings"]["Row"]>;
      };
      notifications: {
        Row: {
          id: string;
          company_id: string;
          user_id: string | null;
          title: string;
          body: string | null;
          channel: "email" | "sms" | "whatsapp" | "zalo" | "push" | "in_app";
          status: "pending" | "sent" | "failed" | "read";
          sent_at: string | null;
          read_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["core"]["Tables"]["notifications"]["Row"]> & {
          company_id: string;
          title: string;
          channel: "email" | "sms" | "whatsapp" | "zalo" | "push" | "in_app";
        };
        Update: Partial<Database["core"]["Tables"]["notifications"]["Row"]>;
      };
      files: {
        Row: {
          id: string;
          company_id: string;
          owner_type: string;
          owner_id: string;
          bucket: string;
          storage_path: string;
          original_filename: string | null;
          mime_type: string | null;
          size_bytes: number | null;
          uploaded_by: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["core"]["Tables"]["files"]["Row"]> & {
          company_id: string;
          owner_type: string;
          owner_id: string;
          bucket: string;
          storage_path: string;
        };
        Update: Partial<Database["core"]["Tables"]["files"]["Row"]>;
      };
      domain_events: {
        Row: {
          id: string;
          aggregate_id: string;
          aggregate_type: string;
          event_name: string;
          payload: Json;
          sequence_number: number;
          published_by_module: string;
          company_id: string | null;
          created_at: string;
          dispatched_at: string | null;
          attempt_count: number;
          next_retry_at: string | null;
          correlation_id: string | null;
          actor_id: string | null;
          branch_id: string | null;
        };
        Insert: Partial<Database["core"]["Tables"]["domain_events"]["Row"]> & {
          aggregate_id: string;
          aggregate_type: string;
          event_name: string;
          payload: Json;
          sequence_number: number;
          published_by_module: string;
        };
        Update: Partial<Database["core"]["Tables"]["domain_events"]["Row"]>;
      };
      domain_events_dead_letter: {
        Row: {
          id: string;
          original_event_id: string;
          aggregate_id: string;
          event_name: string;
          payload: Json;
          failure_reason: string | null;
          attempt_count: number;
          created_at: string;
          resolved_at: string | null;
          resolved_by: string | null;
        };
        Insert: Partial<Database["core"]["Tables"]["domain_events_dead_letter"]["Row"]> & {
          original_event_id: string;
          aggregate_id: string;
          event_name: string;
          payload: Json;
          attempt_count: number;
        };
        Update: Partial<Database["core"]["Tables"]["domain_events_dead_letter"]["Row"]>;
      };
    };
    Functions: {
      current_company_id: { Args: Record<string, never>; Returns: string };
      current_branch_id: { Args: Record<string, never>; Returns: string };
      current_role_id: { Args: Record<string, never>; Returns: string };
      current_cross_branch_visible: { Args: Record<string, never>; Returns: boolean };
      current_user_id: { Args: Record<string, never>; Returns: string };
      current_role_has_permission: { Args: { p_permission_code: string }; Returns: boolean };
      current_user_context: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          company_id: string;
          branch_id: string | null;
          role_id: string | null;
          role_name: string | null;
          cross_branch_visible: boolean;
        }[];
      };
      assign_user_role: {
        Args: { p_target_user_id: string; p_role_id: string; p_branch_id: string };
        Returns: void;
      };
      replay_dead_letter_event: { Args: { p_dead_letter_id: string }; Returns: void };
    };
    Views: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  audit: {
    Tables: {
      audit_logs: {
        Row: {
          id: string;
          company_id: string | null;
          table_name: string;
          record_id: string;
          user_id: string | null;
          action: "insert" | "update" | "delete" | "soft_delete";
          old_data: Json | null;
          new_data: Json | null;
          ip_address: string | null;
          user_agent: string | null;
          created_at: string;
        };
        Insert: Partial<Database["audit"]["Tables"]["audit_logs"]["Row"]> & {
          table_name: string;
          record_id: string;
          action: "insert" | "update" | "delete" | "soft_delete";
        };
        Update: never; // append-only — see migration 006
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  ai: {
    Tables: {
      ai_agents: {
        Row: {
          id: string;
          name: string;
          display_name: string;
          allowed_actions: Json;
          default_provider: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["ai"]["Tables"]["ai_agents"]["Row"]> & {
          name: string;
          display_name: string;
        };
        Update: Partial<Database["ai"]["Tables"]["ai_agents"]["Row"]>;
      };
      ai_prompts: {
        Row: {
          id: string;
          name: string;
          version: number;
          status: "draft" | "active" | "deprecated";
          content: string;
          created_at: string;
          created_by: string | null;
        };
        Insert: Partial<Database["ai"]["Tables"]["ai_prompts"]["Row"]> & {
          name: string;
          version: number;
          content: string;
        };
        Update: Partial<Database["ai"]["Tables"]["ai_prompts"]["Row"]>;
      };
      ai_jobs: {
        Row: {
          id: string;
          feature_name: string;
          agent_id: string | null;
          requested_by: string | null;
          company_id: string | null;
          status: "queued" | "running" | "completed" | "failed" | "cancelled";
          input: Json;
          output: Json | null;
          error_message: string | null;
          provider: string | null;
          model: string | null;
          prompt_name: string | null;
          prompt_version: number | null;
          created_at: string;
          started_at: string | null;
          completed_at: string | null;
        };
        Insert: Partial<Database["ai"]["Tables"]["ai_jobs"]["Row"]> & {
          feature_name: string;
          input: Json;
        };
        Update: Partial<Database["ai"]["Tables"]["ai_jobs"]["Row"]>;
      };
      ai_logs: {
        Row: {
          id: string;
          job_id: string;
          input_tokens: number | null;
          output_tokens: number | null;
          cost_usd: number | null;
          latency_ms: number | null;
          success: boolean;
          error_message: string | null;
          created_at: string;
        };
        Insert: Partial<Database["ai"]["Tables"]["ai_logs"]["Row"]> & {
          job_id: string;
          success: boolean;
        };
        Update: Partial<Database["ai"]["Tables"]["ai_logs"]["Row"]>;
      };
      ai_usage: {
        Row: {
          id: string;
          job_id: string;
          company_id: string | null;
          branch_id: string | null;
          module: string;
          user_id: string | null;
          cost_usd: number;
          tokens_used: number;
          created_at: string;
        };
        Insert: Partial<Database["ai"]["Tables"]["ai_usage"]["Row"]> & {
          job_id: string;
          module: string;
        };
        Update: Partial<Database["ai"]["Tables"]["ai_usage"]["Row"]>;
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  crm: {
    Tables: {
      leads: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          full_name: string;
          phone: string | null;
          email: string | null;
          source: "facebook" | "tiktok" | "google" | "referral" | "walk_in" | "event" | "partner" | "other";
          source_notes: string | null;
          status: "new" | "contacted" | "consultation" | "qualified" | "closed_lost" | "archived";
          closed_lost_reason: string | null;
          assigned_to: string | null;
          notes: string | null;
          tags: string[];
          next_follow_up_at: string | null;
          utm_source: string | null;
          utm_medium: string | null;
          utm_campaign: string | null;
          campaign_id: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["crm"]["Tables"]["leads"]["Row"]> & {
          company_id: string;
          branch_id: string;
          full_name: string;
          source: "facebook" | "tiktok" | "google" | "referral" | "walk_in" | "event" | "partner" | "other";
        };
        Update: Partial<Database["crm"]["Tables"]["leads"]["Row"]>;
      };
      opportunities: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          lead_id: string | null;
          customer_id: string | null;
          name: string;
          status: "open" | "proposal" | "negotiation" | "verbal_agreement" | "won" | "lost";
          lost_reason: string | null;
          estimated_value: number | null;
          currency: string;
          probability: number;
          assigned_to: string | null;
          expected_close_date: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["crm"]["Tables"]["opportunities"]["Row"]> & {
          company_id: string;
          branch_id: string;
          name: string;
        };
        Update: Partial<Database["crm"]["Tables"]["opportunities"]["Row"]>;
      };
      quotations: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          opportunity_id: string;
          version: number;
          status: "draft" | "pending_approval" | "approved" | "sent" | "viewed" | "accepted" | "rejected" | "expired" | "cancelled";
          rejected_reason: string | null;
          currency: string;
          subtotal: number;
          discount_percent: number;
          discount_amount: number;
          tax_amount: number;
          total_amount: number;
          valid_until: string | null;
          assigned_to: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["crm"]["Tables"]["quotations"]["Row"]> & {
          company_id: string;
          branch_id: string;
          opportunity_id: string;
        };
        Update: Partial<Database["crm"]["Tables"]["quotations"]["Row"]>;
      };
      quotation_items: {
        Row: {
          id: string;
          quotation_id: string;
          product_name: string;
          description: string | null;
          quantity: number;
          unit_price: number;
          line_total: number;
          sort_order: number;
          product_type: "education" | "immigration" | "other";
          course_category: "study_abroad" | "language_center" | null;
          country: string | null;
          created_at: string;
        };
        Insert: Partial<Database["crm"]["Tables"]["quotation_items"]["Row"]> & {
          quotation_id: string;
          product_name: string;
          quantity: number;
          unit_price: number;
          line_total: number;
        };
        Update: Partial<Database["crm"]["Tables"]["quotation_items"]["Row"]>;
      };
      contracts: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          opportunity_id: string;
          contract_number: string | null;
          status: "draft" | "internal_review" | "pending_approval" | "approved" | "sent" | "viewed" | "signed" | "active" | "completed" | "expired" | "cancelled" | "terminated";
          currency: string;
          total_value: number;
          signed_at: string | null;
          signed_by_name: string | null;
          assigned_to: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["crm"]["Tables"]["contracts"]["Row"]> & {
          company_id: string;
          branch_id: string;
          opportunity_id: string;
        };
        Update: Partial<Database["crm"]["Tables"]["contracts"]["Row"]>;
      };
      contract_items: {
        Row: {
          id: string;
          contract_id: string;
          product_name: string;
          description: string | null;
          quantity: number;
          unit_price: number;
          line_total: number;
          product_type: "education" | "immigration" | "other";
          course_category: "study_abroad" | "language_center" | null;
          country: string | null;
          sort_order: number;
          created_at: string;
        };
        Insert: Partial<Database["crm"]["Tables"]["contract_items"]["Row"]> & {
          contract_id: string;
          product_name: string;
          quantity: number;
          unit_price: number;
          line_total: number;
        };
        Update: Partial<Database["crm"]["Tables"]["contract_items"]["Row"]>;
      };
    };
    Views: Record<string, never>;
    Functions: {
      qualify_lead: { Args: { p_lead_id: string }; Returns: string };
      create_lead: {
        Args: {
          p_full_name: string;
          p_phone: string | null;
          p_email: string | null;
          p_source: string;
          p_notes: string | null;
          p_company_id: string;
          p_branch_id: string;
          p_utm_source?: string | null;
          p_utm_medium?: string | null;
          p_utm_campaign?: string | null;
          p_campaign_id?: string | null;
        };
        Returns: string;
      };
      reassign_lead: {
        Args: { p_lead_id: string; p_new_assigned_to: string; p_correlation_id: string | null };
        Returns: void;
      };
      create_quotation_draft: {
        Args: {
          p_opportunity_id: string;
          p_items: Json;
          p_valid_until: string | null;
          p_discount_percent: number | null;
        };
        Returns: string;
      };
      send_quotation: { Args: { p_quotation_id: string; p_correlation_id: string | null }; Returns: void };
      accept_quotation: { Args: { p_quotation_id: string; p_correlation_id: string | null }; Returns: void };
      reject_quotation: {
        Args: { p_quotation_id: string; p_reason: string; p_correlation_id: string | null };
        Returns: void;
      };
      submit_quotation_for_approval: {
        Args: { p_quotation_id: string; p_correlation_id: string | null };
        Returns: void;
      };
      approve_quotation: { Args: { p_quotation_id: string; p_correlation_id: string | null }; Returns: void };
      upsert_draft_contract: { Args: { p_opportunity_id: string; p_items: Json }; Returns: string };
      submit_contract_for_approval: {
        Args: { p_contract_id: string; p_correlation_id: string | null };
        Returns: void;
      };
      approve_contract: { Args: { p_contract_id: string; p_correlation_id: string | null }; Returns: void };
      send_contract: { Args: { p_contract_id: string; p_correlation_id: string | null }; Returns: void };
      mark_contract_signed: {
        Args: { p_contract_id: string; p_signed_by_name: string; p_correlation_id: string | null };
        Returns: void;
      };
      activate_contract: { Args: { p_contract_id: string; p_correlation_id: string | null }; Returns: void };
      complete_contract: { Args: { p_contract_id: string; p_correlation_id: string | null }; Returns: void };
      cancel_contract: {
        Args: { p_contract_id: string; p_reason: string; p_correlation_id: string | null };
        Returns: void;
      };
      update_opportunity_stage: {
        Args: { p_opportunity_id: string; p_new_status: string; p_correlation_id: string | null };
        Returns: void;
      };
      mark_opportunity_won: { Args: { p_opportunity_id: string; p_correlation_id: string | null }; Returns: void };
      mark_opportunity_lost: {
        Args: { p_opportunity_id: string; p_reason: string; p_correlation_id: string | null };
        Returns: void;
      };
      reassign_opportunity: {
        Args: { p_opportunity_id: string; p_new_assigned_to: string; p_correlation_id: string | null };
        Returns: void;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  finance: {
    Tables: {
      invoices: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          contract_id: string;
          opportunity_id: string;
          invoice_number: string;
          status: "issued" | "partially_paid" | "paid" | "overdue" | "cancelled";
          currency: string;
          total_amount: number;
          amount_paid: number;
          issued_at: string;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["finance"]["Tables"]["invoices"]["Row"]> & {
          company_id: string;
          branch_id: string;
          contract_id: string;
          opportunity_id: string;
          invoice_number: string;
          total_amount: number;
        };
        Update: Partial<Database["finance"]["Tables"]["invoices"]["Row"]>;
      };
      payment_schedules: {
        Row: {
          id: string;
          invoice_id: string;
          installment_number: number;
          due_date: string;
          amount: number;
          status: "pending" | "paid" | "overdue";
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["finance"]["Tables"]["payment_schedules"]["Row"]> & {
          invoice_id: string;
          installment_number: number;
          due_date: string;
          amount: number;
        };
        Update: Partial<Database["finance"]["Tables"]["payment_schedules"]["Row"]>;
      };
      payments: {
        Row: {
          id: string;
          invoice_id: string;
          payment_schedule_id: string | null;
          amount: number;
          method: "cash" | "bank_transfer" | "card" | "e_wallet" | "other";
          reference: string | null;
          paid_at: string;
          created_at: string;
          created_by: string | null;
        };
        Insert: Partial<Database["finance"]["Tables"]["payments"]["Row"]> & {
          invoice_id: string;
          amount: number;
        };
        Update: Partial<Database["finance"]["Tables"]["payments"]["Row"]>;
      };
    };
    Views: Record<string, never>;
    Functions: {
      record_payment: {
        Args: {
          p_invoice_id: string;
          p_amount: number;
          p_method: string;
          p_reference: string | null;
          p_payment_schedule_id: string | null;
          p_correlation_id: string | null;
        };
        Returns: string;
      };
      cancel_invoice: {
        Args: { p_invoice_id: string; p_reason: string; p_correlation_id: string | null };
        Returns: void;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  education: {
    Tables: {
      students: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          contract_id: string;
          opportunity_id: string;
          student_code: string;
          full_name: string;
          email: string | null;
          phone: string | null;
          status: "enrolled" | "active" | "completed" | "withdrawn";
          enrolled_at: string;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["education"]["Tables"]["students"]["Row"]> & {
          company_id: string;
          branch_id: string;
          contract_id: string;
          opportunity_id: string;
          student_code: string;
          full_name: string;
        };
        Update: Partial<Database["education"]["Tables"]["students"]["Row"]>;
      };
      enrollments: {
        Row: {
          id: string;
          student_id: string;
          course_name: string;
          status: "enrolled" | "in_progress" | "completed" | "withdrawn";
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["education"]["Tables"]["enrollments"]["Row"]> & {
          student_id: string;
          course_name: string;
        };
        Update: Partial<Database["education"]["Tables"]["enrollments"]["Row"]>;
      };
    };
    Views: Record<string, never>;
    Functions: {
      update_student_status: {
        Args: { p_student_id: string; p_new_status: string; p_reason: string | null; p_correlation_id: string | null };
        Returns: void;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  immigration: {
    Tables: {
      cases: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          contract_id: string;
          opportunity_id: string;
          case_number: string;
          applicant_name: string;
          applicant_email: string | null;
          applicant_phone: string | null;
          status:
            | "case_opened"
            | "document_collection"
            | "application_submitted"
            | "medical"
            | "biometric"
            | "embassy_review"
            | "visa_approved"
            | "visa_rejected"
            | "departure_arranged"
            | "completed"
            | "on_hold"
            | "cancelled"
            | "withdrawn";
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["immigration"]["Tables"]["cases"]["Row"]> & {
          company_id: string;
          branch_id: string;
          contract_id: string;
          opportunity_id: string;
          case_number: string;
          applicant_name: string;
        };
        Update: Partial<Database["immigration"]["Tables"]["cases"]["Row"]>;
      };
    };
    Views: Record<string, never>;
    Functions: {
      update_case_status: {
        Args: { p_case_id: string; p_new_status: string; p_reason: string | null; p_correlation_id: string | null };
        Returns: void;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  documents: {
    Tables: {
      checklist_templates: {
        Row: {
          id: string;
          company_id: string;
          module: "education" | "immigration" | "hr" | "finance" | "partnership";
          name: string;
          description: string | null;
          criteria: Json;
          is_active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["documents"]["Tables"]["checklist_templates"]["Row"]> & {
          company_id: string;
          module: "education" | "immigration" | "hr" | "finance" | "partnership";
          name: string;
        };
        Update: Partial<Database["documents"]["Tables"]["checklist_templates"]["Row"]>;
      };
      checklist_template_items: {
        Row: {
          id: string;
          template_id: string;
          label: string;
          description: string | null;
          document_type: string | null;
          is_required: boolean;
          sort_order: number;
          due_in_days: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["documents"]["Tables"]["checklist_template_items"]["Row"]> & {
          template_id: string;
          label: string;
        };
        Update: Partial<Database["documents"]["Tables"]["checklist_template_items"]["Row"]>;
      };
      checklist_instances: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          module: "education" | "immigration" | "hr" | "finance" | "partnership";
          owner_type: string;
          owner_id: string;
          template_id: string | null;
          status: "in_progress" | "completed" | "cancelled";
          assigned_to: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["documents"]["Tables"]["checklist_instances"]["Row"]> & {
          company_id: string;
          branch_id: string;
          module: "education" | "immigration" | "hr" | "finance" | "partnership";
          owner_type: string;
          owner_id: string;
        };
        Update: Partial<Database["documents"]["Tables"]["checklist_instances"]["Row"]>;
      };
      checklist_instance_items: {
        Row: {
          id: string;
          checklist_instance_id: string;
          template_item_id: string | null;
          label: string;
          description: string | null;
          document_type: string | null;
          is_required: boolean;
          sort_order: number;
          status: "pending" | "uploaded" | "verified" | "rejected";
          rejected_reason: string | null;
          due_date: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["documents"]["Tables"]["checklist_instance_items"]["Row"]> & {
          checklist_instance_id: string;
          label: string;
        };
        Update: Partial<Database["documents"]["Tables"]["checklist_instance_items"]["Row"]>;
      };
      uploaded_files: {
        Row: {
          id: string;
          checklist_instance_item_id: string;
          version: number;
          bucket: string;
          storage_path: string;
          original_filename: string | null;
          mime_type: string | null;
          size_bytes: number | null;
          ai_verification_status: "pending" | "looks_correct" | "flagged" | "not_applicable";
          ai_verification_notes: string | null;
          country: string | null;
          expiry_date: string | null;
          issue_date: string | null;
          tags: string[];
          ocr_status: "not_started" | "processing" | "completed" | "failed";
          ai_indexed: boolean;
          uploaded_by: string | null;
          uploaded_at: string;
          deleted_at: string | null;
        };
        Insert: Partial<Database["documents"]["Tables"]["uploaded_files"]["Row"]> & {
          checklist_instance_item_id: string;
          version: number;
          storage_path: string;
        };
        Update: Partial<Database["documents"]["Tables"]["uploaded_files"]["Row"]>;
      };
      saved_views: {
        Row: {
          id: string;
          company_id: string;
          user_id: string;
          name: string;
          filters: Json;
          columns: Json | null;
          icon: string | null;
          color: string | null;
          is_system: boolean;
          is_default: boolean;
          display_order: number;
          shared: boolean;
          pinned: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["documents"]["Tables"]["saved_views"]["Row"]> & {
          company_id: string;
          user_id: string;
          name: string;
        };
        Update: Partial<Database["documents"]["Tables"]["saved_views"]["Row"]>;
      };
    };
    Views: {
      hub_entries: {
        Row: {
          id: string;
          version: number;
          bucket: string;
          storage_path: string;
          original_filename: string | null;
          mime_type: string | null;
          size_bytes: number | null;
          ai_verification_status: "pending" | "looks_correct" | "flagged" | "not_applicable";
          country: string | null;
          expiry_date: string | null;
          issue_date: string | null;
          tags: string[];
          ocr_status: "not_started" | "processing" | "completed" | "failed";
          ai_indexed: boolean;
          archived: boolean;
          uploaded_by: string | null;
          uploaded_at: string;
          checklist_instance_item_id: string;
          document_label: string;
          document_type: string | null;
          item_status: "pending" | "uploaded" | "verified" | "rejected";
          is_required: boolean;
          checklist_instance_id: string;
          module: string;
          entity_type: string;
          entity_id: string;
          owner_company_id: string;
          owner_branch_id: string;
          entity_name: string | null;
          entity_code: string | null;
        };
      };
    };
    Functions: {
      create_checklist_instance: {
        Args: {
          p_module: string;
          p_owner_type: string;
          p_owner_id: string;
          p_company_id: string;
          p_branch_id: string;
          p_criteria: Json;
          p_assigned_to: string | null;
        };
        Returns: string;
      };
      upload_checklist_document: {
        Args: {
          p_checklist_instance_item_id: string;
          p_storage_path: string;
          p_original_filename: string;
          p_mime_type: string;
          p_size_bytes: number;
          p_correlation_id?: string | null;
        };
        Returns: string;
      };
      record_ai_verification: { Args: { p_uploaded_file_id: string; p_status: string; p_notes: string }; Returns: void };
      verify_checklist_item: {
        Args: { p_checklist_instance_item_id: string; p_correlation_id?: string | null };
        Returns: void;
      };
      reject_checklist_item: {
        Args: { p_checklist_instance_item_id: string; p_reason: string; p_correlation_id?: string | null };
        Returns: void;
      };
      clone_checklist_template: { Args: { p_source_template_id: string; p_new_name: string | null }; Returns: string };
      activate_checklist_template: { Args: { p_template_id: string }; Returns: void };
      delete_uploaded_file: {
        Args: { p_uploaded_file_id: string; p_correlation_id?: string | null };
        Returns: void;
      };
      restore_uploaded_file_version: {
        Args: { p_checklist_instance_item_id: string; p_source_version: number; p_correlation_id?: string | null };
        Returns: string;
      };
      set_uploaded_file_archived: {
        Args: { p_uploaded_file_id: string; p_archived: boolean; p_correlation_id?: string | null };
        Returns: void;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  activities: {
    Tables: {
      activities: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          owner_type: string;
          owner_id: string;
          activity_type: "call" | "email" | "meeting" | "follow_up" | "note" | "task";
          subject: string;
          description: string | null;
          due_at: string | null;
          status: "pending" | "completed" | "cancelled";
          assigned_to: string | null;
          completed_at: string | null;
          completed_by: string | null;
          cancelled_reason: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["activities"]["Tables"]["activities"]["Row"]> & {
          company_id: string;
          branch_id: string;
          owner_type: string;
          owner_id: string;
          activity_type: "call" | "email" | "meeting" | "follow_up" | "note" | "task";
          subject: string;
        };
        Update: Partial<Database["activities"]["Tables"]["activities"]["Row"]>;
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_activity: {
        Args: {
          p_owner_type: string;
          p_owner_id: string;
          p_activity_type: string;
          p_subject: string;
          p_description: string | null;
          p_due_at: string | null;
          p_company_id: string;
          p_branch_id: string;
          p_assigned_to: string | null;
          p_correlation_id: string | null;
        };
        Returns: string;
      };
      complete_activity: { Args: { p_activity_id: string; p_correlation_id: string | null }; Returns: void };
      cancel_activity: {
        Args: { p_activity_id: string; p_reason: string; p_correlation_id: string | null };
        Returns: void;
      };
      reassign_activity: {
        Args: { p_activity_id: string; p_new_assigned_to: string; p_correlation_id: string | null };
        Returns: void;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  partners: {
    Tables: {
      partners: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          partner_type: "agent" | "referral_source" | "affiliate" | "other";
          name: string;
          contact_name: string | null;
          contact_email: string | null;
          contact_phone: string | null;
          status: "active" | "inactive";
          default_commission_rate: number;
          notes: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["partners"]["Tables"]["partners"]["Row"]> & {
          company_id: string;
          branch_id: string;
          partner_type: "agent" | "referral_source" | "affiliate" | "other";
          name: string;
        };
        Update: Partial<Database["partners"]["Tables"]["partners"]["Row"]>;
      };
      universities: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          name: string;
          country: string | null;
          website: string | null;
          contact_name: string | null;
          contact_email: string | null;
          contact_phone: string | null;
          status: "active" | "inactive";
          notes: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["partners"]["Tables"]["universities"]["Row"]> & {
          company_id: string;
          branch_id: string;
          name: string;
        };
        Update: Partial<Database["partners"]["Tables"]["universities"]["Row"]>;
      };
      agreements: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          partner_id: string | null;
          university_id: string | null;
          title: string;
          commission_rate: number;
          start_date: string;
          end_date: string | null;
          status: "draft" | "active" | "expired" | "terminated";
          terms: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["partners"]["Tables"]["agreements"]["Row"]> & {
          company_id: string;
          branch_id: string;
          title: string;
          start_date: string;
        };
        Update: Partial<Database["partners"]["Tables"]["agreements"]["Row"]>;
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_partner: {
        Args: {
          p_partner_type: string;
          p_name: string;
          p_contact_name: string | null;
          p_contact_email: string | null;
          p_contact_phone: string | null;
          p_default_commission_rate: number;
          p_company_id: string;
          p_branch_id: string;
          p_correlation_id: string | null;
        };
        Returns: string;
      };
      create_university: {
        Args: {
          p_name: string;
          p_country: string | null;
          p_website: string | null;
          p_contact_email: string | null;
          p_company_id: string;
          p_branch_id: string;
          p_correlation_id: string | null;
        };
        Returns: string;
      };
      create_agreement: {
        Args: {
          p_partner_id: string | null;
          p_university_id: string | null;
          p_title: string;
          p_commission_rate: number;
          p_start_date: string;
          p_end_date: string | null;
          p_terms: string | null;
          p_company_id: string;
          p_branch_id: string;
          p_correlation_id: string | null;
        };
        Returns: string;
      };
      update_agreement_status: {
        Args: { p_agreement_id: string; p_new_status: string; p_correlation_id: string | null };
        Returns: void;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  marketing: {
    Tables: {
      campaigns: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          name: string;
          channel: "facebook" | "tiktok" | "google" | "email" | "event" | "referral" | "other";
          utm_campaign: string | null;
          status: "draft" | "active" | "paused" | "completed";
          budget: number | null;
          start_date: string | null;
          end_date: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["marketing"]["Tables"]["campaigns"]["Row"]> & {
          company_id: string;
          branch_id: string;
          name: string;
          channel: "facebook" | "tiktok" | "google" | "email" | "event" | "referral" | "other";
        };
        Update: Partial<Database["marketing"]["Tables"]["campaigns"]["Row"]>;
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_campaign: {
        Args: {
          p_name: string;
          p_channel: string;
          p_utm_campaign: string | null;
          p_budget: number | null;
          p_start_date: string | null;
          p_end_date: string | null;
          p_company_id: string;
          p_branch_id: string;
          p_correlation_id: string | null;
        };
        Returns: string;
      };
      update_campaign_status: {
        Args: { p_campaign_id: string; p_new_status: string; p_correlation_id: string | null };
        Returns: void;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  hr: {
    Tables: {
      departments: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          name: string;
          head_user_id: string | null;
          status: "active" | "inactive";
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["hr"]["Tables"]["departments"]["Row"]> & {
          company_id: string;
          branch_id: string;
          name: string;
        };
        Update: Partial<Database["hr"]["Tables"]["departments"]["Row"]>;
      };
      leave_requests: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          user_id: string;
          leave_type: "annual" | "sick" | "unpaid" | "other";
          start_date: string;
          end_date: string;
          reason: string | null;
          status: "pending" | "approved" | "rejected" | "cancelled";
          approved_by: string | null;
          approved_at: string | null;
          rejection_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["hr"]["Tables"]["leave_requests"]["Row"]> & {
          company_id: string;
          branch_id: string;
          user_id: string;
          leave_type: "annual" | "sick" | "unpaid" | "other";
          start_date: string;
          end_date: string;
        };
        Update: Partial<Database["hr"]["Tables"]["leave_requests"]["Row"]>;
      };
      performance_reviews: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          user_id: string;
          reviewer_id: string;
          review_period: string;
          rating: number | null;
          comments: string | null;
          status: "draft" | "submitted" | "acknowledged";
          acknowledged_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["hr"]["Tables"]["performance_reviews"]["Row"]> & {
          company_id: string;
          branch_id: string;
          user_id: string;
          reviewer_id: string;
          review_period: string;
        };
        Update: Partial<Database["hr"]["Tables"]["performance_reviews"]["Row"]>;
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_department: {
        Args: { p_name: string; p_head_user_id: string | null; p_company_id: string; p_branch_id: string; p_correlation_id: string | null };
        Returns: string;
      };
      submit_leave_request: {
        Args: {
          p_leave_type: string;
          p_start_date: string;
          p_end_date: string;
          p_reason: string | null;
          p_company_id: string;
          p_branch_id: string;
          p_correlation_id: string | null;
        };
        Returns: string;
      };
      decide_leave_request: {
        Args: { p_leave_id: string; p_approve: boolean; p_rejection_reason: string | null; p_correlation_id: string | null };
        Returns: void;
      };
      cancel_leave_request: { Args: { p_leave_id: string; p_correlation_id: string | null }; Returns: void };
      create_performance_review: {
        Args: {
          p_user_id: string;
          p_review_period: string;
          p_rating: number | null;
          p_comments: string | null;
          p_company_id: string;
          p_branch_id: string;
          p_correlation_id: string | null;
        };
        Returns: string;
      };
      submit_performance_review: { Args: { p_review_id: string; p_correlation_id: string | null }; Returns: void };
      acknowledge_performance_review: { Args: { p_review_id: string; p_correlation_id: string | null }; Returns: void };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
  automation: {
    Tables: {
      rules: {
        Row: {
          id: string;
          company_id: string;
          branch_id: string;
          name: string;
          trigger_event: string;
          action_type: "create_task" | "create_reminder" | "send_email";
          action_config: Json;
          status: "active" | "inactive";
          created_at: string;
          updated_at: string;
          created_by: string | null;
          updated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: Partial<Database["automation"]["Tables"]["rules"]["Row"]> & {
          company_id: string;
          branch_id: string;
          name: string;
          trigger_event: string;
          action_type: "create_task" | "create_reminder" | "send_email";
        };
        Update: Partial<Database["automation"]["Tables"]["rules"]["Row"]>;
      };
      execution_log: {
        Row: {
          id: string;
          rule_id: string;
          triggered_by_event_id: string | null;
          status: "success" | "failed" | "skipped";
          details: string | null;
          created_at: string;
        };
        Insert: Partial<Database["automation"]["Tables"]["execution_log"]["Row"]> & {
          rule_id: string;
          status: "success" | "failed" | "skipped";
        };
        Update: Partial<Database["automation"]["Tables"]["execution_log"]["Row"]>;
      };
      email_outbox: {
        Row: {
          id: string;
          rule_id: string | null;
          company_id: string;
          recipient: string | null;
          subject: string | null;
          body: string | null;
          status: "queued" | "sent" | "failed";
          created_at: string;
        };
        Insert: Partial<Database["automation"]["Tables"]["email_outbox"]["Row"]> & { company_id: string };
        Update: Partial<Database["automation"]["Tables"]["email_outbox"]["Row"]>;
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_rule: {
        Args: {
          p_name: string;
          p_trigger_event: string;
          p_action_type: string;
          p_action_config: Json;
          p_company_id: string;
          p_branch_id: string;
          p_correlation_id: string | null;
        };
        Returns: string;
      };
      toggle_rule: {
        Args: { p_rule_id: string; p_new_status: string; p_correlation_id: string | null };
        Returns: void;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
