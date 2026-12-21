export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      active_commercial_lot_claims: {
        Row: {
          deal_id: string
          edition_id: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          deal_id: string
          edition_id: string
          space_id: string
        }
        Update: {
          deal_id?: string
          edition_id?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "active_commercial_lot_claims_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_facts_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "active_commercial_lot_claims_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "active_commercial_lot_claims_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "active_commercial_lot_claims_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "active_commercial_lot_claims_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "active_commercial_lot_claims_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_status_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "active_commercial_lot_claims_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id", "edition_id"]
          },
        ]
      }
      activities: {
        Row: {
          all_day: boolean
          assignee_id: string | null
          category_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_at: string | null
          edition_id: string
          end_at: string | null
          id: string
          idempotency_key: string | null
          kind: string
          location: string | null
          related_id: string | null
          related_type: string | null
          start_at: string | null
          status: Database["public"]["Enums"]["activity_status"]
          title: string
          updated_at: string
          version: number
          activity_notify_snapshot: Json | null
        }
        ComputedFields: "activity_notify_snapshot"
        Insert: {
          all_day?: boolean
          assignee_id?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          edition_id: string
          end_at?: string | null
          id?: string
          idempotency_key?: string | null
          kind?: string
          location?: string | null
          related_id?: string | null
          related_type?: string | null
          start_at?: string | null
          status?: Database["public"]["Enums"]["activity_status"]
          title: string
          updated_at?: string
          version?: number
        }
        Update: {
          all_day?: boolean
          assignee_id?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          edition_id?: string
          end_at?: string | null
          id?: string
          idempotency_key?: string | null
          kind?: string
          location?: string | null
          related_id?: string | null
          related_type?: string | null
          start_at?: string | null
          status?: Database["public"]["Enums"]["activity_status"]
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "activities_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "activity_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_assignee_tx_marks: {
        Row: {
          activity_id: string
          created_at: string
          profile_id: string
          txid: number
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          created_at?: string
          profile_id: string
          txid: number
        }
        Update: {
          activity_id?: string
          created_at?: string
          profile_id?: string
          txid?: number
        }
        Relationships: []
      }
      activity_assignees: {
        Row: {
          activity_id: string
          created_at: string
          is_primary: boolean
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          created_at?: string
          is_primary?: boolean
          profile_id: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          is_primary?: boolean
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_assignees_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_assignees_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_categories: {
        Row: {
          created_at: string
          edition_id: string
          id: string
          is_active: boolean
          name: string
          slug: string
          source: string | null
          updated_at: string
          verified_on: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edition_id: string
          id?: string
          is_active?: boolean
          name: string
          slug: string
          source?: string | null
          updated_at?: string
          verified_on?: string | null
        }
        Update: {
          created_at?: string
          edition_id?: string
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          source?: string | null
          updated_at?: string
          verified_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_categories_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_commissions: {
        Row: {
          activity_id: string
          commission_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          commission_id: string
          created_at?: string
        }
        Update: {
          activity_id?: string
          commission_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_commissions_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_commissions_commission_id_fkey"
            columns: ["commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_people: {
        Row: {
          activity_id: string
          edition_id: string
          is_primary: boolean
          person_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          edition_id: string
          is_primary?: boolean
          person_id: string
        }
        Update: {
          activity_id?: string
          edition_id?: string
          is_primary?: boolean
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_people_edition_id_activity_id_fkey"
            columns: ["edition_id", "activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["edition_id", "id"]
          },
          {
            foreignKeyName: "activity_people_edition_id_person_id_fkey"
            columns: ["edition_id", "person_id"]
            isOneToOne: false
            referencedRelation: "eco_roster"
            referencedColumns: ["edition_id", "person_id"]
          },
        ]
      }
      activity_reminder_deliveries: {
        Row: {
          activity_id: string
          created_at: string
          profile_id: string
          start_at: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          created_at?: string
          profile_id: string
          start_at: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          profile_id?: string
          start_at?: string
        }
        Relationships: []
      }
      activity_versions: {
        Row: {
          activity_id: string
          actor: string | null
          created_at: string
          id: string
          snapshot: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          actor?: string | null
          created_at?: string
          id?: string
          snapshot: NonNullable<Json>
          version: number
        }
        Update: {
          activity_id?: string
          actor?: string | null
          created_at?: string
          id?: string
          snapshot?: NonNullable<Json>
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "activity_versions_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_push_deliveries: {
        Row: {
          accepted_at: string | null
          activity_id: string
          attempted_at: string | null
          attempts: number
          channel: string
          created_at: string
          device_id: string | null
          event_id: string | null
          id: string
          kind: string
          lease_id: string | null
          lease_until: string | null
          next_attempt_at: string
          profile_id: string
          provider_receipt: string | null
          reason: string | null
          start_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          activity_id: string
          attempted_at?: string | null
          attempts?: number
          channel?: string
          created_at?: string
          device_id?: string | null
          event_id?: string | null
          id?: string
          kind: string
          lease_id?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          profile_id: string
          provider_receipt?: string | null
          reason?: string | null
          start_at?: string | null
          status?: string
        }
        Update: {
          accepted_at?: string | null
          activity_id?: string
          attempted_at?: string | null
          attempts?: number
          channel?: string
          created_at?: string
          device_id?: string | null
          event_id?: string | null
          id?: string
          kind?: string
          lease_id?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          profile_id?: string
          provider_receipt?: string | null
          reason?: string | null
          start_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_push_deliveries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "notification_events"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor: string | null
          changes: Json | null
          created_at: string
          id: number
          record_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          changes?: Json | null
          created_at?: string
          id?: never
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor?: string | null
          changes?: Json | null
          created_at?: string
          id?: never
          record_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      checklist_templates: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          items: NonNullable<Json>
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          items?: NonNullable<Json>
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          items?: NonNullable<Json>
          name?: string
        }
        Relationships: []
      }
      commercial_area_assignments: {
        Row: {
          edition_id: string
          environment_id: string
          group_key: string
          lot_code: string
          policy_version: number
          previous_plan_m2: number | null
          previous_space_m2: number | null
          source_code: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          edition_id: string
          environment_id: string
          group_key: string
          lot_code: string
          policy_version: number
          previous_plan_m2?: number | null
          previous_space_m2?: number | null
          source_code: string
          space_id: string
        }
        Update: {
          edition_id?: string
          environment_id?: string
          group_key?: string
          lot_code?: string
          policy_version?: number
          previous_plan_m2?: number | null
          previous_space_m2?: number | null
          source_code?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_area_assignments_edition_id_environment_id_fkey"
            columns: ["edition_id", "environment_id"]
            isOneToOne: false
            referencedRelation: "pavilion_environments"
            referencedColumns: ["edition_id", "id"]
          },
          {
            foreignKeyName: "commercial_area_assignments_edition_id_policy_version_grou_fkey"
            columns: ["edition_id", "policy_version", "group_key"]
            isOneToOne: false
            referencedRelation: "commercial_area_groups"
            referencedColumns: ["edition_id", "policy_version", "group_key"]
          },
          {
            foreignKeyName: "commercial_area_assignments_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "commercial_area_assignments_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_status_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "commercial_area_assignments_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id", "edition_id"]
          },
        ]
      }
      commercial_area_groups: {
        Row: {
          document_codes: number[]
          edition_id: string
          evidence: NonNullable<Json>
          group_key: string
          individual_m2: number | null
          matched_codes: string[]
          pavilion_number: number
          policy_version: number
          source_name: string
          source_revision_id: string
          source_sha256: string
          total_m2: number | null
          validation_state: string
        }
        ComputedFields: never
        Insert: {
          document_codes: number[]
          edition_id: string
          evidence: NonNullable<Json>
          group_key: string
          individual_m2?: never
          matched_codes: string[]
          pavilion_number: number
          policy_version: number
          source_name: string
          source_revision_id: string
          source_sha256: string
          total_m2?: number | null
          validation_state: string
        }
        Update: {
          document_codes?: number[]
          edition_id?: string
          evidence?: NonNullable<Json>
          group_key?: string
          individual_m2?: never
          matched_codes?: string[]
          pavilion_number?: number
          policy_version?: number
          source_name?: string
          source_revision_id?: string
          source_sha256?: string
          total_m2?: number | null
          validation_state?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_area_groups_edition_id_policy_version_fkey"
            columns: ["edition_id", "policy_version"]
            isOneToOne: false
            referencedRelation: "commercial_pricing_policies"
            referencedColumns: ["edition_id", "version"]
          },
          {
            foreignKeyName: "commercial_area_groups_source_revision_id_edition_id_fkey"
            columns: ["source_revision_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "pavilion_plan_revisions"
            referencedColumns: ["id", "edition_id"]
          },
        ]
      }
      commercial_contract_terms: {
        Row: {
          company_id: string
          contract_id: string
          discount_application_condition: string | null
          discount_basis_points: number | null
          discount_evidence: string | null
          discount_modality: string | null
          edition_id: string
          fee_evidence: string | null
          fees: NonNullable<Json>
          mixed_treatment: string | null
          policy_version: number
          recorded_at: string
          recorded_by: string
          space_ids: string[]
          version: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          contract_id: string
          discount_application_condition?: string | null
          discount_basis_points?: number | null
          discount_evidence?: string | null
          discount_modality?: string | null
          edition_id: string
          fee_evidence?: string | null
          fees: NonNullable<Json>
          mixed_treatment?: string | null
          policy_version: number
          recorded_at?: string
          recorded_by: string
          space_ids: string[]
          version: number
        }
        Update: {
          company_id?: string
          contract_id?: string
          discount_application_condition?: string | null
          discount_basis_points?: number | null
          discount_evidence?: string | null
          discount_modality?: string | null
          edition_id?: string
          fee_evidence?: string | null
          fees?: NonNullable<Json>
          mixed_treatment?: string | null
          policy_version?: number
          recorded_at?: string
          recorded_by?: string
          space_ids?: string[]
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "commercial_contract_terms_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_contract_terms_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_contract_terms_contract_id_edition_id_policy_ve_fkey"
            columns: ["contract_id", "edition_id", "policy_version"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id", "edition_id", "pricing_policy_version"]
          },
          {
            foreignKeyName: "commercial_contract_terms_edition_id_policy_version_discou_fkey"
            columns: ["edition_id", "policy_version", "discount_modality"]
            isOneToOne: false
            referencedRelation: "commercial_discount_rules"
            referencedColumns: ["edition_id", "policy_version", "modality"]
          },
        ]
      }
      commercial_control_evidence: {
        Row: {
          area_m2: number
          batch: string
          edition_id: string
          formula: string | null
          kind: string
          plan_revision_id: string | null
          plan_sha256: string
          quoted_cents: number | null
          rate_cents: number
          recorded_at: string
          recorded_by: unknown
          sheet: string
          source_code: string
          source_name: string
          source_row: number
          source_sha256: string
          space_ids: string[]
        }
        ComputedFields: never
        Insert: {
          area_m2: number
          batch: string
          edition_id: string
          formula?: string | null
          kind: string
          plan_revision_id?: string | null
          plan_sha256: string
          quoted_cents?: number | null
          rate_cents: number
          recorded_at?: string
          recorded_by?: unknown
          sheet: string
          source_code: string
          source_name: string
          source_row: number
          source_sha256: string
          space_ids: string[]
        }
        Update: {
          area_m2?: number
          batch?: string
          edition_id?: string
          formula?: string | null
          kind?: string
          plan_revision_id?: string | null
          plan_sha256?: string
          quoted_cents?: number | null
          rate_cents?: number
          recorded_at?: string
          recorded_by?: unknown
          sheet?: string
          source_code?: string
          source_name?: string
          source_row?: number
          source_sha256?: string
          space_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "commercial_control_evidence_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_control_evidence_plan_revision_id_edition_id_fkey"
            columns: ["plan_revision_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "pavilion_plan_revisions"
            referencedColumns: ["id", "edition_id"]
          },
        ]
      }
      commercial_corner_reviews: {
        Row: {
          classification: string
          edition_id: string
          evidence: string
          lot_number: number
          reviewed_at: string
          reviewed_by: string
          revision: number
        }
        ComputedFields: never
        Insert: {
          classification: string
          edition_id: string
          evidence: string
          lot_number: number
          reviewed_at?: string
          reviewed_by: string
          revision: number
        }
        Update: {
          classification?: string
          edition_id?: string
          evidence?: string
          lot_number?: number
          reviewed_at?: string
          reviewed_by?: string
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "commercial_corner_reviews_edition_id_lot_number_fkey"
            columns: ["edition_id", "lot_number"]
            isOneToOne: false
            referencedRelation: "commercial_external_geometry"
            referencedColumns: ["edition_id", "lot_number"]
          },
        ]
      }
      commercial_discount_rules: {
        Row: {
          application_condition: string
          basis_points: number
          edition_id: string
          eligibility: string
          modality: string
          policy_version: number
        }
        ComputedFields: never
        Insert: {
          application_condition: string
          basis_points: number
          edition_id: string
          eligibility: string
          modality: string
          policy_version: number
        }
        Update: {
          application_condition?: string
          basis_points?: number
          edition_id?: string
          eligibility?: string
          modality?: string
          policy_version?: number
        }
        Relationships: [
          {
            foreignKeyName: "commercial_discount_rules_edition_id_policy_version_fkey"
            columns: ["edition_id", "policy_version"]
            isOneToOne: false
            referencedRelation: "commercial_pricing_policies"
            referencedColumns: ["edition_id", "version"]
          },
        ]
      }
      commercial_external_geometry: {
        Row: {
          declared_area_m2: number | null
          edition_id: string
          evidence: NonNullable<Json>
          geometry_id: string
          lot_number: number
          observed_classification: string
          source_sha256: string
        }
        ComputedFields: never
        Insert: {
          declared_area_m2?: number | null
          edition_id: string
          evidence: NonNullable<Json>
          geometry_id: string
          lot_number: number
          observed_classification: string
          source_sha256: string
        }
        Update: {
          declared_area_m2?: number | null
          edition_id?: string
          evidence?: NonNullable<Json>
          geometry_id?: string
          lot_number?: number
          observed_classification?: string
          source_sha256?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_external_geometry_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_external_space_links: {
        Row: {
          edition_id: string
          evidence: string
          linked_at: string
          linked_by: string | null
          lot_number: number
          space_id: string
        }
        ComputedFields: never
        Insert: {
          edition_id: string
          evidence: string
          linked_at?: string
          linked_by?: string | null
          lot_number: number
          space_id: string
        }
        Update: {
          edition_id?: string
          evidence?: string
          linked_at?: string
          linked_by?: string | null
          lot_number?: number
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_external_space_links_edition_id_lot_number_fkey"
            columns: ["edition_id", "lot_number"]
            isOneToOne: true
            referencedRelation: "commercial_external_geometry"
            referencedColumns: ["edition_id", "lot_number"]
          },
          {
            foreignKeyName: "commercial_external_space_links_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "commercial_external_space_links_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_status_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "commercial_external_space_links_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id", "edition_id"]
          },
        ]
      }
      commercial_fee_rules: {
        Row: {
          amount_cents: number
          application_condition: string
          edition_id: string
          fee_key: string
          policy_version: number
          scope: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          application_condition: string
          edition_id: string
          fee_key: string
          policy_version: number
          scope: string
        }
        Update: {
          amount_cents?: number
          application_condition?: string
          edition_id?: string
          fee_key?: string
          policy_version?: number
          scope?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_fee_rules_edition_id_policy_version_fkey"
            columns: ["edition_id", "policy_version"]
            isOneToOne: false
            referencedRelation: "commercial_pricing_policies"
            referencedColumns: ["edition_id", "version"]
          },
        ]
      }
      commercial_fixed_price_imports: {
        Row: {
          amount_cents: number
          area_m2: number
          code: string
          control_name: string
          control_sha256: string
          edition_id: string
          import_reference: string
          lot_number: number
          policy_version: number
          recorded_at: string
          recorded_by: unknown
          sheet: string
          source_row: number
          space_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          area_m2: number
          code: string
          control_name: string
          control_sha256: string
          edition_id: string
          import_reference: string
          lot_number: number
          policy_version: number
          recorded_at?: string
          recorded_by?: unknown
          sheet: string
          source_row: number
          space_id: string
        }
        Update: {
          amount_cents?: number
          area_m2?: number
          code?: string
          control_name?: string
          control_sha256?: string
          edition_id?: string
          import_reference?: string
          lot_number?: number
          policy_version?: number
          recorded_at?: string
          recorded_by?: unknown
          sheet?: string
          source_row?: number
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_fixed_price_import_edition_id_policy_version_sp_fkey"
            columns: ["edition_id", "policy_version", "space_id"]
            isOneToOne: true
            referencedRelation: "commercial_fixed_prices"
            referencedColumns: ["edition_id", "policy_version", "space_id"]
          },
        ]
      }
      commercial_fixed_prices: {
        Row: {
          amount_cents: number
          edition_id: string
          policy_version: number
          source_name: string
          source_page: number
          source_sha256: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          edition_id: string
          policy_version: number
          source_name: string
          source_page: number
          source_sha256: string
          space_id: string
        }
        Update: {
          amount_cents?: number
          edition_id?: string
          policy_version?: number
          source_name?: string
          source_page?: number
          source_sha256?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_fixed_prices_edition_id_policy_version_fkey"
            columns: ["edition_id", "policy_version"]
            isOneToOne: false
            referencedRelation: "commercial_pricing_policies"
            referencedColumns: ["edition_id", "version"]
          },
          {
            foreignKeyName: "commercial_fixed_prices_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "commercial_fixed_prices_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_status_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "commercial_fixed_prices_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id", "edition_id"]
          },
        ]
      }
      commercial_hold_resolutions: {
        Row: {
          approved_at: string
          approved_by: string
          cause: string
          edition_id: string
          evidence: string
          geometry_sha256: string
          policy_version: number
          space_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string
          approved_by: string
          cause: string
          edition_id: string
          evidence: string
          geometry_sha256: string
          policy_version: number
          space_id: string
        }
        Update: {
          approved_at?: string
          approved_by?: string
          cause?: string
          edition_id?: string
          evidence?: string
          geometry_sha256?: string
          policy_version?: number
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_hold_resolutions_edition_id_policy_version_fkey"
            columns: ["edition_id", "policy_version"]
            isOneToOne: false
            referencedRelation: "commercial_pricing_policies"
            referencedColumns: ["edition_id", "version"]
          },
          {
            foreignKeyName: "commercial_hold_resolutions_edition_id_space_id_fkey"
            columns: ["edition_id", "space_id"]
            isOneToOne: false
            referencedRelation: "commercial_external_space_links"
            referencedColumns: ["edition_id", "space_id"]
          },
          {
            foreignKeyName: "commercial_hold_resolutions_edition_id_space_id_fkey"
            columns: ["edition_id", "space_id"]
            isOneToOne: false
            referencedRelation: "commercial_price_gates_v"
            referencedColumns: ["edition_id", "space_id"]
          },
        ]
      }
      commercial_price_options: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          edition_id: string
          evidence: string
          fixed_cents: number | null
          id: string
          label: string
          policy_version: number
          rate_cents: number | null
          retired_at: string | null
          source: string
          space_id: string
          valid_from: string | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          edition_id: string
          evidence: string
          fixed_cents?: number | null
          id?: string
          label: string
          policy_version: number
          rate_cents?: number | null
          retired_at?: string | null
          source: string
          space_id: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          edition_id?: string
          evidence?: string
          fixed_cents?: number | null
          id?: string
          label?: string
          policy_version?: number
          rate_cents?: number | null
          retired_at?: string | null
          source?: string
          space_id?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commercial_price_options_edition_id_policy_version_fkey"
            columns: ["edition_id", "policy_version"]
            isOneToOne: false
            referencedRelation: "commercial_pricing_policies"
            referencedColumns: ["edition_id", "version"]
          },
          {
            foreignKeyName: "commercial_price_options_edition_id_space_id_fkey"
            columns: ["edition_id", "space_id"]
            isOneToOne: false
            referencedRelation: "commercial_external_space_links"
            referencedColumns: ["edition_id", "space_id"]
          },
          {
            foreignKeyName: "commercial_price_options_edition_id_space_id_fkey"
            columns: ["edition_id", "space_id"]
            isOneToOne: false
            referencedRelation: "commercial_price_gates_v"
            referencedColumns: ["edition_id", "space_id"]
          },
        ]
      }
      commercial_pricing_policies: {
        Row: {
          document_date: string
          edition_id: string
          first_document_due: string
          installment_limit: number
          last_document_due: string
          published_at: string
          source_name: string
          source_sha256: string
          version: number
        }
        ComputedFields: never
        Insert: {
          document_date: string
          edition_id: string
          first_document_due: string
          installment_limit: number
          last_document_due: string
          published_at?: string
          source_name: string
          source_sha256: string
          version: number
        }
        Update: {
          document_date?: string
          edition_id?: string
          first_document_due?: string
          installment_limit?: number
          last_document_due?: string
          published_at?: string
          source_name?: string
          source_sha256?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "commercial_pricing_policies_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_pricing_rules: {
        Row: {
          corner_cents: number | null
          edition_id: string
          lot_range: unknown
          pavilion_number: number | null
          policy_version: number
          regular_cents: number | null
          rule_key: string
          segment_key: string
          segment_name: string
        }
        ComputedFields: never
        Insert: {
          corner_cents?: number | null
          edition_id: string
          lot_range?: unknown
          pavilion_number?: number | null
          policy_version: number
          regular_cents?: number | null
          rule_key: string
          segment_key: string
          segment_name: string
        }
        Update: {
          corner_cents?: number | null
          edition_id?: string
          lot_range?: unknown
          pavilion_number?: number | null
          policy_version?: number
          regular_cents?: number | null
          rule_key?: string
          segment_key?: string
          segment_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_pricing_rules_edition_id_policy_version_fkey"
            columns: ["edition_id", "policy_version"]
            isOneToOne: false
            referencedRelation: "commercial_pricing_policies"
            referencedColumns: ["edition_id", "version"]
          },
        ]
      }
      commercial_space_retirements: {
        Row: {
          code: string
          edition_id: string
          evidence: string
          plan_revision_id: string | null
          reason: string
          recorded_by: unknown
          retired_at: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          edition_id: string
          evidence: string
          plan_revision_id?: string | null
          reason: string
          recorded_by?: unknown
          retired_at?: string
          space_id: string
        }
        Update: {
          code?: string
          edition_id?: string
          evidence?: string
          plan_revision_id?: string | null
          reason?: string
          recorded_by?: unknown
          retired_at?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_space_retirements_plan_revision_id_edition_id_fkey"
            columns: ["plan_revision_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "pavilion_plan_revisions"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "commercial_space_retirements_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "commercial_space_retirements_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_status_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "commercial_space_retirements_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id", "edition_id"]
          },
        ]
      }
      commissions: {
        Row: {
          created_at: string
          edition_id: string
          id: string
          is_active: boolean
          is_coordinating: boolean
          name: string
          slug: string
          source_url: string | null
          updated_at: string
          verified_on: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edition_id: string
          id?: string
          is_active?: boolean
          is_coordinating?: boolean
          name: string
          slug: string
          source_url?: string | null
          updated_at?: string
          verified_on?: string | null
        }
        Update: {
          created_at?: string
          edition_id?: string
          id?: string
          is_active?: boolean
          is_coordinating?: boolean
          name?: string
          slug?: string
          source_url?: string | null
          updated_at?: string
          verified_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commissions_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address_complement: string | null
          address_number: string | null
          city: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          is_demo: boolean
          legal_name: string
          neighborhood: string | null
          notes: string | null
          phone: string | null
          postal_code: string | null
          segment: string | null
          state: string | null
          street: string | null
          tax_id: string | null
          tax_id_type: string | null
          trade_name: string
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address_complement?: string | null
          address_number?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_demo?: boolean
          legal_name: string
          neighborhood?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          segment?: string | null
          state?: string | null
          street?: string | null
          tax_id?: string | null
          tax_id_type?: string | null
          trade_name: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          address_complement?: string | null
          address_number?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_demo?: boolean
          legal_name?: string
          neighborhood?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          segment?: string | null
          state?: string | null
          street?: string | null
          tax_id?: string | null
          tax_id_type?: string | null
          trade_name?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      company_import_batches: {
        Row: {
          applied_at: string | null
          created_at: string
          created_by: string | null
          edition_id: string | null
          file_sha256: string
          id: string
          payload_fingerprint: string
          reconciliation: NonNullable<Json>
          source_name: string
          source_row_count: number
          status: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          created_at?: string
          created_by?: string | null
          edition_id?: string | null
          file_sha256: string
          id?: string
          payload_fingerprint: string
          reconciliation?: NonNullable<Json>
          source_name: string
          source_row_count: number
          status?: string
        }
        Update: {
          applied_at?: string | null
          created_at?: string
          created_by?: string | null
          edition_id?: string | null
          file_sha256?: string
          id?: string
          payload_fingerprint?: string
          reconciliation?: NonNullable<Json>
          source_name?: string
          source_row_count?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_import_batches_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      company_import_rows: {
        Row: {
          batch_id: string
          company_id: string | null
          conflicts: NonNullable<Json>
          failure: string | null
          id: string
          issues: NonNullable<Json>
          participation_id: string | null
          prepared_data: NonNullable<Json>
          source_document_raw: string | null
          source_row: number
          source_values: NonNullable<Json>
          status: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          company_id?: string | null
          conflicts?: NonNullable<Json>
          failure?: string | null
          id?: string
          issues?: NonNullable<Json>
          participation_id?: string | null
          prepared_data: NonNullable<Json>
          source_document_raw?: string | null
          source_row: number
          source_values: NonNullable<Json>
          status?: string
        }
        Update: {
          batch_id?: string
          company_id?: string | null
          conflicts?: NonNullable<Json>
          failure?: string | null
          id?: string
          issues?: NonNullable<Json>
          participation_id?: string | null
          prepared_data?: NonNullable<Json>
          source_document_raw?: string | null
          source_row?: number
          source_values?: NonNullable<Json>
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_import_rows_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "company_import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_import_rows_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_import_rows_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_import_rows_participation_id_fkey"
            columns: ["participation_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["participation_id"]
          },
          {
            foreignKeyName: "company_import_rows_participation_id_fkey"
            columns: ["participation_id"]
            isOneToOne: false
            referencedRelation: "company_participations"
            referencedColumns: ["id"]
          },
        ]
      }
      company_origin_links: {
        Row: {
          cnpj: string
          company_id: string
          conflict_company_id: string | null
          created_at: string
          created_by: string | null
          deal_id: string
          edition_id: string
          ibge_code: string
          id: string
          note: string | null
          rfb_city: string
          rfb_legal_name: string | null
          rfb_state: string
          source_version: string
          status: string
          superseded_at: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          cnpj: string
          company_id: string
          conflict_company_id?: string | null
          created_at?: string
          created_by?: string | null
          deal_id: string
          edition_id: string
          ibge_code: string
          id?: string
          note?: string | null
          rfb_city: string
          rfb_legal_name?: string | null
          rfb_state: string
          source_version: string
          status: string
          superseded_at?: string | null
          version?: number
        }
        Update: {
          cnpj?: string
          company_id?: string
          conflict_company_id?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string
          edition_id?: string
          ibge_code?: string
          id?: string
          note?: string | null
          rfb_city?: string
          rfb_legal_name?: string | null
          rfb_state?: string
          source_version?: string
          status?: string
          superseded_at?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "company_origin_links_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_origin_links_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_origin_links_conflict_company_id_fkey"
            columns: ["conflict_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_origin_links_conflict_company_id_fkey"
            columns: ["conflict_company_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_origin_links_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_facts_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "company_origin_links_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_origin_links_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_origin_links_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "company_origin_links_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_origin_links_ibge_code_fkey"
            columns: ["ibge_code"]
            isOneToOne: false
            referencedRelation: "ibge_municipalities"
            referencedColumns: ["ibge_code"]
          },
        ]
      }
      company_participation_occupations: {
        Row: {
          area_label: string
          area_total: number
          created_at: string
          edition_id: string
          id: string
          kind: string
          module_codes: string[]
          module_count: number | null
          participation_id: string
          source_import_row_id: string | null
          source_snapshot: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_label: string
          area_total: number
          created_at?: string
          edition_id: string
          id?: string
          kind: string
          module_codes?: string[]
          module_count?: never
          participation_id: string
          source_import_row_id?: string | null
          source_snapshot?: Json | null
          updated_at?: string
        }
        Update: {
          area_label?: string
          area_total?: number
          created_at?: string
          edition_id?: string
          id?: string
          kind?: string
          module_codes?: string[]
          module_count?: never
          participation_id?: string
          source_import_row_id?: string | null
          source_snapshot?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_participation_occupations_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_participation_occupations_participation_id_fkey"
            columns: ["participation_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["participation_id"]
          },
          {
            foreignKeyName: "company_participation_occupations_participation_id_fkey"
            columns: ["participation_id"]
            isOneToOne: false
            referencedRelation: "company_participations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_participation_occupations_source_import_row_id_fkey"
            columns: ["source_import_row_id"]
            isOneToOne: true
            referencedRelation: "company_import_rows"
            referencedColumns: ["id"]
          },
        ]
      }
      company_participations: {
        Row: {
          company_id: string
          created_at: string
          edition_id: string
          id: string
          notes: string | null
          registration_snapshot: NonNullable<Json>
          snapshot_locked: boolean
          status: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          edition_id: string
          id?: string
          notes?: string | null
          registration_snapshot?: NonNullable<Json>
          snapshot_locked?: boolean
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          edition_id?: string
          id?: string
          notes?: string | null
          registration_snapshot?: NonNullable<Json>
          snapshot_locked?: boolean
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "company_participations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_participations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_participations_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      company_save_requests: {
        Row: {
          actor: string
          created_at: string
          fingerprint: string
          idempotency_key: string
          result: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor: string
          created_at?: string
          fingerprint: string
          idempotency_key: string
          result: NonNullable<Json>
        }
        Update: {
          actor?: string
          created_at?: string
          fingerprint?: string
          idempotency_key?: string
          result?: NonNullable<Json>
        }
        Relationships: []
      }
      contacts: {
        Row: {
          company_id: string
          created_at: string
          email: string | null
          id: string
          is_primary: boolean
          name: string
          phone: string | null
          role: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          email?: string | null
          id?: string
          is_primary?: boolean
          name: string
          phone?: string | null
          role?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          is_primary?: boolean
          name?: string
          phone?: string | null
          role?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_spaces: {
        Row: {
          contract_id: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          space_id: string
        }
        Update: {
          contract_id?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_spaces_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["contract_id"]
          },
          {
            foreignKeyName: "contract_spaces_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_spaces_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "finance_contracts_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_spaces_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_spaces_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "space_status_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_spaces_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_versions: {
        Row: {
          body: string
          contract_id: string
          created_at: string
          created_by: string | null
          id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          body: string
          contract_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          version: number
        }
        Update: {
          body?: string
          contract_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_versions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["contract_id"]
          },
          {
            foreignKeyName: "contract_versions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_versions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "finance_contracts_v"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          body: string
          company_id: string
          created_at: string
          created_by: string | null
          current_version: number
          deal_id: string
          deal_snapshot: Json | null
          edition_id: string
          id: string
          issued_at: string | null
          number: string | null
          pricing_policy_version: number | null
          signature_note: string | null
          signed_at: string | null
          status: Database["public"]["Enums"]["contract_status"]
          total_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          company_id: string
          created_at?: string
          created_by?: string | null
          current_version?: number
          deal_id: string
          deal_snapshot?: Json | null
          edition_id: string
          id?: string
          issued_at?: string | null
          number?: string | null
          pricing_policy_version?: number | null
          signature_note?: string | null
          signed_at?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          total_cents?: number
          updated_at?: string
        }
        Update: {
          body?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          current_version?: number
          deal_id?: string
          deal_snapshot?: Json | null
          edition_id?: string
          id?: string
          issued_at?: string | null
          number?: string | null
          pricing_policy_version?: number | null
          signature_note?: string | null
          signed_at?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          total_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_facts_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "contracts_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "contracts_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_pricing_policy_fk"
            columns: ["edition_id", "pricing_policy_version"]
            isOneToOne: false
            referencedRelation: "commercial_pricing_policies"
            referencedColumns: ["edition_id", "version"]
          },
        ]
      }
      deal_events: {
        Row: {
          actor: string | null
          created_at: string
          deal_id: string
          from_status: Database["public"]["Enums"]["deal_status"] | null
          id: string
          note: string | null
          to_status: Database["public"]["Enums"]["deal_status"]
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          created_at?: string
          deal_id: string
          from_status?: Database["public"]["Enums"]["deal_status"] | null
          id?: string
          note?: string | null
          to_status: Database["public"]["Enums"]["deal_status"]
        }
        Update: {
          actor?: string | null
          created_at?: string
          deal_id?: string
          from_status?: Database["public"]["Enums"]["deal_status"] | null
          id?: string
          note?: string | null
          to_status?: Database["public"]["Enums"]["deal_status"]
        }
        Relationships: [
          {
            foreignKeyName: "deal_events_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_facts_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "deal_events_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_events_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_events_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["active_deal_id"]
          },
        ]
      }
      deal_spaces: {
        Row: {
          deal_id: string
          price_cents: number
          space_id: string
        }
        ComputedFields: never
        Insert: {
          deal_id: string
          price_cents?: number
          space_id: string
        }
        Update: {
          deal_id?: string
          price_cents?: number
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_spaces_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_facts_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "deal_spaces_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_spaces_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_spaces_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "deal_spaces_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_spaces_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "space_status_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_spaces_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      deals: {
        Row: {
          company_id: string
          conditions: string | null
          created_at: string
          created_by: string | null
          edition_id: string
          id: string
          idempotency_key: string | null
          is_demo: boolean
          notes: string | null
          owner_id: string | null
          reserved_at: string | null
          status: Database["public"]["Enums"]["deal_status"]
          total_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          conditions?: string | null
          created_at?: string
          created_by?: string | null
          edition_id: string
          id?: string
          idempotency_key?: string | null
          is_demo?: boolean
          notes?: string | null
          owner_id?: string | null
          reserved_at?: string | null
          status?: Database["public"]["Enums"]["deal_status"]
          total_cents?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          conditions?: string | null
          created_at?: string
          created_by?: string | null
          edition_id?: string
          id?: string
          idempotency_key?: string | null
          is_demo?: boolean
          notes?: string | null
          owner_id?: string | null
          reserved_at?: string | null
          status?: Database["public"]["Enums"]["deal_status"]
          total_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      document_links: {
        Row: {
          document_id: string
          entity_id: string
          entity_type: string
        }
        ComputedFields: never
        Insert: {
          document_id: string
          entity_id: string
          entity_type: string
        }
        Update: {
          document_id?: string
          entity_id?: string
          entity_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_links_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      document_summaries: {
        Row: {
          error: string | null
          fields: NonNullable<Json>
          generated_at: string | null
          generated_by: string | null
          kind: string
          model: string | null
          root_id: string
          source_hash: string | null
          status: string
          updated_at: string
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          fields?: NonNullable<Json>
          generated_at?: string | null
          generated_by?: string | null
          kind: string
          model?: string | null
          root_id: string
          source_hash?: string | null
          status?: string
          updated_at?: string
          warnings?: NonNullable<Json>
        }
        Update: {
          error?: string | null
          fields?: NonNullable<Json>
          generated_at?: string | null
          generated_by?: string | null
          kind?: string
          model?: string | null
          root_id?: string
          source_hash?: string | null
          status?: string
          updated_at?: string
          warnings?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "document_summaries_root_id_fkey"
            columns: ["root_id"]
            isOneToOne: true
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          category: string
          created_at: string
          description: string | null
          edition_id: string | null
          id: string
          idempotency_key: string | null
          is_current: boolean
          mime_type: string | null
          name: string
          previous_id: string | null
          root_id: string | null
          size_bytes: number | null
          status: string
          storage_path: string
          title: string | null
          updated_at: string
          uploaded_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          edition_id?: string | null
          id?: string
          idempotency_key?: string | null
          is_current?: boolean
          mime_type?: string | null
          name: string
          previous_id?: string | null
          root_id?: string | null
          size_bytes?: number | null
          status?: string
          storage_path: string
          title?: string | null
          updated_at?: string
          uploaded_by?: string | null
          version?: number
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          edition_id?: string | null
          id?: string
          idempotency_key?: string | null
          is_current?: boolean
          mime_type?: string | null
          name?: string
          previous_id?: string | null
          root_id?: string | null
          size_bytes?: number | null
          status?: string
          storage_path?: string
          title?: string | null
          updated_at?: string
          uploaded_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "documents_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_previous_id_fkey"
            columns: ["previous_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_root_id_fkey"
            columns: ["root_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      eco_history: {
        Row: {
          action: string
          actor: string
          changes: NonNullable<Json>
          created_at: string
          edition_id: string
          id: string
          person_id: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: string
          changes: NonNullable<Json>
          created_at?: string
          edition_id: string
          id?: string
          person_id?: string | null
          source: string
        }
        Update: {
          action?: string
          actor?: string
          changes?: NonNullable<Json>
          created_at?: string
          edition_id?: string
          id?: string
          person_id?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "eco_history_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      eco_invitations: {
        Row: {
          decided_at: string | null
          decided_by: string | null
          edition_id: string
          id: string
          person_id: string
          requested_at: string
          requested_by: string
          revision: number
          state: string
        }
        ComputedFields: never
        Insert: {
          decided_at?: string | null
          decided_by?: string | null
          edition_id: string
          id?: string
          person_id: string
          requested_at?: string
          requested_by: string
          revision: number
          state: string
        }
        Update: {
          decided_at?: string | null
          decided_by?: string | null
          edition_id?: string
          id?: string
          person_id?: string
          requested_at?: string
          requested_by?: string
          revision?: number
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "eco_invitations_edition_id_person_id_fkey"
            columns: ["edition_id", "person_id"]
            isOneToOne: false
            referencedRelation: "eco_roster"
            referencedColumns: ["edition_id", "person_id"]
          },
        ]
      }
      eco_memberships: {
        Row: {
          commission_id: string | null
          created_at: string
          created_by: string
          edition_id: string
          ends_on: string | null
          evidence: string
          id: string
          kind: string
          origin: string
          person_id: string
          position_id: string | null
          starts_on: string
          title: string
        }
        ComputedFields: never
        Insert: {
          commission_id?: string | null
          created_at?: string
          created_by: string
          edition_id: string
          ends_on?: string | null
          evidence: string
          id?: string
          kind: string
          origin: string
          person_id: string
          position_id?: string | null
          starts_on?: string
          title: string
        }
        Update: {
          commission_id?: string | null
          created_at?: string
          created_by?: string
          edition_id?: string
          ends_on?: string | null
          evidence?: string
          id?: string
          kind?: string
          origin?: string
          person_id?: string
          position_id?: string | null
          starts_on?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "eco_memberships_edition_id_commission_id_fkey"
            columns: ["edition_id", "commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["edition_id", "id"]
          },
          {
            foreignKeyName: "eco_memberships_edition_id_person_id_fkey"
            columns: ["edition_id", "person_id"]
            isOneToOne: false
            referencedRelation: "eco_roster"
            referencedColumns: ["edition_id", "person_id"]
          },
          {
            foreignKeyName: "eco_position_scope"
            columns: ["edition_id", "position_id"]
            isOneToOne: false
            referencedRelation: "eco_positions"
            referencedColumns: ["edition_id", "id"]
          },
        ]
      }
      eco_people: {
        Row: {
          created_at: string
          email: string | null
          id: string
          name: string
          profile_id: string | null
          revision: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          name: string
          profile_id?: string | null
          revision?: number
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          profile_id?: string | null
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "eco_people_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      eco_portraits: {
        Row: {
          created_at: string
          created_by: string
          edition_id: string
          id: string
          person_id: string
          proof: string
          retired_at: string | null
          sha256: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          edition_id: string
          id?: string
          person_id: string
          proof: string
          retired_at?: string | null
          sha256: string
        }
        Update: {
          created_at?: string
          created_by?: string
          edition_id?: string
          id?: string
          person_id?: string
          proof?: string
          retired_at?: string | null
          sha256?: string
        }
        Relationships: [
          {
            foreignKeyName: "eco_portraits_edition_id_person_id_fkey"
            columns: ["edition_id", "person_id"]
            isOneToOne: false
            referencedRelation: "eco_roster"
            referencedColumns: ["edition_id", "person_id"]
          },
        ]
      }
      eco_positions: {
        Row: {
          commission_id: string | null
          designation: string | null
          edition_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          commission_id?: string | null
          designation?: string | null
          edition_id: string
          id?: string
        }
        Update: {
          commission_id?: string | null
          designation?: string | null
          edition_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "eco_positions_edition_id_commission_id_fkey"
            columns: ["edition_id", "commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["edition_id", "id"]
          },
        ]
      }
      eco_relations: {
        Row: {
          child_area: string | null
          child_position: string | null
          confirmed_by: string
          display_order: number
          edition_id: string
          ended_by: string | null
          ends_at: string | null
          evidence: string
          id: string
          kind: string
          parent_area: string | null
          parent_position: string | null
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          child_area?: string | null
          child_position?: string | null
          confirmed_by: string
          display_order: number
          edition_id: string
          ended_by?: string | null
          ends_at?: string | null
          evidence: string
          id?: string
          kind?: string
          parent_area?: string | null
          parent_position?: string | null
          starts_at?: string
        }
        Update: {
          child_area?: string | null
          child_position?: string | null
          confirmed_by?: string
          display_order?: number
          edition_id?: string
          ended_by?: string | null
          ends_at?: string | null
          evidence?: string
          id?: string
          kind?: string
          parent_area?: string | null
          parent_position?: string | null
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "eco_relations_edition_id_child_area_fkey"
            columns: ["edition_id", "child_area"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["edition_id", "id"]
          },
          {
            foreignKeyName: "eco_relations_edition_id_child_position_fkey"
            columns: ["edition_id", "child_position"]
            isOneToOne: false
            referencedRelation: "eco_positions"
            referencedColumns: ["edition_id", "id"]
          },
          {
            foreignKeyName: "eco_relations_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eco_relations_edition_id_parent_area_fkey"
            columns: ["edition_id", "parent_area"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["edition_id", "id"]
          },
          {
            foreignKeyName: "eco_relations_edition_id_parent_position_fkey"
            columns: ["edition_id", "parent_position"]
            isOneToOne: false
            referencedRelation: "eco_positions"
            referencedColumns: ["edition_id", "id"]
          },
        ]
      }
      eco_roster: {
        Row: {
          created_at: string
          created_by: string
          edition_id: string
          person_id: string
          review: boolean
          source_hash: string
          source_key: string
          source_ref: string
          source_version: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          edition_id: string
          person_id: string
          review?: boolean
          source_hash: string
          source_key: string
          source_ref: string
          source_version: string
        }
        Update: {
          created_at?: string
          created_by?: string
          edition_id?: string
          person_id?: string
          review?: boolean
          source_hash?: string
          source_key?: string
          source_ref?: string
          source_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "eco_roster_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eco_roster_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "eco_people"
            referencedColumns: ["id"]
          },
        ]
      }
      editions: {
        Row: {
          contract_template: string | null
          created_at: string
          ends_on: string | null
          id: string
          is_active: boolean
          is_historical: boolean
          name: string
          opening_time: string | null
          reservation_expiry_action: string | null
          reservation_hold_days: number | null
          starts_on: string | null
          timezone: string
          venue: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          contract_template?: string | null
          created_at?: string
          ends_on?: string | null
          id?: string
          is_active?: boolean
          is_historical?: boolean
          name: string
          opening_time?: string | null
          reservation_expiry_action?: string | null
          reservation_hold_days?: number | null
          starts_on?: string | null
          timezone?: string
          venue?: string | null
          year: number
        }
        Update: {
          contract_template?: string | null
          created_at?: string
          ends_on?: string | null
          id?: string
          is_active?: boolean
          is_historical?: boolean
          name?: string
          opening_time?: string | null
          reservation_expiry_action?: string | null
          reservation_hold_days?: number | null
          starts_on?: string | null
          timezone?: string
          venue?: string | null
          year?: number
        }
        Relationships: []
      }
      external_control_quotes: {
        Row: {
          area_m2: number
          closed_m2: number | null
          edition_id: string
          formula: string | null
          lot_numbers: number[]
          quoted_cents: number
          rate_cents: number | null
          recorded_at: string
          sheet: string
          source_code: string
          source_name: string
          source_row: number
          source_sha256: string
          space_ids: string[]
        }
        ComputedFields: never
        Insert: {
          area_m2: number
          closed_m2?: number | null
          edition_id: string
          formula?: string | null
          lot_numbers: number[]
          quoted_cents: number
          rate_cents?: number | null
          recorded_at?: string
          sheet: string
          source_code: string
          source_name: string
          source_row: number
          source_sha256: string
          space_ids: string[]
        }
        Update: {
          area_m2?: number
          closed_m2?: number | null
          edition_id?: string
          formula?: string | null
          lot_numbers?: number[]
          quoted_cents?: number
          rate_cents?: number | null
          recorded_at?: string
          sheet?: string
          source_code?: string
          source_name?: string
          source_row?: number
          source_sha256?: string
          space_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "external_control_quotes_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      external_measurements: {
        Row: {
          axis: string
          edition_id: string
          evidence: string
          locator: string
          part: number
          revision: number
          source: string
          space_id: string
          status: string
          value: number | null
          verified_at: string
          verified_by: string
        }
        ComputedFields: never
        Insert: {
          axis: string
          edition_id: string
          evidence: string
          locator: string
          part?: number
          revision: number
          source: string
          space_id: string
          status: string
          value?: number | null
          verified_at?: string
          verified_by: string
        }
        Update: {
          axis?: string
          edition_id?: string
          evidence?: string
          locator?: string
          part?: number
          revision?: number
          source?: string
          space_id?: string
          status?: string
          value?: number | null
          verified_at?: string
          verified_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_measurements_edition_id_space_id_fkey"
            columns: ["edition_id", "space_id"]
            isOneToOne: false
            referencedRelation: "commercial_external_space_links"
            referencedColumns: ["edition_id", "space_id"]
          },
          {
            foreignKeyName: "external_measurements_edition_id_space_id_fkey"
            columns: ["edition_id", "space_id"]
            isOneToOne: false
            referencedRelation: "commercial_price_gates_v"
            referencedColumns: ["edition_id", "space_id"]
          },
        ]
      }
      finance_receipt_log: {
        Row: {
          actor: string
          discount_cents: number
          due_on: string
          edition_id: string
          gross_cents: number
          id: string
          installment_id: string
          method: string | null
          note: string | null
          paid_on: string
          payment_id: string | null
          previous_cents: number
          received_cents: number
          recorded_at: string
          rule: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          discount_cents: number
          due_on: string
          edition_id: string
          gross_cents: number
          id: string
          installment_id: string
          method?: string | null
          note?: string | null
          paid_on: string
          payment_id?: string | null
          previous_cents: number
          received_cents: number
          recorded_at?: string
          rule: string
        }
        Update: {
          actor?: string
          discount_cents?: number
          due_on?: string
          edition_id?: string
          gross_cents?: number
          id?: string
          installment_id?: string
          method?: string | null
          note?: string | null
          paid_on?: string
          payment_id?: string | null
          previous_cents?: number
          received_cents?: number
          recorded_at?: string
          rule?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_receipt_log_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_receipt_log_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_receipt_log_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: true
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_schedule_log: {
        Row: {
          actor: string
          contract_id: string
          edition_id: string
          evidence: string
          id: string
          recorded_at: string
          schedule: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor: string
          contract_id: string
          edition_id: string
          evidence: string
          id: string
          recorded_at?: string
          schedule: NonNullable<Json>
        }
        Update: {
          actor?: string
          contract_id?: string
          edition_id?: string
          evidence?: string
          id?: string
          recorded_at?: string
          schedule?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "finance_schedule_log_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: true
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["contract_id"]
          },
          {
            foreignKeyName: "finance_schedule_log_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: true
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_schedule_log_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: true
            referencedRelation: "finance_contracts_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_schedule_log_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      floor_plans: {
        Row: {
          created_at: string
          edition_id: string
          id: string
          name: string
          pavilion_number: number | null
          source_uri: string | null
          storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edition_id: string
          id?: string
          name: string
          pavilion_number?: number | null
          source_uri?: string | null
          storage_path?: string | null
        }
        Update: {
          created_at?: string
          edition_id?: string
          id?: string
          name?: string
          pavilion_number?: number | null
          source_uri?: string | null
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "floor_plans_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      google_calendar_connections: {
        Row: {
          access_token_ciphertext: string | null
          access_token_iv: string | null
          access_token_tag: string | null
          backfill_done: number
          backfill_total: number
          connected_at: string | null
          connection_generation: number
          created_at: string
          error_code: string | null
          google_email: string | null
          google_subject: string | null
          last_sync_at: string | null
          profile_id: string
          refresh_token_ciphertext: string | null
          refresh_token_iv: string | null
          refresh_token_tag: string | null
          scopes_granted: string[] | null
          secondary_calendar_id: string | null
          status: string
          token_expires_at: string | null
          updated_at: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          access_token_ciphertext?: string | null
          access_token_iv?: string | null
          access_token_tag?: string | null
          backfill_done?: number
          backfill_total?: number
          connected_at?: string | null
          connection_generation?: number
          created_at?: string
          error_code?: string | null
          google_email?: string | null
          google_subject?: string | null
          last_sync_at?: string | null
          profile_id: string
          refresh_token_ciphertext?: string | null
          refresh_token_iv?: string | null
          refresh_token_tag?: string | null
          scopes_granted?: string[] | null
          secondary_calendar_id?: string | null
          status?: string
          token_expires_at?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          access_token_ciphertext?: string | null
          access_token_iv?: string | null
          access_token_tag?: string | null
          backfill_done?: number
          backfill_total?: number
          connected_at?: string | null
          connection_generation?: number
          created_at?: string
          error_code?: string | null
          google_email?: string | null
          google_subject?: string | null
          last_sync_at?: string | null
          profile_id?: string
          refresh_token_ciphertext?: string | null
          refresh_token_iv?: string | null
          refresh_token_tag?: string | null
          scopes_granted?: string[] | null
          secondary_calendar_id?: string | null
          status?: string
          token_expires_at?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "google_calendar_connections_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      google_calendar_event_map: {
        Row: {
          activity_id: string
          content_hash: string | null
          deleted_at: string | null
          google_calendar_id: string
          google_event_id: string
          last_synced_at: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          content_hash?: string | null
          deleted_at?: string | null
          google_calendar_id: string
          google_event_id: string
          last_synced_at?: string
          profile_id: string
        }
        Update: {
          activity_id?: string
          content_hash?: string | null
          deleted_at?: string | null
          google_calendar_id?: string
          google_event_id?: string
          last_synced_at?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_calendar_event_map_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      google_calendar_oauth_attempts: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          profile_id: string
          return_origin: string | null
          state_hash: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          profile_id: string
          return_origin?: string | null
          state_hash: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          profile_id?: string
          return_origin?: string | null
          state_hash?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "google_calendar_oauth_attempts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      google_sync_outbox: {
        Row: {
          activity_id: string
          attempts: number
          claimed_at: string | null
          connection_generation: number
          created_at: string
          id: string
          is_initial_backfill: boolean
          last_error: string | null
          next_attempt_at: string
          operation: string
          profile_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          attempts?: number
          claimed_at?: string | null
          connection_generation: number
          created_at?: string
          id?: string
          is_initial_backfill?: boolean
          last_error?: string | null
          next_attempt_at?: string
          operation?: string
          profile_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          activity_id?: string
          attempts?: number
          claimed_at?: string | null
          connection_generation?: number
          created_at?: string
          id?: string
          is_initial_backfill?: boolean
          last_error?: string | null
          next_attempt_at?: string
          operation?: string
          profile_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_sync_outbox_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      guided_private_document_roots: {
        Row: {
          root_id: string
        }
        ComputedFields: never
        Insert: {
          root_id: string
        }
        Update: {
          root_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guided_private_document_roots_root_id_fkey"
            columns: ["root_id"]
            isOneToOne: true
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      guided_sale_attachments: {
        Row: {
          attached_at: string | null
          attached_by: string | null
          deal_id: string | null
          document_id: string
          edition_id: string
          kind: string
          staged_by: string
        }
        ComputedFields: never
        Insert: {
          attached_at?: string | null
          attached_by?: string | null
          deal_id?: string | null
          document_id: string
          edition_id: string
          kind?: string
          staged_by: string
        }
        Update: {
          attached_at?: string | null
          attached_by?: string | null
          deal_id?: string | null
          document_id?: string
          edition_id?: string
          kind?: string
          staged_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "guided_sale_attachments_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "guided_sales"
            referencedColumns: ["deal_id"]
          },
          {
            foreignKeyName: "guided_sale_attachments_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: true
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guided_sale_attachments_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      guided_sale_private_companies: {
        Row: {
          company_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
        }
        Update: {
          company_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guided_sale_private_companies_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guided_sale_private_companies_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["id"]
          },
        ]
      }
      guided_sale_private_participations: {
        Row: {
          participation_id: string
        }
        ComputedFields: never
        Insert: {
          participation_id: string
        }
        Update: {
          participation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guided_sale_private_participations_participation_id_fkey"
            columns: ["participation_id"]
            isOneToOne: true
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["participation_id"]
          },
          {
            foreignKeyName: "guided_sale_private_participations_participation_id_fkey"
            columns: ["participation_id"]
            isOneToOne: true
            referencedRelation: "company_participations"
            referencedColumns: ["id"]
          },
        ]
      }
      guided_sales: {
        Row: {
          company_id: string
          company_snapshot: NonNullable<Json>
          contract_id: string
          created_at: string
          created_by: string | null
          deal_id: string
          edition_id: string
          idempotency_key: string
          origin: string
          payload_fingerprint: string
          payment: NonNullable<Json>
          payment_schedule: NonNullable<Json>
          quote: NonNullable<Json>
          signature_document_id: string | null
          signature_note: string | null
          signed_at: string | null
          signed_by: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          company_snapshot: NonNullable<Json>
          contract_id: string
          created_at?: string
          created_by?: string | null
          deal_id: string
          edition_id: string
          idempotency_key: string
          origin?: string
          payload_fingerprint: string
          payment: NonNullable<Json>
          payment_schedule: NonNullable<Json>
          quote: NonNullable<Json>
          signature_document_id?: string | null
          signature_note?: string | null
          signed_at?: string | null
          signed_by?: string | null
        }
        Update: {
          company_id?: string
          company_snapshot?: NonNullable<Json>
          contract_id?: string
          created_at?: string
          created_by?: string | null
          deal_id?: string
          edition_id?: string
          idempotency_key?: string
          origin?: string
          payload_fingerprint?: string
          payment?: NonNullable<Json>
          payment_schedule?: NonNullable<Json>
          quote?: NonNullable<Json>
          signature_document_id?: string | null
          signature_note?: string | null
          signed_at?: string | null
          signed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "guided_sales_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guided_sales_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guided_sales_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: true
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["contract_id"]
          },
          {
            foreignKeyName: "guided_sales_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: true
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guided_sales_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: true
            referencedRelation: "finance_contracts_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guided_sales_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: true
            referencedRelation: "commercial_lot_facts_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "guided_sales_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: true
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guided_sales_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: true
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guided_sales_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: true
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "guided_sales_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guided_sales_signature_document_id_fkey"
            columns: ["signature_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_external_reference_prices: {
        Row: {
          edition_id: string
          reference_cents: number
          source_row_id: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          edition_id: string
          reference_cents: number
          source_row_id: string
          space_id: string
        }
        Update: {
          edition_id?: string
          reference_cents?: number
          source_row_id?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "historical_external_reference_prices_source_row_id_fkey"
            columns: ["source_row_id"]
            isOneToOne: false
            referencedRelation: "historical_sale_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_external_reference_prices_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "historical_external_reference_prices_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_status_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "historical_external_reference_prices_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id", "edition_id"]
          },
        ]
      }
      historical_sale_batches: {
        Row: {
          created_at: string
          created_by: string | null
          edition_id: string
          file_sha256: string
          id: string
          original_sha256: string | null
          p8_collective_confirmed: boolean
          row_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          edition_id: string
          file_sha256: string
          id?: string
          original_sha256?: string | null
          p8_collective_confirmed: boolean
          row_count: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          edition_id?: string
          file_sha256?: string
          id?: string
          original_sha256?: string | null
          p8_collective_confirmed?: boolean
          row_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "historical_sale_batches_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_sale_rows: {
        Row: {
          applied_at: string | null
          batch_id: string
          deal_id: string | null
          edition_id: string
          id: string
          payload: NonNullable<Json>
          sheet: string
          source_row: number
          review_historical_sale: Json | null
        }
        ComputedFields: "review_historical_sale"
        Insert: {
          applied_at?: string | null
          batch_id: string
          deal_id?: string | null
          edition_id: string
          id?: string
          payload: NonNullable<Json>
          sheet: string
          source_row: number
        }
        Update: {
          applied_at?: string | null
          batch_id?: string
          deal_id?: string | null
          edition_id?: string
          id?: string
          payload?: NonNullable<Json>
          sheet?: string
          source_row?: number
        }
        Relationships: [
          {
            foreignKeyName: "historical_sale_rows_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "historical_sale_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_sale_rows_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_facts_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "historical_sale_rows_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_sale_rows_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_sale_rows_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "historical_sale_rows_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_sales: {
        Row: {
          actual_signed_on: string | null
          business_key: string
          closed_area_m2: number | null
          condition_text: string | null
          content_signature: NonNullable<Json>
          deal_id: string
          edition_id: string
          fees: NonNullable<Json>
          occupants: Json | null
          quoted_cents: number | null
          source_row_id: string
        }
        ComputedFields: never
        Insert: {
          actual_signed_on?: string | null
          business_key: string
          closed_area_m2?: number | null
          condition_text?: string | null
          content_signature: NonNullable<Json>
          deal_id: string
          edition_id: string
          fees: NonNullable<Json>
          occupants?: Json | null
          quoted_cents?: number | null
          source_row_id: string
        }
        Update: {
          actual_signed_on?: string | null
          business_key?: string
          closed_area_m2?: number | null
          condition_text?: string | null
          content_signature?: NonNullable<Json>
          deal_id?: string
          edition_id?: string
          fees?: NonNullable<Json>
          occupants?: Json | null
          quoted_cents?: number | null
          source_row_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "historical_sales_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: true
            referencedRelation: "guided_sales"
            referencedColumns: ["deal_id"]
          },
          {
            foreignKeyName: "historical_sales_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_sales_source_row_id_fkey"
            columns: ["source_row_id"]
            isOneToOne: true
            referencedRelation: "historical_sale_rows"
            referencedColumns: ["id"]
          },
        ]
      }
      ibge_municipalities: {
        Row: {
          ibge_code: string
          lat: number
          lon: number
          name: string
          name_key: string
          source_version: string
          state: string
        }
        ComputedFields: never
        Insert: {
          ibge_code: string
          lat: number
          lon: number
          name: string
          name_key: string
          source_version?: string
          state: string
        }
        Update: {
          ibge_code?: string
          lat?: number
          lon?: number
          name?: string
          name_key?: string
          source_version?: string
          state?: string
        }
        Relationships: []
      }
      inspection_items: {
        Row: {
          condition: string
          id: string
          inspection_id: string
          label: string
          note: string | null
          position: number
        }
        ComputedFields: never
        Insert: {
          condition?: string
          id?: string
          inspection_id: string
          label: string
          note?: string | null
          position?: number
        }
        Update: {
          condition?: string
          id?: string
          inspection_id?: string
          label?: string
          note?: string | null
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "inspection_items_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "inspections"
            referencedColumns: ["id"]
          },
        ]
      }
      inspections: {
        Row: {
          acceptance_at: string | null
          acceptance_name: string | null
          acceptance_signature: string | null
          company_id: string | null
          completed_at: string | null
          contract_id: string | null
          created_at: string
          edition_id: string
          id: string
          inspector_id: string | null
          kind: Database["public"]["Enums"]["inspection_kind"]
          notes: string | null
          scheduled_for: string | null
          space_id: string
          status: Database["public"]["Enums"]["inspection_status"]
        }
        ComputedFields: never
        Insert: {
          acceptance_at?: string | null
          acceptance_name?: string | null
          acceptance_signature?: string | null
          company_id?: string | null
          completed_at?: string | null
          contract_id?: string | null
          created_at?: string
          edition_id: string
          id?: string
          inspector_id?: string | null
          kind: Database["public"]["Enums"]["inspection_kind"]
          notes?: string | null
          scheduled_for?: string | null
          space_id: string
          status?: Database["public"]["Enums"]["inspection_status"]
        }
        Update: {
          acceptance_at?: string | null
          acceptance_name?: string | null
          acceptance_signature?: string | null
          company_id?: string | null
          completed_at?: string | null
          contract_id?: string | null
          created_at?: string
          edition_id?: string
          id?: string
          inspector_id?: string | null
          kind?: Database["public"]["Enums"]["inspection_kind"]
          notes?: string | null
          scheduled_for?: string | null
          space_id?: string
          status?: Database["public"]["Enums"]["inspection_status"]
        }
        Relationships: [
          {
            foreignKeyName: "inspections_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["contract_id"]
          },
          {
            foreignKeyName: "inspections_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "finance_contracts_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "space_status_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      installments: {
        Row: {
          amount_cents: number
          contract_id: string
          created_at: string
          due_date: string
          edition_id: string
          id: string
          number: number
          status: Database["public"]["Enums"]["installment_status"]
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          contract_id: string
          created_at?: string
          due_date: string
          edition_id: string
          id?: string
          number: number
          status?: Database["public"]["Enums"]["installment_status"]
        }
        Update: {
          amount_cents?: number
          contract_id?: string
          created_at?: string
          due_date?: string
          edition_id?: string
          id?: string
          number?: number
          status?: Database["public"]["Enums"]["installment_status"]
        }
        Relationships: [
          {
            foreignKeyName: "installments_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["contract_id"]
          },
          {
            foreignKeyName: "installments_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installments_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "finance_contracts_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installments_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_deliveries: {
        Row: {
          channel: string
          created_at: string
          event_id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          event_id: string
          profile_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          event_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_deliveries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "notification_events"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_events: {
        Row: {
          activity_id: string
          actor_id: string | null
          attempts: number
          claimed_at: string | null
          created_at: string
          id: string
          kind: string
          last_error: string | null
          processed_at: string | null
          recipients: string[] | null
          snapshot: NonNullable<Json>
          status: string
          target_profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          actor_id?: string | null
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          id?: string
          kind: string
          last_error?: string | null
          processed_at?: string | null
          recipients?: string[] | null
          snapshot?: NonNullable<Json>
          status?: string
          target_profile_id?: string | null
        }
        Update: {
          activity_id?: string
          actor_id?: string | null
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          id?: string
          kind?: string
          last_error?: string | null
          processed_at?: string | null
          recipients?: string[] | null
          snapshot?: NonNullable<Json>
          status?: string
          target_profile_id?: string | null
        }
        Relationships: []
      }
      origin_route_cache: {
        Row: {
          destination: string
          distance_m: number | null
          duration_s: number | null
          expires_at: string
          fetched_at: string
          geometry: Json | null
          ibge_code: string
          provider: string
          provider_version: string
          status: string
        }
        ComputedFields: never
        Insert: {
          destination: string
          distance_m?: number | null
          duration_s?: number | null
          expires_at: string
          fetched_at?: string
          geometry?: Json | null
          ibge_code: string
          provider: string
          provider_version: string
          status: string
        }
        Update: {
          destination?: string
          distance_m?: number | null
          duration_s?: number | null
          expires_at?: string
          fetched_at?: string
          geometry?: Json | null
          ibge_code?: string
          provider?: string
          provider_version?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "origin_route_cache_ibge_code_fkey"
            columns: ["ibge_code"]
            isOneToOne: false
            referencedRelation: "ibge_municipalities"
            referencedColumns: ["ibge_code"]
          },
        ]
      }
      pavilion_architecture_elements: {
        Row: {
          display_order: number
          edition_id: string
          id: string
          kind: string
          label: string | null
          label_at: Json | null
          path: string
          revision_id: string
          stroke_width: number | null
        }
        ComputedFields: never
        Insert: {
          display_order?: number
          edition_id: string
          id: string
          kind: string
          label?: string | null
          label_at?: Json | null
          path: string
          revision_id: string
          stroke_width?: number | null
        }
        Update: {
          display_order?: number
          edition_id?: string
          id?: string
          kind?: string
          label?: string | null
          label_at?: Json | null
          path?: string
          revision_id?: string
          stroke_width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pavilion_architecture_elements_revision_id_edition_id_fkey"
            columns: ["revision_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "pavilion_plan_revisions"
            referencedColumns: ["id", "edition_id"]
          },
        ]
      }
      pavilion_environment_parts: {
        Row: {
          edition_id: string
          environment_id: string
          id: string
          kind: string
          path: string
          polygon: Json | null
          revision_id: string
        }
        ComputedFields: never
        Insert: {
          edition_id: string
          environment_id: string
          id: string
          kind: string
          path: string
          polygon?: Json | null
          revision_id: string
        }
        Update: {
          edition_id?: string
          environment_id?: string
          id?: string
          kind?: string
          path?: string
          polygon?: Json | null
          revision_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pavilion_environment_parts_revision_id_environment_id_edit_fkey"
            columns: ["revision_id", "environment_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "pavilion_environment_revisions"
            referencedColumns: ["revision_id", "environment_id", "edition_id"]
          },
        ]
      }
      pavilion_environment_revisions: {
        Row: {
          declared_area_m2: number | null
          display_order: number
          edition_id: string
          environment_id: string
          function_label: string | null
          label: NonNullable<Json>
          name: string
          revision_id: string
        }
        ComputedFields: never
        Insert: {
          declared_area_m2?: number | null
          display_order: number
          edition_id: string
          environment_id: string
          function_label?: string | null
          label: NonNullable<Json>
          name: string
          revision_id: string
        }
        Update: {
          declared_area_m2?: number | null
          display_order?: number
          edition_id?: string
          environment_id?: string
          function_label?: string | null
          label?: NonNullable<Json>
          name?: string
          revision_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pavilion_environment_revisions_edition_id_environment_id_fkey"
            columns: ["edition_id", "environment_id"]
            isOneToOne: false
            referencedRelation: "pavilion_environments"
            referencedColumns: ["edition_id", "id"]
          },
          {
            foreignKeyName: "pavilion_environment_revisions_revision_id_edition_id_fkey"
            columns: ["revision_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "pavilion_plan_revisions"
            referencedColumns: ["id", "edition_id"]
          },
        ]
      }
      pavilion_environments: {
        Row: {
          code: string
          edition_id: string
          id: string
          kind: string
          pavilion_number: number
          space_id: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          edition_id: string
          id: string
          kind: string
          pavilion_number: number
          space_id?: string | null
        }
        Update: {
          code?: string
          edition_id?: string
          id?: string
          kind?: string
          pavilion_number?: number
          space_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pavilion_environments_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pavilion_environments_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "pavilion_environments_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_status_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "pavilion_environments_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id", "edition_id"]
          },
        ]
      }
      pavilion_plan_revisions: {
        Row: {
          bounds: NonNullable<Json>
          coordinate_system: NonNullable<Json>
          created_at: string
          edition_id: string
          floor_plan_id: string
          id: string
          is_current: boolean
          pavilion_number: number
          payload_sha256: string
          revision: number
          source_document: NonNullable<Json>
          source_name: string
          source_sha256: string
          stable_id: string
          total_area_m2: number | null
        }
        ComputedFields: never
        Insert: {
          bounds: NonNullable<Json>
          coordinate_system: NonNullable<Json>
          created_at?: string
          edition_id: string
          floor_plan_id: string
          id?: string
          is_current?: boolean
          pavilion_number: number
          payload_sha256: string
          revision: number
          source_document?: NonNullable<Json>
          source_name: string
          source_sha256: string
          stable_id: string
          total_area_m2?: number | null
        }
        Update: {
          bounds?: NonNullable<Json>
          coordinate_system?: NonNullable<Json>
          created_at?: string
          edition_id?: string
          floor_plan_id?: string
          id?: string
          is_current?: boolean
          pavilion_number?: number
          payload_sha256?: string
          revision?: number
          source_document?: NonNullable<Json>
          source_name?: string
          source_sha256?: string
          stable_id?: string
          total_area_m2?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pavilion_plan_revisions_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pavilion_plan_revisions_floor_plan_id_edition_id_fkey"
            columns: ["floor_plan_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "floor_plans"
            referencedColumns: ["id", "edition_id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_cents: number
          created_at: string
          created_by: string | null
          id: string
          idempotency_key: string | null
          installment_id: string
          method: string | null
          note: string | null
          paid_on: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          created_by?: string | null
          id?: string
          idempotency_key?: string | null
          installment_id: string
          method?: string | null
          note?: string | null
          paid_on: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          created_by?: string | null
          id?: string
          idempotency_key?: string | null
          installment_id?: string
          method?: string | null
          note?: string | null
          paid_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "installments"
            referencedColumns: ["id"]
          },
        ]
      }
      person_access: {
        Row: {
          actor: string
          approved_role: Database["public"]["Enums"]["app_role"]
          created_at: string
          edition_id: string
          evidence: string
          expires_at: string
          operation: string
          person_id: string
          policy: NonNullable<Json>
          profile_id: string | null
          revision: number
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          approved_role: Database["public"]["Enums"]["app_role"]
          created_at?: string
          edition_id: string
          evidence: string
          expires_at?: string
          operation?: string
          person_id: string
          policy: NonNullable<Json>
          profile_id?: string | null
          revision: number
          state?: string
          updated_at?: string
        }
        Update: {
          actor?: string
          approved_role?: Database["public"]["Enums"]["app_role"]
          created_at?: string
          edition_id?: string
          evidence?: string
          expires_at?: string
          operation?: string
          person_id?: string
          policy?: NonNullable<Json>
          profile_id?: string | null
          revision?: number
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_access_edition_id_person_id_fkey"
            columns: ["edition_id", "person_id"]
            isOneToOne: false
            referencedRelation: "eco_roster"
            referencedColumns: ["edition_id", "person_id"]
          },
          {
            foreignKeyName: "person_access_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: true
            referencedRelation: "eco_people"
            referencedColumns: ["id"]
          },
        ]
      }
      person_portrait_transfer: {
        Row: {
          actor: string
          detail: string
          detail_hash: string
          edition_id: string
          expires_at: string
          id: string
          original_hash: string
          person_id: string
          revision: number
          thumb: string
          thumb_hash: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          detail: string
          detail_hash: string
          edition_id: string
          expires_at?: string
          id: string
          original_hash: string
          person_id: string
          revision: number
          thumb: string
          thumb_hash: string
        }
        Update: {
          actor?: string
          detail?: string
          detail_hash?: string
          edition_id?: string
          expires_at?: string
          id?: string
          original_hash?: string
          person_id?: string
          revision?: number
          thumb?: string
          thumb_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_portrait_transfer_edition_id_person_id_fkey"
            columns: ["edition_id", "person_id"]
            isOneToOne: true
            referencedRelation: "eco_roster"
            referencedColumns: ["edition_id", "person_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
        }
        Relationships: []
      }
      push_devices: {
        Row: {
          created_at: string
          fcm_token: string
          id: string
          last_seen_at: string
          platform: string | null
          profile_id: string
          revoked_at: string | null
          updated_at: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fcm_token: string
          id?: string
          last_seen_at?: string
          platform?: string | null
          profile_id: string
          revoked_at?: string | null
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          fcm_token?: string
          id?: string
          last_seen_at?: string
          platform?: string | null
          profile_id?: string
          revoked_at?: string | null
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_devices_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_send_log: {
        Row: {
          activity_id: string | null
          created_at: string
          device_id: string | null
          error_message: string | null
          id: string
          kind: string
          profile_id: string | null
          status: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          activity_id?: string | null
          created_at?: string
          device_id?: string | null
          error_message?: string | null
          id?: string
          kind: string
          profile_id?: string | null
          status: string
          title?: string | null
        }
        Update: {
          activity_id?: string | null
          created_at?: string
          device_id?: string | null
          error_message?: string | null
          id?: string
          kind?: string
          profile_id?: string | null
          status?: string
          title?: string | null
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          can_read: boolean
          can_write: boolean
          module: string
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          can_read?: boolean
          can_write?: boolean
          module: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          can_read?: boolean
          can_write?: boolean
          module?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      spaces: {
        Row: {
          area_m2: number | null
          blocked: boolean
          code: string
          created_at: string
          edition_id: string
          floor_plan_id: string | null
          id: string
          is_demo: boolean
          list_price_cents: number | null
          notes: string | null
          pos_h: number | null
          pos_w: number | null
          pos_x: number | null
          pos_y: number | null
          sector: string | null
        }
        ComputedFields: never
        Insert: {
          area_m2?: number | null
          blocked?: boolean
          code: string
          created_at?: string
          edition_id: string
          floor_plan_id?: string | null
          id?: string
          is_demo?: boolean
          list_price_cents?: number | null
          notes?: string | null
          pos_h?: number | null
          pos_w?: number | null
          pos_x?: number | null
          pos_y?: number | null
          sector?: string | null
        }
        Update: {
          area_m2?: number | null
          blocked?: boolean
          code?: string
          created_at?: string
          edition_id?: string
          floor_plan_id?: string | null
          id?: string
          is_demo?: boolean
          list_price_cents?: number | null
          notes?: string | null
          pos_h?: number | null
          pos_w?: number | null
          pos_x?: number | null
          pos_y?: number | null
          sector?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "spaces_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spaces_floor_plan_edition_fkey"
            columns: ["floor_plan_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "floor_plans"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "spaces_floor_plan_id_fkey"
            columns: ["floor_plan_id"]
            isOneToOne: false
            referencedRelation: "floor_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_terminology: {
        Row: {
          article: string
          edition_id: string
          id: string
          plural: string
          segment_key: string
          singular: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          article?: string
          edition_id: string
          id?: string
          plural: string
          segment_key: string
          singular: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          article?: string
          edition_id?: string
          id?: string
          plural?: string
          segment_key?: string
          singular?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "unit_terminology_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      commercial_2027_review_v: {
        Row: {
          changes: Json | null
          edition_id: string | null
          ready: boolean | null
          source_row: number | null
          token: string | null
          writes: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "external_control_quotes_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_checked_quotes_v: {
        Row: {
          area_m2: number | null
          closed_m2: number | null
          edition_id: string | null
          formula: string | null
          id_count: number | null
          linked: string | null
          lot_numbers: number[] | null
          n: number | null
          number_count: number | null
          pos: number | null
          quoted_cents: number | null
          rate_cents: number | null
          recorded_at: string | null
          sheet: string | null
          sid: string | null
          source_code: string | null
          source_name: string | null
          source_row: number | null
          source_sha256: string | null
          space_ids: string[] | null
          verified: boolean | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "external_control_quotes_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_inventory_v: {
        Row: {
          area_m2: number | null
          area_pending: boolean | null
          corner_state: string | null
          edition_id: string | null
          environment_id: string | null
          geometry_id: string | null
          gross_cents: number | null
          lot_code: string | null
          pavilion_number: number | null
          plan_revision_id: string | null
          policy_source: string | null
          policy_version: number | null
          price_source: Json | null
          pricing_basis: string | null
          pricing_state: string | null
          segment_key: string | null
          space_id: string | null
          tariff_cents: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      commercial_lot_facts_v: {
        Row: {
          active_deal_id: string | null
          area_m2: number | null
          area_pending: boolean | null
          commercial_status: string | null
          corner_state: string | null
          edition_id: string | null
          environment_id: string | null
          geometry_id: string | null
          gross_cents: number | null
          lot_code: string | null
          pavilion_number: number | null
          plan_revision_id: string | null
          policy_source: string | null
          policy_version: number | null
          price_source: Json | null
          pricing_basis: string | null
          pricing_state: string | null
          segment_key: string | null
          space_id: string | null
          tariff_cents: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      commercial_price_gates_v: {
        Row: {
          area_issue: boolean | null
          charge_issue: boolean | null
          corner_issue: boolean | null
          edition_id: string | null
          evidence: string | null
          lot_number: number | null
          space_id: string | null
          version: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "commercial_external_space_links_edition_id_lot_number_fkey"
            columns: ["edition_id", "lot_number"]
            isOneToOne: true
            referencedRelation: "commercial_external_geometry"
            referencedColumns: ["edition_id", "lot_number"]
          },
          {
            foreignKeyName: "commercial_external_space_links_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "commercial_external_space_links_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "space_status_v"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "commercial_external_space_links_space_id_edition_id_fkey"
            columns: ["space_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id", "edition_id"]
          },
        ]
      }
      commercial_sale_records_v: {
        Row: {
          closed_area_m2: number | null
          company_id: string | null
          condition_text: string | null
          contract_cents: number | null
          contract_id: string | null
          contract_status: Database["public"]["Enums"]["contract_status"] | null
          edition_id: string | null
          fees: Json | null
          id: string | null
          number: string | null
          occupants: Json | null
          origin: string | null
          quote: Json | null
          quoted_cents: number | null
          segments: string[] | null
          signature_document_id: string | null
          signed_at: string | null
          space_cents: number | null
          status: Database["public"]["Enums"]["deal_status"] | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "deals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guided_sales_signature_document_id_fkey"
            columns: ["signature_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      company_exhibitors_v: {
        Row: {
          area_labels: string[] | null
          city: string | null
          edition_id: string | null
          id: string | null
          legal_name: string | null
          module_count: number | null
          occupation_count: number | null
          participation_id: string | null
          snapshot_locked: boolean | null
          state: string | null
          status: string | null
          tax_id: string | null
          total_area: number | null
          trade_name: string | null
          version: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "company_participations_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_contracts_v: {
        Row: {
          agreed_fees: Json | null
          company_id: string | null
          condition_text: string | null
          confirmed: boolean | null
          deal_id: string | null
          edition_id: string | null
          fees: Json | null
          first_document_due: string | null
          id: string | null
          last_document_due: string | null
          max_count: number | null
          number: string | null
          origin: string | null
          rule: string | null
          space_cents: number | null
          status: Database["public"]["Enums"]["contract_status"] | null
          total_cents: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "contracts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_exhibitors_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_lot_facts_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "contracts_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "commercial_sale_records_v"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "space_commercial_state_v"
            referencedColumns: ["active_deal_id"]
          },
          {
            foreignKeyName: "contracts_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      space_commercial_state_v: {
        Row: {
          active_deal_id: string | null
          commercial_status: string | null
          edition_id: string | null
          id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "spaces_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
        ]
      }
      space_status_v: {
        Row: {
          active_deal_id: string | null
          area_m2: number | null
          blocked: boolean | null
          code: string | null
          commercial_status: string | null
          created_at: string | null
          edition_id: string | null
          floor_plan_id: string | null
          id: string | null
          is_demo: boolean | null
          list_price_cents: number | null
          notes: string | null
          pos_h: number | null
          pos_w: number | null
          pos_x: number | null
          pos_y: number | null
          sector: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "spaces_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spaces_floor_plan_edition_fkey"
            columns: ["floor_plan_id", "edition_id"]
            isOneToOne: false
            referencedRelation: "floor_plans"
            referencedColumns: ["id", "edition_id"]
          },
          {
            foreignKeyName: "spaces_floor_plan_id_fkey"
            columns: ["floor_plan_id"]
            isOneToOne: false
            referencedRelation: "floor_plans"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      activity_notify_snapshot: {
        Args: {
          a: Omit<
            Database["public"]["Tables"]["activities"]["Row"],
            Database["public"]["Tables"]["activities"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      activity_snapshot: { Args: { p_activity_id: string }; Returns: Json }
      adopt_existing_profile: {
        Args: {
          account: string
          ed: string
          evidence: string
          expected_name: string
          op: string
        }
        Returns: string
      }
      append_commercial_review: {
        Args: {
          actor: string
          ed: string
          expected: number
          n: number
          proof: string
          target: string
        }
        Returns: number
      }
      apply_company_import: {
        Args: { p_batch_id: string; p_edition_year?: number }
        Returns: Json
      }
      apply_historical_sale: { Args: { p_row_id: string }; Returns: Json }
      attach_guided_sale_contract: {
        Args: { p_attachment_id: string; p_deal_id: string }
        Returns: undefined
      }
      attach_guided_sale_document: {
        Args: { p_attachment_id: string; p_deal_id: string }
        Returns: Json
      }
      attest_historical_sale: {
        Args: {
          p_attachment_id: string
          p_deal_id: string
          p_note: string
          p_signed_on: string
        }
        Returns: Json
      }
      begin_document_upload: {
        Args: {
          p_category: string
          p_description: string
          p_edition_id: string
          p_idempotency_key: string
          p_links: Json
          p_mime: string
          p_name: string
          p_size: number
          p_title: string
        }
        Returns: Json
      }
      begin_document_version: {
        Args: {
          p_expected_version: number
          p_idempotency_key: string
          p_mime: string
          p_name: string
          p_root_id: string
          p_size: number
        }
        Returns: Json
      }
      begin_guided_sale_attachment: {
        Args: {
          p_edition_id: string
          p_idempotency_key: string
          p_mime: string
          p_name: string
          p_size: number
        }
        Returns: Json
      }
      begin_guided_sale_document: {
        Args: {
          p_deal_id: string
          p_idempotency_key: string
          p_kind: string
          p_mime: string
          p_name: string
          p_size: number
        }
        Returns: Json
      }
      can_read: { Args: { _module: string }; Returns: boolean }
      can_read_document: { Args: { _doc: string }; Returns: boolean }
      can_read_document_object: { Args: { _path: string }; Returns: boolean }
      can_receive_activity: {
        Args: { p_activity: string; p_profile: string }
        Returns: boolean
      }
      can_write: { Args: { _module: string }; Returns: boolean }
      cancel_document_upload: { Args: { p_id: string }; Returns: undefined }
      cancel_guided_sale_attachment: {
        Args: { p_attachment_id: string }
        Returns: undefined
      }
      claim_agenda_push_batch: {
        Args: { p_limit?: number; p_reminders: boolean }
        Returns: {
          id: string
          lease_id: string
        }[]
      }
      claim_due_reminders: {
        Args: Record<PropertyKey, never>
        Returns: {
          activity_id: string
          all_day: boolean
          location: string
          profile_id: string
          start_at: string
          timezone: string
          title: string
        }[]
      }
      claim_google_sync_batch: {
        Args: { p_limit?: number }
        Returns: {
          activity_id: string
          attempts: number
          claimed_at: string | null
          connection_generation: number
          created_at: string
          id: string
          is_initial_backfill: boolean
          last_error: string | null
          next_attempt_at: string
          operation: string
          profile_id: string
          status: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "google_sync_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_notification_events: {
        Args: { p_limit?: number }
        Returns: {
          activity_id: string
          actor_id: string | null
          attempts: number
          claimed_at: string | null
          created_at: string
          id: string
          kind: string
          last_error: string | null
          processed_at: string | null
          recipients: string[] | null
          snapshot: NonNullable<Json>
          status: string
          target_profile_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "notification_events"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      commercial_contract_stock: {
        Args: { p_contract_id: string; p_edition_id: string }
        Returns: {
          scope: string
          space_ids: string[]
        }[]
      }
      commercial_fee_label: { Args: { fee: string }; Returns: string }
      commercial_gross_cents: {
        Args: { p_area_m2: number; p_tariff_cents: number }
        Returns: number
      }
      commercial_sale_block: {
        Args: {
          classification: string
          ed: string
          gross: number
          sid: string
          state: string
        }
        Returns: string
      }
      commercial_sale_document_state: {
        Args: {
          p_deal_id: string
          p_document_id: string
          p_status: Database["public"]["Enums"]["contract_status"]
        }
        Returns: string
      }
      company_document_info: { Args: { p_raw: string }; Returns: Json }
      company_import_reconciliation: {
        Args: { p_batch_id: string }
        Returns: Json
      }
      company_registration_snapshot: {
        Args: { p_company_id: string }
        Returns: Json
      }
      complete_guided_sale: {
        Args: {
          p_attachment_id?: string
          p_deal_id: string
          p_payment?: Json
          p_signature_note: string
        }
        Returns: Json
      }
      contract_fee_total: { Args: { p_contract_id: string }; Returns: number }
      create_contract_from_deal: {
        Args: { p_deal_id: string }
        Returns: string
      }
      create_inspection: {
        Args: {
          p_edition_id: string
          p_inspector: string
          p_kind: Database["public"]["Enums"]["inspection_kind"]
          p_scheduled: string
          p_space_id: string
          p_template_id: string
        }
        Returns: string
      }
      deal_snapshot: { Args: { p_deal_id: string }; Returns: Json }
      delivery_transition: {
        Args: { actor_id: string; next_state: string; ticket: string }
        Returns: string
      }
      doc_entity_label: {
        Args: { _id: string; _type: string }
        Returns: string
      }
      doc_entity_module: { Args: { _type: string }; Returns: string }
      doc_safe_path: {
        Args: { _edition: string; _id: string; _name: string }
        Returns: string
      }
      doc_validate_file: {
        Args: { _name: string; _size: number }
        Returns: undefined
      }
      eco_add_email: {
        Args: {
          p_edition_id: string
          p_email: string
          p_person: string
          p_revision: number
        }
        Returns: undefined
      }
      eco_can_read_portrait: { Args: { object_name: string }; Returns: boolean }
      eco_invitation: {
        Args: {
          p_action: string
          p_edition_id: string
          p_person: string
          p_revision: number
        }
        Returns: string
      }
      eco_link_profile: {
        Args: {
          p_edition_id: string
          p_evidence: string
          p_person: string
          p_profile: string
          p_revision: number
        }
        Returns: undefined
      }
      eco_org_nodes: {
        Args: { ed: string }
        Returns: {
          area_id: string
          designation: string
          node: string
          position_id: string
          stable_key: string
        }[]
      }
      eco_org_view: { Args: { ed: string }; Returns: Json }
      eco_organization: {
        Args: { ed: string; info: Json; op: string; task: string }
        Returns: Json
      }
      enqueue_google_sync: {
        Args: {
          p_activity: string
          p_backfill?: boolean
          p_operation?: string
          p_profile: string
        }
        Returns: undefined
      }
      ensure_profile: { Args: Record<PropertyKey, never>; Returns: Json }
      external_price_choices: {
        Args: { ed: string; m2: number; policy: number; unit_id: string }
        Returns: Json
      }
      finalize_document_upload: { Args: { p_id: string }; Returns: Json }
      finance_receive_installment: {
        Args: {
          p_discount: number
          p_edition_id: string
          p_expected_paid: number
          p_installment_id: string
          p_method: string
          p_note: string
          p_paid_on: string
          p_received: number
          p_request_id: string
        }
        Returns: string
      }
      finance_schedule_sale: {
        Args: {
          p_contract_id: string
          p_edition_id: string
          p_evidence: string
          p_request_id: string
          p_schedule: Json
        }
        Returns: string
      }
      finish_agenda_push: {
        Args: {
          p_id: string
          p_lease: string
          p_reason: string
          p_receipt: string
          p_retry_seconds: number
          p_status: string
        }
        Returns: string
      }
      generate_installments: {
        Args: {
          p_contract_id: string
          p_count: number
          p_first_due: string
          p_interval_months: number
        }
        Returns: undefined
      }
      get_agenda_people: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          full_name: string
          id: string
        }[]
      }
      get_commercial_corner_review: {
        Args: { p_edition_id: string; p_space_id: string }
        Returns: Json
      }
      get_commercial_details: {
        Args: { p_edition_id: string; p_segment?: string }
        Returns: Json
      }
      get_commercial_lots: {
        Args: { p_edition_id: string; p_segment?: string }
        Returns: Json
      }
      get_commercial_overview: { Args: { p_edition_id: string }; Returns: Json }
      get_commercial_sale: {
        Args: { p_deal_id: string; p_edition_id: string }
        Returns: Json
      }
      get_company_participation: {
        Args: { p_company_id: string; p_edition_id: string }
        Returns: Json
      }
      get_company_unit_totals: {
        Args: { p_edition_id: string }
        Returns: {
          area_m2: number
          company_id: string
          contract_number: string
          contract_status: string
          price_cents: number
          segment_counts: Json
          segment_keys: string[]
          unit_count: number
        }[]
      }
      get_company_units: {
        Args: { p_company_id?: string; p_edition_id: string }
        Returns: {
          area_m2: number
          code: string
          collective: boolean
          company_id: string
          contract_id: string
          contract_number: string
          contract_status: string
          deal_id: string
          deal_status: string
          holder_name: string
          occupant_name: string
          price_cents: number
          role: string
          sector: string
          segment_key: string
          space_id: string
        }[]
      }
      get_contract_pricing_terms: {
        Args: { p_contract_id: string }
        Returns: Json
      }
      get_eco_attendees: { Args: { p_edition_id: string }; Returns: Json }
      get_ecosystem: { Args: { p_edition_id: string }; Returns: Json }
      get_exhibitor_origin_sales: {
        Args: { p_edition_id: string }
        Returns: Json
      }
      get_finance_ledger: { Args: { p_edition_id: string }; Returns: Json }
      get_guided_sale: { Args: { p_deal_id: string }; Returns: Json }
      get_guided_sale_core: { Args: { p_deal_id: string }; Returns: Json }
      get_historical_sale_pending: {
        Args: { p_edition_id: string }
        Returns: Json
      }
      get_identities: { Args: { p_module: string }; Returns: Json }
      get_map_lots: {
        Args: { p_edition_id: string; p_segment?: string }
        Returns: Json
      }
      get_my_agenda_push_active: { Args: { p_token: string }; Returns: boolean }
      get_my_google_calendar_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          backfill_done: number
          backfill_total: number
          connected_at: string
          error_code: string
          google_email: string
          last_sync_at: string
          secondary_calendar_id: string
          status: string
        }[]
      }
      get_pavilion_interior: {
        Args: {
          p_edition_id: string
          p_pavilion_number?: number
          p_revision?: number
        }
        Returns: Json
      }
      get_pavilion_interior_commercial: {
        Args: {
          p_edition_id: string
          p_floor_plan_id: string
          p_pavilion_number?: number
          p_revision: number
        }
        Returns: Json
      }
      get_reconciled_lots: {
        Args: { p_edition_id: string; p_map?: boolean; p_segment?: string }
        Returns: Json
      }
      get_reconciled_sale: {
        Args: { p_deal_id: string; p_edition_id: string }
        Returns: Json
      }
      get_sale_attachment_counts: {
        Args: { p_edition_id: string }
        Returns: {
          contracts: number
          deal_id: string
          invoices: number
        }[]
      }
      get_space_availability: {
        Args: { p_space_id: string }
        Returns: {
          active_deal_id: string
          commercial_status: string
        }[]
      }
      google_eligible_activity_ids: {
        Args: { p_profile: string }
        Returns: string[]
      }
      guided_attachment_rules: {
        Args: { p_kind: string; p_mime: string; p_name: string; p_size: number }
        Returns: undefined
      }
      guided_sale_payment: {
        Args: {
          p_edition_id: string
          p_input: Json
          p_policy_version: number
          p_segment: string
          p_total: number
        }
        Returns: Json
      }
      guided_sale_result: { Args: { p_deal_id: string }; Returns: Json }
      has_any_role: { Args: Record<PropertyKey, never>; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      historical_party_name: { Args: { p_name: string }; Returns: string }
      identity_eligible: {
        Args: { p_module: string; p_profile: string }
        Returns: boolean
      }
      identity_visible: {
        Args: {
          ed: string
          p_module: string
          p_person: string
          p_profile: string
        }
        Returns: boolean
      }
      link_commercial_external_space: {
        Args: {
          p_edition_id: string
          p_evidence: string
          p_lot_number: number
          p_space_id: string
        }
        Returns: undefined
      }
      link_document: {
        Args: { p_doc_id: string; p_entity_id: string; p_type: string }
        Returns: undefined
      }
      lock_guided_sale_edition: {
        Args: { p_edition_id: string }
        Returns: undefined
      }
      manage_ecosystem: {
        Args: { ed: string; info: Json; task: string }
        Returns: Json
      }
      normalize_party_name: { Args: { p: string }; Returns: string }
      origin_city_key: { Args: { p_name: string }; Returns: string }
      origin_document_fact: { Args: { p_raw: string }; Returns: Json }
      origin_municipality_fact: {
        Args: { p_city: string; p_ibge: string; p_state: string }
        Returns: Json
      }
      pavilion_valid_path: { Args: { p: string }; Returns: boolean }
      pavilion_valid_point: { Args: { p: Json }; Returns: boolean }
      pavilion_valid_polygon: { Args: { p: Json }; Returns: boolean }
      person_apply: {
        Args: {
          ed: string
          evidence: string
          expected: string
          item: Json
          op: string
          unit: string
        }
        Returns: Json
      }
      person_change: {
        Args: {
          action_key: string
          ed: string
          expected: number
          info: Json
          op: string
          subject: string
        }
        Returns: string
      }
      person_claim: {
        Args: {
          approved: Json
          ed: string
          evidence: string
          expected: number
          op: string
          scope: Database["public"]["Enums"]["app_role"]
          subject: string
        }
        Returns: Json
      }
      person_directory: { Args: { ed: string }; Returns: Json }
      person_finish: {
        Args: { account: string; ticket: string }
        Returns: undefined
      }
      person_hint: { Args: { t: string }; Returns: string }
      person_link_checked: {
        Args: {
          op: string
          p_edition_id: string
          p_evidence: string
          p_person: string
          p_profile: string
          p_revision: number
        }
        Returns: undefined
      }
      person_operator: { Args: { ed: string; op: string }; Returns: undefined }
      person_review: {
        Args: { ed: string; items: Json; op: string }
        Returns: Json
      }
      prepare_agenda_event: {
        Args: { p_claimed_at: string; p_event: string; p_profiles: string[] }
        Returns: number
      }
      preview_guided_sale: {
        Args: {
          p_agreed_overrides?: Json
          p_edition_id: string
          p_payment?: Json
          p_space_ids: string[]
        }
        Returns: Json
      }
      provision_initial_admin: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      reconcile_commercial_2027: {
        Args: {
          batch_id: string
          ed: string
          tokens: Json
          undo_batch?: string
        }
        Returns: Json
      }
      reconcile_contract_cancellation: {
        Args: { p_contract_id: string }
        Returns: undefined
      }
      reconcile_control_evidence_2027: {
        Args: {
          batch_id: string
          ed: string
          expected?: string
          ids: string[]
          kind_key: string
          m2: number
          quoted: number
          rate: number
          revision_id: string
          sha: string
          source_file: string
        }
        Returns: Json
      }
      record_contract_pricing_terms: {
        Args: {
          p_contract_id: string
          p_discount_evidence: string
          p_discount_modality: string
          p_expected_version: number
          p_fee_evidence: string
          p_fee_keys: string[]
          p_mixed_treatment: string
        }
        Returns: number
      }
      record_exhibitor_origin: {
        Args: {
          p_city: string
          p_cnpj: string
          p_company_id: string
          p_deal_id: string
          p_ibge: string
          p_legal_name: string
          p_note?: string
          p_source_version?: string
          p_state: string
          p_status: string
        }
        Returns: string
      }
      refresh_contract_from_deal: {
        Args: { p_contract_id: string; p_expected_version: number }
        Returns: undefined
      }
      register_payment: {
        Args: {
          p_amount_cents: number
          p_idempotency_key: string
          p_installment_id: string
          p_method: string
          p_note: string
          p_paid_on: string
        }
        Returns: string
      }
      register_push_device: {
        Args: { p_platform: string; p_token: string; p_user_agent: string }
        Returns: string
      }
      render_unit_placeholders: {
        Args: { p_body: string; p_deal_id: string }
        Returns: string
      }
      report_historical_sales: { Args: { p_batch_id: string }; Returns: Json }
      require_commercial_scope: {
        Args: { p_edition_id: string; p_segment: string }
        Returns: undefined
      }
      require_guided_sales_admin: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      require_historical_sales_admin: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      resolve_commercial_hold: {
        Args: {
          p_cause: string
          p_edition_id: string
          p_evidence: string
          p_geometry_sha256: string
          p_policy: number
          p_revision: number
          p_space_id: string
        }
        Returns: undefined
      }
      review_commercial_corner: {
        Args: {
          p_classification: string
          p_edition_id: string
          p_evidence: string
          p_expected_revision: number
          p_lot_number: number
        }
        Returns: number
      }
      review_historical_sale: {
        Args: {
          p_row: Omit<
            Database["public"]["Tables"]["historical_sale_rows"]["Row"],
            Database["public"]["Tables"]["historical_sale_rows"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      revoke_push_device: { Args: { p_token: string }; Returns: undefined }
      save_activity: {
        Args: {
          p_activity_id: string
          p_all_day: boolean
          p_assignee_ids: string[]
          p_category_id: string
          p_commission_ids: string[]
          p_description: string
          p_edition_id: string
          p_end_local: string
          p_expected_version: number
          p_idempotency_key: string
          p_kind: string
          p_location: string
          p_primary_assignee: string
          p_related_id: string
          p_related_type: string
          p_start_local: string
          p_title: string
        }
        Returns: string
      }
      save_activity_category: {
        Args: {
          p_edition_id: string
          p_id: string
          p_is_active: boolean
          p_name: string
        }
        Returns: string
      }
      save_activity_v2: {
        Args: {
          p_activity_id: string
          p_all_day: boolean
          p_assignee_ids: string[]
          p_category_id: string
          p_commission_ids: string[]
          p_description: string
          p_edition_id: string
          p_end_local: string
          p_expected_version: number
          p_idempotency_key: string
          p_kind: string
          p_location: string
          p_person_ids: string[]
          p_primary_assignee: string
          p_primary_person: string
          p_related_id: string
          p_related_type: string
          p_start_local: string
          p_title: string
        }
        Returns: string
      }
      save_commission: {
        Args: {
          p_edition_id: string
          p_id: string
          p_is_active: boolean
          p_is_coordinating: boolean
          p_name: string
        }
        Returns: string
      }
      save_company_participation: {
        Args: {
          p_company: Json
          p_company_id: string
          p_edition_id: string
          p_expected_company_updated_at: string
          p_expected_participation_version: number
          p_idempotency_key: string
          p_occupations: Json
        }
        Returns: Json
      }
      save_contract_body: {
        Args: {
          p_body: string
          p_contract_id: string
          p_expected_version: number
        }
        Returns: number
      }
      save_deal: {
        Args: {
          p_company_id: string
          p_conditions: string
          p_deal_id: string
          p_edition_id: string
          p_idempotency_key: string
          p_notes: string
          p_owner_id: string
          p_prices: number[]
          p_space_ids: string[]
        }
        Returns: string
      }
      save_guided_sale: {
        Args: {
          p_agreed_overrides: Json
          p_attachment_id?: string
          p_company: Json
          p_company_id: string
          p_edition_id: string
          p_idempotency_key: string
          p_payment: Json
          p_quote_fingerprint: string
          p_signature_note?: string
          p_space_ids: string[]
        }
        Returns: Json
      }
      search_activity_origins: {
        Args: {
          p_edition_id: string
          p_id?: string
          p_kind: string
          p_query?: string
        }
        Returns: {
          detail: string
          id: string
          label: string
        }[]
      }
      search_documents: {
        Args: {
          p_category: string
          p_collection: string
          p_edition_id: string
          p_entity_id?: string
          p_entity_type?: string
          p_from: string
          p_limit: number
          p_link_type: string
          p_offset: number
          p_q: string
          p_scope: string
          p_sort: string
          p_to: string
          p_uploader: string
        }
        Returns: Json
      }
      set_activity_status: {
        Args: {
          p_activity_id: string
          p_expected_version: number
          p_status: Database["public"]["Enums"]["activity_status"]
        }
        Returns: number
      }
      set_contract_status: {
        Args: {
          p_contract_id: string
          p_note: string
          p_to: Database["public"]["Enums"]["contract_status"]
        }
        Returns: undefined
      }
      space_segment_key: {
        Args: { p_code: string; p_sector: string }
        Returns: string
      }
      stage_company_import: {
        Args: { p_file_sha256: string; p_rows: Json; p_source_name: string }
        Returns: Json
      }
      stage_historical_sales: {
        Args: {
          p_edition_id: string
          p_file_sha256: string
          p_original_sha256: string
          p_p8_collective_confirmed?: boolean
          p_row_count: number
          p_rows: Json
        }
        Returns: string
      }
      start_agenda_push: {
        Args: { p_id: string; p_lease: string }
        Returns: {
          activity_id: string
          fcm_token: string
          kind: string
          snapshot: Json
        }[]
      }
      transition_deal: {
        Args: {
          p_deal_id: string
          p_note: string
          p_to: Database["public"]["Enums"]["deal_status"]
        }
        Returns: undefined
      }
      unlink_document: {
        Args: { p_doc_id: string; p_entity_id: string; p_type: string }
        Returns: undefined
      }
      update_document_meta: {
        Args: {
          p_category: string
          p_description: string
          p_root_id: string
          p_title: string
        }
        Returns: undefined
      }
      validate_activity_reference: {
        Args: {
          p_edition_id: string
          p_related_id: string
          p_related_type: string
        }
        Returns: undefined
      }
      validate_doc_entity: {
        Args: { _edition: string; _id: string; _type: string }
        Returns: undefined
      }
    }
    Enums: {
      activity_status: "aberta" | "concluida" | "cancelada"
      app_role: "admin" | "comercial" | "financeiro" | "operacao" | "consulta"
      contract_status: "elaboracao" | "emitido" | "assinado" | "cancelado"
      deal_status:
        | "proposta"
        | "negociacao"
        | "reservada"
        | "contratada"
        | "perdida"
        | "cancelada"
      inspection_kind: "entrega" | "devolucao"
      inspection_status: "agendada" | "em_andamento" | "concluida"
      installment_status: "aberta" | "paga" | "cancelada"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      activity_status: ["aberta", "concluida", "cancelada"],
      app_role: ["admin", "comercial", "financeiro", "operacao", "consulta"],
      contract_status: ["elaboracao", "emitido", "assinado", "cancelado"],
      deal_status: [
        "proposta",
        "negociacao",
        "reservada",
        "contratada",
        "perdida",
        "cancelada",
      ],
      inspection_kind: ["entrega", "devolucao"],
      inspection_status: ["agendada", "em_andamento", "concluida"],
      installment_status: ["aberta", "paga", "cancelada"],
    },
  },
} as const
