// Generated from the Supabase development project (njrhqkhmeipbuqptesyx) schema,
// public schema only. Do not edit by hand; regenerate after every migration
// (Supabase MCP generate_typescript_types, or `supabase gen types typescript`).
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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      agenda_entries: {
        Row: {
          added_at: string
          conference_id: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          conference_id: string
          session_id: string
          user_id: string
        }
        Update: {
          added_at?: string
          conference_id?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_entries_session_fkey"
            columns: ["conference_id", "session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["conference_id", "id"]
          },
        ]
      }
      announcements: {
        Row: {
          conference_id: string
          created_at: string
          expires_at: string | null
          id: string
          message: string
          priority: string
          published_at: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conference_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          message: string
          priority?: string
          published_at?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          conference_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          message?: string
          priority?: string
          published_at?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      attendee_directory: {
        Row: {
          attendee_profile_id: string
          biography: string | null
          conference_id: string
          first_name: string
          interests: string[]
          last_name: string
          linkedin_url: string | null
          organization: string | null
          photo_url: string | null
          professional_title: string | null
          public_email: string | null
          speaker_id: string | null
          updated_at: string
          user_id: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          attendee_profile_id: string
          biography?: string | null
          conference_id: string
          first_name: string
          interests?: string[]
          last_name: string
          linkedin_url?: string | null
          organization?: string | null
          photo_url?: string | null
          professional_title?: string | null
          public_email?: string | null
          speaker_id?: string | null
          updated_at?: string
          user_id: string
          website_url?: string | null
        }
        Update: {
          attendee_profile_id?: string
          biography?: string | null
          conference_id?: string
          first_name?: string
          interests?: string[]
          last_name?: string
          linkedin_url?: string | null
          organization?: string | null
          photo_url?: string | null
          professional_title?: string | null
          public_email?: string | null
          speaker_id?: string | null
          updated_at?: string
          user_id?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendee_directory_profile_fkey"
            columns: ["conference_id", "attendee_profile_id"]
            isOneToOne: false
            referencedRelation: "attendee_profiles"
            referencedColumns: ["conference_id", "id"]
          },
          {
            foreignKeyName: "attendee_directory_speaker_fkey"
            columns: ["conference_id", "speaker_id"]
            isOneToOne: false
            referencedRelation: "speakers"
            referencedColumns: ["conference_id", "id"]
          },
        ]
      }
      attendee_profiles: {
        Row: {
          biography: string | null
          conference_id: string
          created_at: string
          directory_consent_at: string | null
          directory_opt_in: boolean
          first_name: string
          id: string
          interests: string[]
          last_name: string
          linkedin_url: string | null
          organization: string | null
          photo_url: string | null
          professional_title: string | null
          public_email: string | null
          show_public_email: boolean
          updated_at: string
          user_id: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          biography?: string | null
          conference_id: string
          created_at?: string
          directory_consent_at?: string | null
          directory_opt_in?: boolean
          first_name: string
          id?: string
          interests?: string[]
          last_name: string
          linkedin_url?: string | null
          organization?: string | null
          photo_url?: string | null
          professional_title?: string | null
          public_email?: string | null
          show_public_email?: boolean
          updated_at?: string
          user_id: string
          website_url?: string | null
        }
        Update: {
          biography?: string | null
          conference_id?: string
          created_at?: string
          directory_consent_at?: string | null
          directory_opt_in?: boolean
          first_name?: string
          id?: string
          interests?: string[]
          last_name?: string
          linkedin_url?: string | null
          organization?: string | null
          photo_url?: string | null
          professional_title?: string | null
          public_email?: string | null
          show_public_email?: boolean
          updated_at?: string
          user_id?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendee_profiles_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_user_id: string | null
          conference_id: string | null
          entity_id: string | null
          entity_type: string
          id: string
          occurred_at: string
          safe_metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          conference_id?: string | null
          entity_id?: string | null
          entity_type: string
          id?: string
          occurred_at?: string
          safe_metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          conference_id?: string | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          occurred_at?: string
          safe_metadata?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      conference_admins: {
        Row: {
          conference_id: string
          created_at: string
          created_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conference_id: string
          created_at?: string
          created_by?: string | null
          user_id: string
        }
        Update: {
          conference_id?: string
          created_at?: string
          created_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conference_admins_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      conference_assets: {
        Row: {
          byte_size: number
          conference_id: string
          content_sha256: string | null
          created_at: string
          created_by: string | null
          height: number | null
          id: string
          kind: string
          label: string
          mime_type: string
          status: string
          storage_path: string | null
          updated_at: string
          validated_at: string | null
          validated_object_id: string | null
          validation_error: string | null
          validation_status: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          conference_id: string
          content_sha256?: string | null
          created_at?: string
          created_by?: string | null
          height?: number | null
          id?: string
          kind: string
          label: string
          mime_type: string
          status?: string
          storage_path?: never
          updated_at?: string
          validated_at?: string | null
          validated_object_id?: string | null
          validation_error?: string | null
          validation_status?: string
          width?: number | null
        }
        Update: {
          byte_size?: number
          conference_id?: string
          content_sha256?: string | null
          created_at?: string
          created_by?: string | null
          height?: number | null
          id?: string
          kind?: string
          label?: string
          mime_type?: string
          status?: string
          storage_path?: never
          updated_at?: string
          validated_at?: string | null
          validated_object_id?: string | null
          validation_error?: string | null
          validation_status?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "conference_assets_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      conference_creation_requests: {
        Row: {
          conference_id: string
          created_at: string
          fingerprint: string
          idempotency_key: string
          result: NonNullable<Json>
          source_conference_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conference_id: string
          created_at?: string
          fingerprint: string
          idempotency_key: string
          result: NonNullable<Json>
          source_conference_id: string
          user_id: string
        }
        Update: {
          conference_id?: string
          created_at?: string
          fingerprint?: string
          idempotency_key?: string
          result?: NonNullable<Json>
          source_conference_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conference_creation_requests_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conference_creation_requests_source_conference_id_fkey"
            columns: ["source_conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      conference_creators: {
        Row: {
          created_at: string
          created_by: string | null
          organization_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          organization_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conference_creators_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      conference_days: {
        Row: {
          conference_id: string
          created_at: string
          date: string
          day_number: number
          description: string | null
          id: string
          status: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conference_id: string
          created_at?: string
          date: string
          day_number: number
          description?: string | null
          id?: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          conference_id?: string
          created_at?: string
          date?: string
          day_number?: number
          description?: string | null
          id?: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conference_days_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      conference_memberships: {
        Row: {
          conference_id: string
          created_at: string
          id: string
          registrant_id: string
          status: string
          updated_at: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          conference_id: string
          created_at?: string
          id?: string
          registrant_id: string
          status?: string
          updated_at?: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          conference_id?: string
          created_at?: string
          id?: string
          registrant_id?: string
          status?: string
          updated_at?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conference_memberships_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conference_memberships_registrant_fkey"
            columns: ["conference_id", "registrant_id"]
            isOneToOne: false
            referencedRelation: "conference_registrants"
            referencedColumns: ["conference_id", "id"]
          },
        ]
      }
      conference_registrants: {
        Row: {
          access_source: string
          conference_id: string
          decided_at: string | null
          decided_by: string | null
          external_registration_id: string | null
          first_name: string | null
          full_name: string | null
          id: string
          imported_at: string
          last_name: string | null
          normalized_email: string | null
          registration_email: string
          registration_status: string
          revoked_reason: string | null
          source_registered_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_source?: string
          conference_id: string
          decided_at?: string | null
          decided_by?: string | null
          external_registration_id?: string | null
          first_name?: string | null
          full_name?: string | null
          id?: string
          imported_at?: string
          last_name?: string | null
          normalized_email?: never
          registration_email: string
          registration_status?: string
          revoked_reason?: string | null
          source_registered_at?: string | null
          updated_at?: string
        }
        Update: {
          access_source?: string
          conference_id?: string
          decided_at?: string | null
          decided_by?: string | null
          external_registration_id?: string | null
          first_name?: string | null
          full_name?: string | null
          id?: string
          imported_at?: string
          last_name?: string | null
          normalized_email?: never
          registration_email?: string
          registration_status?: string
          revoked_reason?: string | null
          source_registered_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conference_registrants_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      conferences: {
        Row: {
          accent_color: string | null
          background_color: string | null
          contact_email: string | null
          contact_name: string | null
          created_at: string
          description: string | null
          directory_open: boolean
          end_date: string | null
          evaluation_url: string | null
          id: string
          location: string | null
          logo_asset_id: string | null
          logo_url: string | null
          name: string
          organization_id: string
          primary_color: string | null
          published_at: string | null
          registration_links: NonNullable<Json>
          registration_url: string | null
          secondary_color: string | null
          short_name: string
          slug: string
          start_date: string | null
          status: string
          subtle_color: string | null
          time_zone: string
          updated_at: string
          welcome_message: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          background_color?: string | null
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          description?: string | null
          directory_open?: boolean
          end_date?: string | null
          evaluation_url?: string | null
          id?: string
          location?: string | null
          logo_asset_id?: string | null
          logo_url?: string | null
          name: string
          organization_id: string
          primary_color?: string | null
          published_at?: string | null
          registration_links?: NonNullable<Json>
          registration_url?: string | null
          secondary_color?: string | null
          short_name: string
          slug: string
          start_date?: string | null
          status?: string
          subtle_color?: string | null
          time_zone: string
          updated_at?: string
          welcome_message?: string | null
          year?: number | null
        }
        Update: {
          accent_color?: string | null
          background_color?: string | null
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          description?: string | null
          directory_open?: boolean
          end_date?: string | null
          evaluation_url?: string | null
          id?: string
          location?: string | null
          logo_asset_id?: string | null
          logo_url?: string | null
          name?: string
          organization_id?: string
          primary_color?: string | null
          published_at?: string | null
          registration_links?: NonNullable<Json>
          registration_url?: string | null
          secondary_color?: string | null
          short_name?: string
          slug?: string
          start_date?: string | null
          status?: string
          subtle_color?: string | null
          time_zone?: string
          updated_at?: string
          welcome_message?: string | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "conferences_logo_asset_fkey"
            columns: ["id", "logo_asset_id"]
            isOneToOne: false
            referencedRelation: "conference_assets"
            referencedColumns: ["conference_id", "id"]
          },
          {
            foreignKeyName: "conferences_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      information_items: {
        Row: {
          category: string | null
          conference_id: string
          content: string
          created_at: string
          display_order: number
          id: string
          is_pending: boolean
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          conference_id: string
          content: string
          created_at?: string
          display_order?: number
          id?: string
          is_pending?: boolean
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          conference_id?: string
          content?: string
          created_at?: string
          display_order?: number
          id?: string
          is_pending?: boolean
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "information_items_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      registration_import_batches: {
        Row: {
          completed_at: string
          conference_id: string
          counts: NonNullable<Json>
          created_at: string
          created_by: string | null
          file_label: string | null
          id: string
          idempotency_key: string
          rows_read: number
          source_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          conference_id: string
          counts: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          file_label?: string | null
          id?: string
          idempotency_key: string
          rows_read: number
          source_id: string
          status?: string
        }
        Update: {
          completed_at?: string
          conference_id?: string
          counts?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          file_label?: string | null
          id?: string
          idempotency_key?: string
          rows_read?: number
          source_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "registration_import_batches_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registration_import_batches_source_fkey"
            columns: ["conference_id", "source_id"]
            isOneToOne: false
            referencedRelation: "registration_sources"
            referencedColumns: ["conference_id", "id"]
          },
        ]
      }
      registration_source_observations: {
        Row: {
          conference_id: string
          first_batch_id: string
          first_seen_at: string
          last_batch_id: string
          last_meaning: string
          last_seen_at: string
          last_status: string | null
          registrant_id: string
          source_id: string
        }
        ComputedFields: never
        Insert: {
          conference_id: string
          first_batch_id: string
          first_seen_at?: string
          last_batch_id: string
          last_meaning: string
          last_seen_at?: string
          last_status?: string | null
          registrant_id: string
          source_id: string
        }
        Update: {
          conference_id?: string
          first_batch_id?: string
          first_seen_at?: string
          last_batch_id?: string
          last_meaning?: string
          last_seen_at?: string
          last_status?: string | null
          registrant_id?: string
          source_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "registration_source_observations_first_batch_fkey"
            columns: ["conference_id", "first_batch_id"]
            isOneToOne: false
            referencedRelation: "registration_import_batches"
            referencedColumns: ["conference_id", "id"]
          },
          {
            foreignKeyName: "registration_source_observations_last_batch_fkey"
            columns: ["conference_id", "last_batch_id"]
            isOneToOne: false
            referencedRelation: "registration_import_batches"
            referencedColumns: ["conference_id", "id"]
          },
          {
            foreignKeyName: "registration_source_observations_registrant_fkey"
            columns: ["conference_id", "registrant_id"]
            isOneToOne: false
            referencedRelation: "conference_registrants"
            referencedColumns: ["conference_id", "id"]
          },
          {
            foreignKeyName: "registration_source_observations_source_fkey"
            columns: ["conference_id", "source_id"]
            isOneToOne: false
            referencedRelation: "registration_sources"
            referencedColumns: ["conference_id", "id"]
          },
        ]
      }
      registration_sources: {
        Row: {
          conference_id: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          notes: string | null
          status_mappings: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conference_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          notes?: string | null
          status_mappings?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          conference_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          notes?: string | null
          status_mappings?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "registration_sources_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      resources: {
        Row: {
          asset_id: string | null
          availability_status: string
          conference_id: string
          created_at: string
          description: string | null
          display_order: number
          id: string
          kind: string
          status: string
          storage_path: string | null
          title: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          availability_status?: string
          conference_id: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          kind?: string
          status?: string
          storage_path?: string | null
          title: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          asset_id?: string | null
          availability_status?: string
          conference_id?: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          kind?: string
          status?: string
          storage_path?: string | null
          title?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "resources_asset_fkey"
            columns: ["conference_id", "asset_id"]
            isOneToOne: false
            referencedRelation: "conference_assets"
            referencedColumns: ["conference_id", "id"]
          },
          {
            foreignKeyName: "resources_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          accessibility_notes: string | null
          capacity: number | null
          conference_id: string
          created_at: string
          description: string | null
          display_order: number
          id: string
          name: string
          status: string
          updated_at: string
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          accessibility_notes?: string | null
          capacity?: number | null
          conference_id: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          name: string
          status?: string
          updated_at?: string
          venue_id: string
        }
        Update: {
          accessibility_notes?: string | null
          capacity?: number | null
          conference_id?: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          name?: string
          status?: string
          updated_at?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rooms_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rooms_venue_fkey"
            columns: ["conference_id", "venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["conference_id", "id"]
          },
        ]
      }
      saved_contacts: {
        Row: {
          conference_id: string
          created_at: string
          note: string | null
          note_version: number
          owner_user_id: string
          target_profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conference_id: string
          created_at?: string
          note?: string | null
          note_version?: number
          owner_user_id: string
          target_profile_id: string
          updated_at?: string
        }
        Update: {
          conference_id?: string
          created_at?: string
          note?: string | null
          note_version?: number
          owner_user_id?: string
          target_profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_contacts_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_contacts_target_fkey"
            columns: ["conference_id", "target_profile_id"]
            isOneToOne: false
            referencedRelation: "attendee_directory"
            referencedColumns: ["conference_id", "attendee_profile_id"]
          },
        ]
      }
      session_speakers: {
        Row: {
          conference_id: string
          created_at: string
          display_order: number
          optional_role: string | null
          session_id: string
          speaker_id: string
        }
        ComputedFields: never
        Insert: {
          conference_id: string
          created_at?: string
          display_order?: number
          optional_role?: string | null
          session_id: string
          speaker_id: string
        }
        Update: {
          conference_id?: string
          created_at?: string
          display_order?: number
          optional_role?: string | null
          session_id?: string
          speaker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_speakers_session_fkey"
            columns: ["conference_id", "session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["conference_id", "id"]
          },
          {
            foreignKeyName: "session_speakers_speaker_fkey"
            columns: ["conference_id", "speaker_id"]
            isOneToOne: false
            referencedRelation: "speakers"
            referencedColumns: ["conference_id", "id"]
          },
        ]
      }
      session_types: {
        Row: {
          conference_id: string
          created_at: string
          description: string | null
          display_order: number
          id: string
          name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conference_id: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          conference_id?: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_types_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          conference_id: string
          created_at: string
          day_id: string
          description: string | null
          display_order: number
          end_at: string
          featured: boolean
          first_published_at: string | null
          id: string
          notice: string | null
          room_id: string | null
          schedule_status: string
          short_description: string | null
          start_at: string
          status: string
          title: string
          track_id: string | null
          type_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conference_id: string
          created_at?: string
          day_id: string
          description?: string | null
          display_order?: number
          end_at: string
          featured?: boolean
          first_published_at?: string | null
          id?: string
          notice?: string | null
          room_id?: string | null
          schedule_status?: string
          short_description?: string | null
          start_at: string
          status?: string
          title: string
          track_id?: string | null
          type_id: string
          updated_at?: string
        }
        Update: {
          conference_id?: string
          created_at?: string
          day_id?: string
          description?: string | null
          display_order?: number
          end_at?: string
          featured?: boolean
          first_published_at?: string | null
          id?: string
          notice?: string | null
          room_id?: string | null
          schedule_status?: string
          short_description?: string | null
          start_at?: string
          status?: string
          title?: string
          track_id?: string | null
          type_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessions_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_day_fkey"
            columns: ["conference_id", "day_id"]
            isOneToOne: false
            referencedRelation: "conference_days"
            referencedColumns: ["conference_id", "id"]
          },
          {
            foreignKeyName: "sessions_room_fkey"
            columns: ["conference_id", "room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["conference_id", "id"]
          },
          {
            foreignKeyName: "sessions_track_fkey"
            columns: ["conference_id", "track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["conference_id", "id"]
          },
          {
            foreignKeyName: "sessions_type_fkey"
            columns: ["conference_id", "type_id"]
            isOneToOne: false
            referencedRelation: "session_types"
            referencedColumns: ["conference_id", "id"]
          },
        ]
      }
      speaker_accounts: {
        Row: {
          conference_id: string
          created_at: string
          created_by: string | null
          directory_disclosure: boolean
          disclosure_consent_at: string | null
          speaker_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conference_id: string
          created_at?: string
          created_by?: string | null
          directory_disclosure?: boolean
          disclosure_consent_at?: string | null
          speaker_id: string
          user_id: string
        }
        Update: {
          conference_id?: string
          created_at?: string
          created_by?: string | null
          directory_disclosure?: boolean
          disclosure_consent_at?: string | null
          speaker_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "speaker_accounts_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "speaker_accounts_speaker_fkey"
            columns: ["conference_id", "speaker_id"]
            isOneToOne: true
            referencedRelation: "speakers"
            referencedColumns: ["conference_id", "id"]
          },
        ]
      }
      speakers: {
        Row: {
          biography: string | null
          conference_id: string
          created_at: string
          featured: boolean
          first_name: string
          id: string
          last_name: string
          linkedin_url: string | null
          organization: string | null
          photo_asset_id: string | null
          photo_url: string | null
          professional_title: string | null
          status: string
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          biography?: string | null
          conference_id: string
          created_at?: string
          featured?: boolean
          first_name: string
          id?: string
          last_name: string
          linkedin_url?: string | null
          organization?: string | null
          photo_asset_id?: string | null
          photo_url?: string | null
          professional_title?: string | null
          status?: string
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          biography?: string | null
          conference_id?: string
          created_at?: string
          featured?: boolean
          first_name?: string
          id?: string
          last_name?: string
          linkedin_url?: string | null
          organization?: string | null
          photo_asset_id?: string | null
          photo_url?: string | null
          professional_title?: string | null
          status?: string
          updated_at?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "speakers_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "speakers_photo_asset_fkey"
            columns: ["conference_id", "photo_asset_id"]
            isOneToOne: false
            referencedRelation: "conference_assets"
            referencedColumns: ["conference_id", "id"]
          },
        ]
      }
      sponsors: {
        Row: {
          conference_id: string
          created_at: string
          description: string | null
          display_order: number
          id: string
          logo_asset_id: string | null
          logo_url: string | null
          name: string
          status: string
          tier: string | null
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          conference_id: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          logo_asset_id?: string | null
          logo_url?: string | null
          name: string
          status?: string
          tier?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          conference_id?: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          logo_asset_id?: string | null
          logo_url?: string | null
          name?: string
          status?: string
          tier?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sponsors_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sponsors_logo_asset_fkey"
            columns: ["conference_id", "logo_asset_id"]
            isOneToOne: false
            referencedRelation: "conference_assets"
            referencedColumns: ["conference_id", "id"]
          },
        ]
      }
      tracks: {
        Row: {
          color: string | null
          conference_id: string
          created_at: string
          description: string | null
          display_order: number
          id: string
          name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          conference_id: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          conference_id?: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tracks_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          created_at: string
          first_name: string | null
          last_name: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          first_name?: string | null
          last_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          first_name?: string | null
          last_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      venues: {
        Row: {
          accessibility_notes: string | null
          address: string | null
          city: string | null
          conference_id: string
          country: string | null
          created_at: string
          description: string | null
          display_order: number
          id: string
          latitude: number | null
          longitude: number | null
          map_url: string | null
          name: string
          parking_notes: string | null
          postal_code: string | null
          region: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accessibility_notes?: string | null
          address?: string | null
          city?: string | null
          conference_id: string
          country?: string | null
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          latitude?: number | null
          longitude?: number | null
          map_url?: string | null
          name: string
          parking_notes?: string | null
          postal_code?: string | null
          region?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          accessibility_notes?: string | null
          address?: string | null
          city?: string | null
          conference_id?: string
          country?: string | null
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          latitude?: number | null
          longitude?: number | null
          map_url?: string | null
          name?: string
          parking_notes?: string | null
          postal_code?: string | null
          region?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "venues_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_add_registrant: {
        Args: { p_conference_id: string; p_email: string; p_full_name: string }
        Returns: {
          access_source: string
          conference_id: string
          decided_at: string | null
          decided_by: string | null
          external_registration_id: string | null
          first_name: string | null
          full_name: string | null
          id: string
          imported_at: string
          last_name: string | null
          normalized_email: string | null
          registration_email: string
          registration_status: string
          revoked_reason: string | null
          source_registered_at: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "conference_registrants"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_asset_validation_target: {
        Args: { p_asset_id: string }
        Returns: {
          actor_user_id: string
          asset_id: string
          byte_size: number
          conference_id: string
          kind: string
          mime_type: string
          object_id: string
          object_mimetype: string
          object_size: number
          status: string
          storage_path: string
          validation_status: string
        }[]
      }
      admin_commit_registration_import: {
        Args: {
          p_approved_reinstatements: number[]
          p_approved_revocations: number[]
          p_conference_id: string
          p_excluded_rows: number[]
          p_file_label: string
          p_idempotency_key: string
          p_options: Json
          p_rows: Json
          p_source_id: string
          p_token: string
        }
        Returns: Json
      }
      admin_create_asset: {
        Args: {
          p_byte_size: number
          p_conference_id: string
          p_height: number
          p_kind: string
          p_label: string
          p_mime_type: string
          p_width: number
        }
        Returns: {
          byte_size: number
          conference_id: string
          content_sha256: string | null
          created_at: string
          created_by: string | null
          height: number | null
          id: string
          kind: string
          label: string
          mime_type: string
          status: string
          storage_path: string | null
          updated_at: string
          validated_at: string | null
          validated_object_id: string | null
          validation_error: string | null
          validation_status: string
          width: number | null
        }
        SetofOptions: {
          from: "*"
          to: "conference_assets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_finalize_asset: {
        Args: { p_asset_id: string }
        Returns: {
          byte_size: number
          conference_id: string
          content_sha256: string | null
          created_at: string
          created_by: string | null
          height: number | null
          id: string
          kind: string
          label: string
          mime_type: string
          status: string
          storage_path: string | null
          updated_at: string
          validated_at: string | null
          validated_object_id: string | null
          validation_error: string | null
          validation_status: string
          width: number | null
        }
        SetofOptions: {
          from: "*"
          to: "conference_assets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_find_speaker_link_candidates: {
        Args: { p_conference_id: string; p_search: string }
        Returns: Json
      }
      admin_forget_asset: { Args: { p_asset_id: string }; Returns: undefined }
      admin_link_speaker: {
        Args: {
          p_conference_id: string
          p_registrant_id: string
          p_speaker_id: string
        }
        Returns: Json
      }
      admin_list_assets: {
        Args: { p_conference_id: string }
        Returns: {
          byte_size: number
          created_at: string
          height: number
          id: string
          in_use: boolean
          kind: string
          label: string
          mime_type: string
          status: string
          storage_path: string
          stored: boolean
          validated_at: string
          validation_error: string
          validation_status: string
          width: number
        }[]
      }
      admin_list_speaker_links: {
        Args: { p_conference_id: string }
        Returns: Json
      }
      admin_preview_registration_import: {
        Args: {
          p_conference_id: string
          p_options: Json
          p_rows: Json
          p_source_id: string
        }
        Returns: Json
      }
      admin_save_session: {
        Args: {
          p_conference_id: string
          p_expected_updated_at: string
          p_session: Json
          p_session_id: string
          p_speakers: Json
        }
        Returns: {
          conference_id: string
          created_at: string
          day_id: string
          description: string | null
          display_order: number
          end_at: string
          featured: boolean
          first_published_at: string | null
          id: string
          notice: string | null
          room_id: string | null
          schedule_status: string
          short_description: string | null
          start_at: string
          status: string
          title: string
          track_id: string | null
          type_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_set_registrant_access: {
        Args: {
          p_action: string
          p_expected_updated_at: string
          p_reason: string
          p_registrant_id: string
        }
        Returns: Json
      }
      admin_unlink_speaker: {
        Args: {
          p_conference_id: string
          p_linked_at: string
          p_speaker_id: string
        }
        Returns: undefined
      }
      admin_update_registrant: {
        Args: {
          p_email: string
          p_expected_updated_at: string
          p_full_name: string
          p_registrant_id: string
        }
        Returns: {
          access_source: string
          conference_id: string
          decided_at: string | null
          decided_by: string | null
          external_registration_id: string | null
          first_name: string | null
          full_name: string | null
          id: string
          imported_at: string
          last_name: string | null
          normalized_email: string | null
          registration_email: string
          registration_status: string
          revoked_reason: string | null
          source_registered_at: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "conference_registrants"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      clear_saved_contacts: {
        Args: { p_conference_id: string }
        Returns: number
      }
      create_next_conference: {
        Args: {
          p_end_date: string
          p_idempotency_key: string
          p_name: string
          p_options: Json
          p_short_name: string
          p_slug: string
          p_source_conference_id: string
          p_start_date: string
          p_time_zone: string
        }
        Returns: Json
      }
      list_saved_contacts: {
        Args: { p_conference_id: string }
        Returns: {
          attendee_profile_id: string
          note: string
          note_version: number
          saved_at: string
          updated_at: string
        }[]
      }
      my_conference_data: {
        Args: Record<PropertyKey, never>
        Returns: {
          agenda_count: number
          conference_id: string
          conference_name: string
          conference_status: string
          directory_listed: boolean
          email_shared: boolean
          has_profile: boolean
          saved_contact_count: number
        }[]
      }
      my_speaker_link: { Args: { p_conference_id: string }; Returns: Json }
      remove_saved_contact: {
        Args: {
          p_attendee_profile_id: string
          p_conference_id: string
          p_expected_note_version?: number
        }
        Returns: boolean
      }
      save_contact: {
        Args: { p_attendee_profile_id: string; p_conference_id: string }
        Returns: {
          attendee_profile_id: string
          note: string
          note_version: number
          saved_at: string
          updated_at: string
        }[]
      }
      service_record_asset_validation: {
        Args: {
          p_actor: string
          p_asset_id: string
          p_error: string
          p_height: number
          p_object_id: string
          p_passed: boolean
          p_sha256: string
          p_width: number
        }
        Returns: {
          byte_size: number
          conference_id: string
          content_sha256: string | null
          created_at: string
          created_by: string | null
          height: number | null
          id: string
          kind: string
          label: string
          mime_type: string
          status: string
          storage_path: string | null
          updated_at: string
          validated_at: string | null
          validated_object_id: string | null
          validation_error: string | null
          validation_status: string
          width: number | null
        }
        SetofOptions: {
          from: "*"
          to: "conference_assets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_saved_contact_note: {
        Args: {
          p_attendee_profile_id: string
          p_conference_id: string
          p_expected_version: number
          p_note: string
        }
        Returns: {
          attendee_profile_id: string
          note: string
          note_version: number
          saved_at: string
          updated_at: string
        }[]
      }
      set_speaker_directory_disclosure: {
        Args: { p_conference_id: string; p_enabled: boolean }
        Returns: boolean
      }
      verify_conference_membership: {
        Args: { p_conference_id: string }
        Returns: string
      }
      withdraw_directory_consent: {
        Args: { p_conference_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
