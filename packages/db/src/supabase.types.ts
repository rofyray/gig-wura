export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      admin_notes: {
        Row: {
          author_id: string;
          body: string;
          created_at: string;
          id: string;
          target_id: string;
          target_table: string;
        };
        Insert: {
          author_id: string;
          body: string;
          created_at?: string;
          id?: string;
          target_id: string;
          target_table: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          created_at?: string;
          id?: string;
          target_id?: string;
          target_table?: string;
        };
        Relationships: [
          {
            foreignKeyName: "admin_notes_author_id_users_id_fk";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "admin_notes_author_id_users_id_fk";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string;
          after: Json | null;
          before: Json | null;
          created_at: string;
          id: string;
          reason: string;
          scopes: string[];
          target_id: string;
          target_table: string;
        };
        Insert: {
          action: string;
          actor_id: string;
          after?: Json | null;
          before?: Json | null;
          created_at?: string;
          id?: string;
          reason: string;
          scopes?: string[];
          target_id: string;
          target_table: string;
        };
        Update: {
          action?: string;
          actor_id?: string;
          after?: Json | null;
          before?: Json | null;
          created_at?: string;
          id?: string;
          reason?: string;
          scopes?: string[];
          target_id?: string;
          target_table?: string;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_users_id_fk";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_logs_actor_id_users_id_fk";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
        };
        Insert: {
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_users_id_fk";
            columns: ["blocked_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blocks_blocked_id_users_id_fk";
            columns: ["blocked_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "blocks_blocker_id_users_id_fk";
            columns: ["blocker_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blocks_blocker_id_users_id_fk";
            columns: ["blocker_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      categories: {
        Row: {
          created_at: string;
          description_key: string;
          icon: string;
          id: string;
          name_key: string;
          slug: string;
          sort_order: number;
        };
        Insert: {
          created_at?: string;
          description_key: string;
          icon: string;
          id: string;
          name_key: string;
          slug: string;
          sort_order?: number;
        };
        Update: {
          created_at?: string;
          description_key?: string;
          icon?: string;
          id?: string;
          name_key?: string;
          slug?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      clearing_items: {
        Row: {
          amount_pesewas: number;
          available_at: string;
          contract_id: string;
          created_at: string;
          id: string;
          milestone_id: string;
          status: Database["public"]["Enums"]["clearing_status"];
          user_id: string;
        };
        Insert: {
          amount_pesewas: number;
          available_at: string;
          contract_id: string;
          created_at?: string;
          id?: string;
          milestone_id: string;
          status?: Database["public"]["Enums"]["clearing_status"];
          user_id: string;
        };
        Update: {
          amount_pesewas?: number;
          available_at?: string;
          contract_id?: string;
          created_at?: string;
          id?: string;
          milestone_id?: string;
          status?: Database["public"]["Enums"]["clearing_status"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clearing_items_contract_id_contracts_id_fk";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clearing_items_milestone_id_milestones_id_fk";
            columns: ["milestone_id"];
            isOneToOne: false;
            referencedRelation: "milestones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clearing_items_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clearing_items_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      client_profiles: {
        Row: {
          business_name: string | null;
          city: string | null;
          created_at: string;
          entity_type: Database["public"]["Enums"]["entity_type"] | null;
          industry: string | null;
          links: Json | null;
          name: string | null;
          region: Database["public"]["Enums"]["ghana_region"] | null;
          stats: Json;
          team_size: string | null;
          updated_at: string;
          user_id: string;
          verified_payment: boolean;
          verified_phone: boolean;
        };
        Insert: {
          business_name?: string | null;
          city?: string | null;
          created_at?: string;
          entity_type?: Database["public"]["Enums"]["entity_type"] | null;
          industry?: string | null;
          links?: Json | null;
          name?: string | null;
          region?: Database["public"]["Enums"]["ghana_region"] | null;
          stats?: Json;
          team_size?: string | null;
          updated_at?: string;
          user_id: string;
          verified_payment?: boolean;
          verified_phone?: boolean;
        };
        Update: {
          business_name?: string | null;
          city?: string | null;
          created_at?: string;
          entity_type?: Database["public"]["Enums"]["entity_type"] | null;
          industry?: string | null;
          links?: Json | null;
          name?: string | null;
          region?: Database["public"]["Enums"]["ghana_region"] | null;
          stats?: Json;
          team_size?: string | null;
          updated_at?: string;
          user_id?: string;
          verified_payment?: boolean;
          verified_phone?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "client_profiles_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_profiles_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      concierge_requests: {
        Row: {
          assigned_to: string | null;
          budget_hint: string | null;
          category_id: string | null;
          client_id: string | null;
          contact: Json;
          created_at: string;
          id: string;
          internal_notes: string | null;
          need: string;
          shortlist: Json;
          status: Database["public"]["Enums"]["concierge_status"];
          timeline_hint: string | null;
          updated_at: string;
        };
        Insert: {
          assigned_to?: string | null;
          budget_hint?: string | null;
          category_id?: string | null;
          client_id?: string | null;
          contact: Json;
          created_at?: string;
          id?: string;
          internal_notes?: string | null;
          need: string;
          shortlist?: Json;
          status?: Database["public"]["Enums"]["concierge_status"];
          timeline_hint?: string | null;
          updated_at?: string;
        };
        Update: {
          assigned_to?: string | null;
          budget_hint?: string | null;
          category_id?: string | null;
          client_id?: string | null;
          contact?: Json;
          created_at?: string;
          id?: string;
          internal_notes?: string | null;
          need?: string;
          shortlist?: Json;
          status?: Database["public"]["Enums"]["concierge_status"];
          timeline_hint?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "concierge_requests_assigned_to_users_id_fk";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concierge_requests_assigned_to_users_id_fk";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "concierge_requests_category_id_categories_id_fk";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concierge_requests_client_id_users_id_fk";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "concierge_requests_client_id_users_id_fk";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      contract_activity: {
        Row: {
          actor_id: string | null;
          actor_role: Database["public"]["Enums"]["actor_role"];
          contract_id: string;
          created_at: string;
          id: string;
          payload: Json;
          type: Database["public"]["Enums"]["activity_type"];
        };
        Insert: {
          actor_id?: string | null;
          actor_role: Database["public"]["Enums"]["actor_role"];
          contract_id: string;
          created_at?: string;
          id?: string;
          payload?: Json;
          type: Database["public"]["Enums"]["activity_type"];
        };
        Update: {
          actor_id?: string | null;
          actor_role?: Database["public"]["Enums"]["actor_role"];
          contract_id?: string;
          created_at?: string;
          id?: string;
          payload?: Json;
          type?: Database["public"]["Enums"]["activity_type"];
        };
        Relationships: [
          {
            foreignKeyName: "contract_activity_actor_id_users_id_fk";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_activity_actor_id_users_id_fk";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "contract_activity_contract_id_contracts_id_fk";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_requests: {
        Row: {
          amount_pesewas: number | null;
          contract_id: string;
          created_at: string;
          dispute_id: string | null;
          id: string;
          milestone_id: string | null;
          note: string | null;
          reason_code: string;
          requested_by: string;
          respond_by: string;
          response: Json | null;
          status: Database["public"]["Enums"]["request_status"];
          type: Database["public"]["Enums"]["request_type"];
        };
        Insert: {
          amount_pesewas?: number | null;
          contract_id: string;
          created_at?: string;
          dispute_id?: string | null;
          id?: string;
          milestone_id?: string | null;
          note?: string | null;
          reason_code: string;
          requested_by: string;
          respond_by: string;
          response?: Json | null;
          status?: Database["public"]["Enums"]["request_status"];
          type: Database["public"]["Enums"]["request_type"];
        };
        Update: {
          amount_pesewas?: number | null;
          contract_id?: string;
          created_at?: string;
          dispute_id?: string | null;
          id?: string;
          milestone_id?: string | null;
          note?: string | null;
          reason_code?: string;
          requested_by?: string;
          respond_by?: string;
          response?: Json | null;
          status?: Database["public"]["Enums"]["request_status"];
          type?: Database["public"]["Enums"]["request_type"];
        };
        Relationships: [
          {
            foreignKeyName: "contract_requests_contract_id_contracts_id_fk";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_requests_dispute_id_disputes_id_fk";
            columns: ["dispute_id"];
            isOneToOne: false;
            referencedRelation: "disputes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_requests_milestone_id_milestones_id_fk";
            columns: ["milestone_id"];
            isOneToOne: false;
            referencedRelation: "milestones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_requests_requested_by_users_id_fk";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_requests_requested_by_users_id_fk";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      contracts: {
        Row: {
          client_entity_type: Database["public"]["Enums"]["entity_type"];
          client_id: string;
          completed_at: string | null;
          config_version: number;
          created_at: string;
          current_milestone_id: string | null;
          description: string | null;
          end_reason: string | null;
          ended_by: string | null;
          freelancer_id: string;
          funded_pesewas: number;
          id: string;
          job_id: string | null;
          monthly: Json | null;
          offer_id: string | null;
          platform_fee_bps: number;
          processing_fee_bps: number;
          refunded_pesewas: number;
          released_pesewas: number;
          requirements: Json;
          review_window_closes_at: string | null;
          revisions_per_delivery: number;
          service_id: string | null;
          source: Database["public"]["Enums"]["contract_source"];
          started_at: string | null;
          state: Database["public"]["Enums"]["contract_state"];
          tier_key: string | null;
          title: string;
          type: Database["public"]["Enums"]["contract_type"];
          updated_at: string;
          value_pesewas: number;
        };
        Insert: {
          client_entity_type: Database["public"]["Enums"]["entity_type"];
          client_id: string;
          completed_at?: string | null;
          config_version: number;
          created_at?: string;
          current_milestone_id?: string | null;
          description?: string | null;
          end_reason?: string | null;
          ended_by?: string | null;
          freelancer_id: string;
          funded_pesewas?: number;
          id?: string;
          job_id?: string | null;
          monthly?: Json | null;
          offer_id?: string | null;
          platform_fee_bps: number;
          processing_fee_bps: number;
          refunded_pesewas?: number;
          released_pesewas?: number;
          requirements?: Json;
          review_window_closes_at?: string | null;
          revisions_per_delivery?: number;
          service_id?: string | null;
          source: Database["public"]["Enums"]["contract_source"];
          started_at?: string | null;
          state?: Database["public"]["Enums"]["contract_state"];
          tier_key?: string | null;
          title: string;
          type: Database["public"]["Enums"]["contract_type"];
          updated_at?: string;
          value_pesewas?: number;
        };
        Update: {
          client_entity_type?: Database["public"]["Enums"]["entity_type"];
          client_id?: string;
          completed_at?: string | null;
          config_version?: number;
          created_at?: string;
          current_milestone_id?: string | null;
          description?: string | null;
          end_reason?: string | null;
          ended_by?: string | null;
          freelancer_id?: string;
          funded_pesewas?: number;
          id?: string;
          job_id?: string | null;
          monthly?: Json | null;
          offer_id?: string | null;
          platform_fee_bps?: number;
          processing_fee_bps?: number;
          refunded_pesewas?: number;
          released_pesewas?: number;
          requirements?: Json;
          review_window_closes_at?: string | null;
          revisions_per_delivery?: number;
          service_id?: string | null;
          source?: Database["public"]["Enums"]["contract_source"];
          started_at?: string | null;
          state?: Database["public"]["Enums"]["contract_state"];
          tier_key?: string | null;
          title?: string;
          type?: Database["public"]["Enums"]["contract_type"];
          updated_at?: string;
          value_pesewas?: number;
        };
        Relationships: [
          {
            foreignKeyName: "contracts_client_id_users_id_fk";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contracts_client_id_users_id_fk";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "contracts_current_milestone_id_milestones_id_fk";
            columns: ["current_milestone_id"];
            isOneToOne: false;
            referencedRelation: "milestones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contracts_freelancer_id_users_id_fk";
            columns: ["freelancer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contracts_freelancer_id_users_id_fk";
            columns: ["freelancer_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "contracts_job_id_jobs_id_fk";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contracts_offer_id_offers_id_fk";
            columns: ["offer_id"];
            isOneToOne: false;
            referencedRelation: "offers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contracts_service_id_services_id_fk";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      conversations: {
        Row: {
          blocked_by: string | null;
          context: Json | null;
          contract_id: string | null;
          created_at: string;
          has_contract: boolean;
          id: string;
          kind: Database["public"]["Enums"]["conversation_kind"];
          last_message: Json | null;
          unread: Json;
          updated_at: string;
          user_a: string;
          user_b: string;
        };
        Insert: {
          blocked_by?: string | null;
          context?: Json | null;
          contract_id?: string | null;
          created_at?: string;
          has_contract?: boolean;
          id?: string;
          kind: Database["public"]["Enums"]["conversation_kind"];
          last_message?: Json | null;
          unread?: Json;
          updated_at?: string;
          user_a: string;
          user_b: string;
        };
        Update: {
          blocked_by?: string | null;
          context?: Json | null;
          contract_id?: string | null;
          created_at?: string;
          has_contract?: boolean;
          id?: string;
          kind?: Database["public"]["Enums"]["conversation_kind"];
          last_message?: Json | null;
          unread?: Json;
          updated_at?: string;
          user_a?: string;
          user_b?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversations_blocked_by_users_id_fk";
            columns: ["blocked_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversations_blocked_by_users_id_fk";
            columns: ["blocked_by"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "conversations_contract_id_contracts_id_fk";
            columns: ["contract_id"];
            isOneToOne: true;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversations_user_a_users_id_fk";
            columns: ["user_a"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversations_user_a_users_id_fk";
            columns: ["user_a"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "conversations_user_b_users_id_fk";
            columns: ["user_b"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversations_user_b_users_id_fk";
            columns: ["user_b"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      credentials: {
        Row: {
          body: Database["public"]["Enums"]["credential_body"];
          claims_practising_licence: boolean;
          created_at: string;
          evidence_path: string | null;
          expires_at: string | null;
          id: string;
          member_number: string;
          note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: Database["public"]["Enums"]["credential_status"];
          user_id: string;
        };
        Insert: {
          body: Database["public"]["Enums"]["credential_body"];
          claims_practising_licence?: boolean;
          created_at?: string;
          evidence_path?: string | null;
          expires_at?: string | null;
          id?: string;
          member_number: string;
          note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: Database["public"]["Enums"]["credential_status"];
          user_id: string;
        };
        Update: {
          body?: Database["public"]["Enums"]["credential_body"];
          claims_practising_licence?: boolean;
          created_at?: string;
          evidence_path?: string | null;
          expires_at?: string | null;
          id?: string;
          member_number?: string;
          note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: Database["public"]["Enums"]["credential_status"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "credentials_reviewed_by_users_id_fk";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "credentials_reviewed_by_users_id_fk";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "credentials_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "credentials_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      data_rights_requests: {
        Row: {
          completed_at: string | null;
          consumed_at: string | null;
          created_at: string;
          expires_at: string | null;
          id: string;
          kind: string;
          status: string;
          storage_path: string | null;
          token_hash: string | null;
          user_id: string;
        };
        Insert: {
          completed_at?: string | null;
          consumed_at?: string | null;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          kind: string;
          status?: string;
          storage_path?: string | null;
          token_hash?: string | null;
          user_id: string;
        };
        Update: {
          completed_at?: string | null;
          consumed_at?: string | null;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          kind?: string;
          status?: string;
          storage_path?: string | null;
          token_hash?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "data_rights_requests_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "data_rights_requests_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      deliveries: {
        Row: {
          client_feedback: string | null;
          contract_id: string;
          created_at: string;
          files: Json;
          id: string;
          links: string[] | null;
          message: string;
          milestone_id: string;
          responded_at: string | null;
          status: Database["public"]["Enums"]["delivery_status"];
        };
        Insert: {
          client_feedback?: string | null;
          contract_id: string;
          created_at?: string;
          files?: Json;
          id?: string;
          links?: string[] | null;
          message: string;
          milestone_id: string;
          responded_at?: string | null;
          status?: Database["public"]["Enums"]["delivery_status"];
        };
        Update: {
          client_feedback?: string | null;
          contract_id?: string;
          created_at?: string;
          files?: Json;
          id?: string;
          links?: string[] | null;
          message?: string;
          milestone_id?: string;
          responded_at?: string | null;
          status?: Database["public"]["Enums"]["delivery_status"];
        };
        Relationships: [
          {
            foreignKeyName: "deliveries_contract_id_contracts_id_fk";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deliveries_milestone_id_milestones_id_fk";
            columns: ["milestone_id"];
            isOneToOne: false;
            referencedRelation: "milestones";
            referencedColumns: ["id"];
          },
        ];
      };
      disputes: {
        Row: {
          against_id: string;
          amount_pesewas: number;
          assigned_to: string | null;
          contract_id: string;
          created_at: string;
          decision: Json | null;
          evidence: Json;
          id: string;
          milestone_id: string;
          opened_by: string;
          reason_code: string;
          request_id: string | null;
          response: Json | null;
          state: Database["public"]["Enums"]["dispute_state"];
          statement: string;
          target_decision_at: string;
          updated_at: string;
        };
        Insert: {
          against_id: string;
          amount_pesewas: number;
          assigned_to?: string | null;
          contract_id: string;
          created_at?: string;
          decision?: Json | null;
          evidence?: Json;
          id?: string;
          milestone_id: string;
          opened_by: string;
          reason_code: string;
          request_id?: string | null;
          response?: Json | null;
          state?: Database["public"]["Enums"]["dispute_state"];
          statement: string;
          target_decision_at: string;
          updated_at?: string;
        };
        Update: {
          against_id?: string;
          amount_pesewas?: number;
          assigned_to?: string | null;
          contract_id?: string;
          created_at?: string;
          decision?: Json | null;
          evidence?: Json;
          id?: string;
          milestone_id?: string;
          opened_by?: string;
          reason_code?: string;
          request_id?: string | null;
          response?: Json | null;
          state?: Database["public"]["Enums"]["dispute_state"];
          statement?: string;
          target_decision_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "disputes_against_id_users_id_fk";
            columns: ["against_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "disputes_against_id_users_id_fk";
            columns: ["against_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "disputes_assigned_to_users_id_fk";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "disputes_assigned_to_users_id_fk";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "disputes_contract_id_contracts_id_fk";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "disputes_milestone_id_milestones_id_fk";
            columns: ["milestone_id"];
            isOneToOne: false;
            referencedRelation: "milestones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "disputes_opened_by_users_id_fk";
            columns: ["opened_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "disputes_opened_by_users_id_fk";
            columns: ["opened_by"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "disputes_request_id_contract_requests_id_fk";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "contract_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      freelancer_profiles: {
        Row: {
          application: Json | null;
          application_status: Database["public"]["Enums"]["application_status"];
          availability: Json;
          badges: Json;
          bio: string | null;
          category_ids: string[];
          certifications: Json | null;
          city: string | null;
          created_at: string;
          education: Json | null;
          experience: Json | null;
          handle: string;
          headline: string | null;
          hourly_guide_pesewas: number | null;
          kyc_status: Database["public"]["Enums"]["kyc_status"];
          kyc_verified_at: string | null;
          languages: Json;
          monthly_from_pesewas: number | null;
          project_from_pesewas: number | null;
          published: boolean;
          ranking_score: number;
          region: Database["public"]["Enums"]["ghana_region"] | null;
          search: unknown;
          skills: string[] | null;
          stats: Json;
          subcategory_ids: string[] | null;
          tools: string[] | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          application?: Json | null;
          application_status?: Database["public"]["Enums"]["application_status"];
          availability?: Json;
          badges?: Json;
          bio?: string | null;
          category_ids?: string[];
          certifications?: Json | null;
          city?: string | null;
          created_at?: string;
          education?: Json | null;
          experience?: Json | null;
          handle: string;
          headline?: string | null;
          hourly_guide_pesewas?: number | null;
          kyc_status?: Database["public"]["Enums"]["kyc_status"];
          kyc_verified_at?: string | null;
          languages?: Json;
          monthly_from_pesewas?: number | null;
          project_from_pesewas?: number | null;
          published?: boolean;
          ranking_score?: number;
          region?: Database["public"]["Enums"]["ghana_region"] | null;
          search?: unknown;
          skills?: string[] | null;
          stats?: Json;
          subcategory_ids?: string[] | null;
          tools?: string[] | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          application?: Json | null;
          application_status?: Database["public"]["Enums"]["application_status"];
          availability?: Json;
          badges?: Json;
          bio?: string | null;
          category_ids?: string[];
          certifications?: Json | null;
          city?: string | null;
          created_at?: string;
          education?: Json | null;
          experience?: Json | null;
          handle?: string;
          headline?: string | null;
          hourly_guide_pesewas?: number | null;
          kyc_status?: Database["public"]["Enums"]["kyc_status"];
          kyc_verified_at?: string | null;
          languages?: Json;
          monthly_from_pesewas?: number | null;
          project_from_pesewas?: number | null;
          published?: boolean;
          ranking_score?: number;
          region?: Database["public"]["Enums"]["ghana_region"] | null;
          search?: unknown;
          skills?: string[] | null;
          stats?: Json;
          subcategory_ids?: string[] | null;
          tools?: string[] | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "freelancer_profiles_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "freelancer_profiles_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      job_invites: {
        Row: {
          created_at: string;
          freelancer_id: string;
          invited_by: string;
          job_id: string;
          source: string;
        };
        Insert: {
          created_at?: string;
          freelancer_id: string;
          invited_by: string;
          job_id: string;
          source: string;
        };
        Update: {
          created_at?: string;
          freelancer_id?: string;
          invited_by?: string;
          job_id?: string;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "job_invites_freelancer_id_users_id_fk";
            columns: ["freelancer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_invites_freelancer_id_users_id_fk";
            columns: ["freelancer_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "job_invites_invited_by_users_id_fk";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_invites_invited_by_users_id_fk";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "job_invites_job_id_jobs_id_fk";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
        ];
      };
      jobs: {
        Row: {
          attachments: Json;
          budget_kind: Database["public"]["Enums"]["budget_kind"];
          budget_max_pesewas: number | null;
          budget_min_pesewas: number | null;
          category_id: string;
          client_id: string;
          client_snapshot: Json | null;
          closed_at: string | null;
          contract_type: Database["public"]["Enums"]["contract_type"];
          created_at: string;
          description: string | null;
          duration_days: number | null;
          experience_level:
            Database["public"]["Enums"]["experience_level"] | null;
          id: string;
          language_prefs: string[] | null;
          last_client_activity_at: string | null;
          location_mode: Database["public"]["Enums"]["location_mode"];
          location_region: Database["public"]["Enums"]["ghana_region"] | null;
          moderation: Json | null;
          proposal_cap: number;
          proposal_count: number;
          published_at: string | null;
          search: unknown;
          skills: string[] | null;
          start_by: string | null;
          status: Database["public"]["Enums"]["job_status"];
          subcategory_id: string;
          template_id: string | null;
          title: string;
          updated_at: string;
          visibility: Database["public"]["Enums"]["job_visibility"];
        };
        Insert: {
          attachments?: Json;
          budget_kind?: Database["public"]["Enums"]["budget_kind"];
          budget_max_pesewas?: number | null;
          budget_min_pesewas?: number | null;
          category_id: string;
          client_id: string;
          client_snapshot?: Json | null;
          closed_at?: string | null;
          contract_type?: Database["public"]["Enums"]["contract_type"];
          created_at?: string;
          description?: string | null;
          duration_days?: number | null;
          experience_level?:
            Database["public"]["Enums"]["experience_level"] | null;
          id?: string;
          language_prefs?: string[] | null;
          last_client_activity_at?: string | null;
          location_mode?: Database["public"]["Enums"]["location_mode"];
          location_region?: Database["public"]["Enums"]["ghana_region"] | null;
          moderation?: Json | null;
          proposal_cap?: number;
          proposal_count?: number;
          published_at?: string | null;
          search?: unknown;
          skills?: string[] | null;
          start_by?: string | null;
          status?: Database["public"]["Enums"]["job_status"];
          subcategory_id: string;
          template_id?: string | null;
          title: string;
          updated_at?: string;
          visibility?: Database["public"]["Enums"]["job_visibility"];
        };
        Update: {
          attachments?: Json;
          budget_kind?: Database["public"]["Enums"]["budget_kind"];
          budget_max_pesewas?: number | null;
          budget_min_pesewas?: number | null;
          category_id?: string;
          client_id?: string;
          client_snapshot?: Json | null;
          closed_at?: string | null;
          contract_type?: Database["public"]["Enums"]["contract_type"];
          created_at?: string;
          description?: string | null;
          duration_days?: number | null;
          experience_level?:
            Database["public"]["Enums"]["experience_level"] | null;
          id?: string;
          language_prefs?: string[] | null;
          last_client_activity_at?: string | null;
          location_mode?: Database["public"]["Enums"]["location_mode"];
          location_region?: Database["public"]["Enums"]["ghana_region"] | null;
          moderation?: Json | null;
          proposal_cap?: number;
          proposal_count?: number;
          published_at?: string | null;
          search?: unknown;
          skills?: string[] | null;
          start_by?: string | null;
          status?: Database["public"]["Enums"]["job_status"];
          subcategory_id?: string;
          template_id?: string | null;
          title?: string;
          updated_at?: string;
          visibility?: Database["public"]["Enums"]["job_visibility"];
        };
        Relationships: [
          {
            foreignKeyName: "jobs_category_id_categories_id_fk";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_client_id_users_id_fk";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_client_id_users_id_fk";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "jobs_subcategory_id_subcategories_id_fk";
            columns: ["subcategory_id"];
            isOneToOne: false;
            referencedRelation: "subcategories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_template_id_templates_id_fk";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "templates";
            referencedColumns: ["id"];
          },
        ];
      };
      kyc_verifications: {
        Row: {
          attempt: number;
          checks: Json | null;
          completed_at: string | null;
          consent_at: string;
          created_at: string;
          id: string;
          id_number_hash: string | null;
          masked_id_number: string | null;
          provider: Database["public"]["Enums"]["kyc_provider"];
          provider_job_id: string | null;
          result_code: string | null;
          status: Database["public"]["Enums"]["kyc_status"];
          user_id: string;
          verified_name: string | null;
        };
        Insert: {
          attempt: number;
          checks?: Json | null;
          completed_at?: string | null;
          consent_at: string;
          created_at?: string;
          id?: string;
          id_number_hash?: string | null;
          masked_id_number?: string | null;
          provider: Database["public"]["Enums"]["kyc_provider"];
          provider_job_id?: string | null;
          result_code?: string | null;
          status?: Database["public"]["Enums"]["kyc_status"];
          user_id: string;
          verified_name?: string | null;
        };
        Update: {
          attempt?: number;
          checks?: Json | null;
          completed_at?: string | null;
          consent_at?: string;
          created_at?: string;
          id?: string;
          id_number_hash?: string | null;
          masked_id_number?: string | null;
          provider?: Database["public"]["Enums"]["kyc_provider"];
          provider_job_id?: string | null;
          result_code?: string | null;
          status?: Database["public"]["Enums"]["kyc_status"];
          user_id?: string;
          verified_name?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "kyc_verifications_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "kyc_verifications_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      ledger_accounts: {
        Row: {
          balance_pesewas: number;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["account_kind"];
          updated_at: string;
        };
        Insert: {
          balance_pesewas?: number;
          created_at?: string;
          id: string;
          kind: Database["public"]["Enums"]["account_kind"];
          updated_at?: string;
        };
        Update: {
          balance_pesewas?: number;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["account_kind"];
          updated_at?: string;
        };
        Relationships: [];
      };
      ledger_postings: {
        Row: {
          account_id: string;
          created_at: string;
          credit_pesewas: number;
          debit_pesewas: number;
          id: string;
          transaction_id: string;
        };
        Insert: {
          account_id: string;
          created_at?: string;
          credit_pesewas?: number;
          debit_pesewas?: number;
          id?: string;
          transaction_id: string;
        };
        Update: {
          account_id?: string;
          created_at?: string;
          credit_pesewas?: number;
          debit_pesewas?: number;
          id?: string;
          transaction_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ledger_postings_account_id_ledger_accounts_id_fk";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "ledger_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledger_postings_transaction_id_ledger_transactions_id_fk";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "ledger_transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      ledger_transactions: {
        Row: {
          created_at: string;
          id: string;
          idempotency_key: string;
          refs: Json;
          type: Database["public"]["Enums"]["ledger_tx_type"];
        };
        Insert: {
          created_at?: string;
          id?: string;
          idempotency_key: string;
          refs?: Json;
          type: Database["public"]["Enums"]["ledger_tx_type"];
        };
        Update: {
          created_at?: string;
          id?: string;
          idempotency_key?: string;
          refs?: Json;
          type?: Database["public"]["Enums"]["ledger_tx_type"];
        };
        Relationships: [];
      };
      message_reads: {
        Row: {
          conversation_id: string;
          created_at: string;
          last_read_at: string;
          user_id: string;
        };
        Insert: {
          conversation_id: string;
          created_at?: string;
          last_read_at?: string;
          user_id: string;
        };
        Update: {
          conversation_id?: string;
          created_at?: string;
          last_read_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_reads_conversation_id_conversations_id_fk";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_reads_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_reads_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      messages: {
        Row: {
          attachments: Json;
          body: string | null;
          conversation_id: string;
          created_at: string;
          id: string;
          masked: boolean;
          sender_id: string | null;
          system: Json | null;
        };
        Insert: {
          attachments?: Json;
          body?: string | null;
          conversation_id: string;
          created_at?: string;
          id?: string;
          masked?: boolean;
          sender_id?: string | null;
          system?: Json | null;
        };
        Update: {
          attachments?: Json;
          body?: string | null;
          conversation_id?: string;
          created_at?: string;
          id?: string;
          masked?: boolean;
          sender_id?: string | null;
          system?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_conversations_id_fk";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_sender_id_users_id_fk";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_sender_id_users_id_fk";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      milestones: {
        Row: {
          amount_pesewas: number;
          approved_at: string | null;
          approved_by: Database["public"]["Enums"]["approval_actor"] | null;
          auto_approve_at: string | null;
          checklist: Json | null;
          contract_id: string;
          created_at: string;
          cycle_end: string | null;
          cycle_start: string | null;
          description: string | null;
          due_date: string | null;
          funded_at: string | null;
          id: string;
          kind: Database["public"]["Enums"]["milestone_kind"];
          payment_id: string | null;
          platform_fee_pesewas: number | null;
          refunded_pesewas: number;
          released_at: string | null;
          released_to_freelancer_pesewas: number | null;
          revisions_used: number;
          seq: number;
          state: Database["public"]["Enums"]["milestone_state"];
          submitted_at: string | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          amount_pesewas: number;
          approved_at?: string | null;
          approved_by?: Database["public"]["Enums"]["approval_actor"] | null;
          auto_approve_at?: string | null;
          checklist?: Json | null;
          contract_id: string;
          created_at?: string;
          cycle_end?: string | null;
          cycle_start?: string | null;
          description?: string | null;
          due_date?: string | null;
          funded_at?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["milestone_kind"];
          payment_id?: string | null;
          platform_fee_pesewas?: number | null;
          refunded_pesewas?: number;
          released_at?: string | null;
          released_to_freelancer_pesewas?: number | null;
          revisions_used?: number;
          seq: number;
          state?: Database["public"]["Enums"]["milestone_state"];
          submitted_at?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          amount_pesewas?: number;
          approved_at?: string | null;
          approved_by?: Database["public"]["Enums"]["approval_actor"] | null;
          auto_approve_at?: string | null;
          checklist?: Json | null;
          contract_id?: string;
          created_at?: string;
          cycle_end?: string | null;
          cycle_start?: string | null;
          description?: string | null;
          due_date?: string | null;
          funded_at?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["milestone_kind"];
          payment_id?: string | null;
          platform_fee_pesewas?: number | null;
          refunded_pesewas?: number;
          released_at?: string | null;
          released_to_freelancer_pesewas?: number | null;
          revisions_used?: number;
          seq?: number;
          state?: Database["public"]["Enums"]["milestone_state"];
          submitted_at?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "milestones_contract_id_contracts_id_fk";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "milestones_payment_id_payments_id_fk";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_outbox: {
        Row: {
          attempts: number;
          channel: Database["public"]["Enums"]["outbox_channel"];
          created_at: string;
          id: string;
          last_error: string | null;
          locked_at: string | null;
          params: Json;
          send_after: string;
          sent_at: string | null;
          status: Database["public"]["Enums"]["outbox_status"];
          template: string;
          user_id: string;
        };
        Insert: {
          attempts?: number;
          channel: Database["public"]["Enums"]["outbox_channel"];
          created_at?: string;
          id?: string;
          last_error?: string | null;
          locked_at?: string | null;
          params?: Json;
          send_after?: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["outbox_status"];
          template: string;
          user_id: string;
        };
        Update: {
          attempts?: number;
          channel?: Database["public"]["Enums"]["outbox_channel"];
          created_at?: string;
          id?: string;
          last_error?: string | null;
          locked_at?: string | null;
          params?: Json;
          send_after?: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["outbox_status"];
          template?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_outbox_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_outbox_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      notifications: {
        Row: {
          body_key: string;
          created_at: string;
          href: string | null;
          id: string;
          params: Json;
          read_at: string | null;
          title_key: string;
          type: Database["public"]["Enums"]["notif_type"];
          user_id: string;
        };
        Insert: {
          body_key: string;
          created_at?: string;
          href?: string | null;
          id?: string;
          params?: Json;
          read_at?: string | null;
          title_key: string;
          type: Database["public"]["Enums"]["notif_type"];
          user_id: string;
        };
        Update: {
          body_key?: string;
          created_at?: string;
          href?: string | null;
          id?: string;
          params?: Json;
          read_at?: string | null;
          title_key?: string;
          type?: Database["public"]["Enums"]["notif_type"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      offers: {
        Row: {
          client_id: string;
          concierge_request_id: string | null;
          contract_id: string | null;
          created_at: string;
          created_by: Database["public"]["Enums"]["party_role"];
          expires_at: string;
          freelancer_id: string;
          id: string;
          job_id: string | null;
          proposal_id: string | null;
          responded_at: string | null;
          service_id: string | null;
          source: Database["public"]["Enums"]["contract_source"];
          status: Database["public"]["Enums"]["offer_status"];
          terms: Json;
        };
        Insert: {
          client_id: string;
          concierge_request_id?: string | null;
          contract_id?: string | null;
          created_at?: string;
          created_by: Database["public"]["Enums"]["party_role"];
          expires_at: string;
          freelancer_id: string;
          id?: string;
          job_id?: string | null;
          proposal_id?: string | null;
          responded_at?: string | null;
          service_id?: string | null;
          source: Database["public"]["Enums"]["contract_source"];
          status?: Database["public"]["Enums"]["offer_status"];
          terms: Json;
        };
        Update: {
          client_id?: string;
          concierge_request_id?: string | null;
          contract_id?: string | null;
          created_at?: string;
          created_by?: Database["public"]["Enums"]["party_role"];
          expires_at?: string;
          freelancer_id?: string;
          id?: string;
          job_id?: string | null;
          proposal_id?: string | null;
          responded_at?: string | null;
          service_id?: string | null;
          source?: Database["public"]["Enums"]["contract_source"];
          status?: Database["public"]["Enums"]["offer_status"];
          terms?: Json;
        };
        Relationships: [
          {
            foreignKeyName: "offers_client_id_users_id_fk";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "offers_client_id_users_id_fk";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "offers_concierge_request_id_concierge_requests_id_fk";
            columns: ["concierge_request_id"];
            isOneToOne: false;
            referencedRelation: "concierge_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "offers_contract_id_contracts_id_fk";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "offers_freelancer_id_users_id_fk";
            columns: ["freelancer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "offers_freelancer_id_users_id_fk";
            columns: ["freelancer_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "offers_job_id_jobs_id_fk";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "offers_proposal_id_proposals_id_fk";
            columns: ["proposal_id"];
            isOneToOne: false;
            referencedRelation: "proposals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "offers_service_id_services_id_fk";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amount_pesewas: number;
          attempt: number;
          channel: string | null;
          client_id: string;
          contract_id: string;
          created_at: string;
          freelancer_id: string;
          gateway_response: string | null;
          id: string;
          kind: Database["public"]["Enums"]["payment_kind"];
          milestone_id: string;
          paid_at: string | null;
          paystack_fees_pesewas: number | null;
          paystack_transaction_id: string | null;
          processing_fee_pesewas: number;
          reference: string;
          status: Database["public"]["Enums"]["payment_status"];
          total_pesewas: number;
          updated_at: string;
        };
        Insert: {
          amount_pesewas: number;
          attempt: number;
          channel?: string | null;
          client_id: string;
          contract_id: string;
          created_at?: string;
          freelancer_id: string;
          gateway_response?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["payment_kind"];
          milestone_id: string;
          paid_at?: string | null;
          paystack_fees_pesewas?: number | null;
          paystack_transaction_id?: string | null;
          processing_fee_pesewas: number;
          reference: string;
          status?: Database["public"]["Enums"]["payment_status"];
          total_pesewas: number;
          updated_at?: string;
        };
        Update: {
          amount_pesewas?: number;
          attempt?: number;
          channel?: string | null;
          client_id?: string;
          contract_id?: string;
          created_at?: string;
          freelancer_id?: string;
          gateway_response?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["payment_kind"];
          milestone_id?: string;
          paid_at?: string | null;
          paystack_fees_pesewas?: number | null;
          paystack_transaction_id?: string | null;
          processing_fee_pesewas?: number;
          reference?: string;
          status?: Database["public"]["Enums"]["payment_status"];
          total_pesewas?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payments_client_id_users_id_fk";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_client_id_users_id_fk";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "payments_contract_id_contracts_id_fk";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_freelancer_id_users_id_fk";
            columns: ["freelancer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_freelancer_id_users_id_fk";
            columns: ["freelancer_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "payments_milestone_id_milestones_id_fk";
            columns: ["milestone_id"];
            isOneToOne: false;
            referencedRelation: "milestones";
            referencedColumns: ["id"];
          },
        ];
      };
      payout_methods: {
        Row: {
          account_name: string;
          account_number_hash: string;
          account_number_masked: string;
          bank_code: string;
          created_at: string;
          deleted_at: string | null;
          held_for_review: boolean;
          id: string;
          is_default: boolean;
          recipient_code: string;
          type: Database["public"]["Enums"]["payout_method_type"];
          user_id: string;
          verified_at: string | null;
        };
        Insert: {
          account_name: string;
          account_number_hash: string;
          account_number_masked: string;
          bank_code: string;
          created_at?: string;
          deleted_at?: string | null;
          held_for_review?: boolean;
          id?: string;
          is_default?: boolean;
          recipient_code: string;
          type: Database["public"]["Enums"]["payout_method_type"];
          user_id: string;
          verified_at?: string | null;
        };
        Update: {
          account_name?: string;
          account_number_hash?: string;
          account_number_masked?: string;
          bank_code?: string;
          created_at?: string;
          deleted_at?: string | null;
          held_for_review?: boolean;
          id?: string;
          is_default?: boolean;
          recipient_code?: string;
          type?: Database["public"]["Enums"]["payout_method_type"];
          user_id?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payout_methods_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payout_methods_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      payouts: {
        Row: {
          amount_pesewas: number;
          attempt: number;
          completed_at: string | null;
          created_at: string;
          failure_reason: string | null;
          hold_reason: string | null;
          id: string;
          payout_method_id: string;
          paystack_transfer_code: string | null;
          recipient_code: string;
          reference: string;
          status: Database["public"]["Enums"]["payout_status"];
          transfer_fee_pesewas: number;
          trigger: Database["public"]["Enums"]["payout_trigger"];
          updated_at: string;
          user_id: string;
        };
        Insert: {
          amount_pesewas: number;
          attempt?: number;
          completed_at?: string | null;
          created_at?: string;
          failure_reason?: string | null;
          hold_reason?: string | null;
          id?: string;
          payout_method_id: string;
          paystack_transfer_code?: string | null;
          recipient_code: string;
          reference: string;
          status?: Database["public"]["Enums"]["payout_status"];
          transfer_fee_pesewas?: number;
          trigger: Database["public"]["Enums"]["payout_trigger"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          amount_pesewas?: number;
          attempt?: number;
          completed_at?: string | null;
          created_at?: string;
          failure_reason?: string | null;
          hold_reason?: string | null;
          id?: string;
          payout_method_id?: string;
          paystack_transfer_code?: string | null;
          recipient_code?: string;
          reference?: string;
          status?: Database["public"]["Enums"]["payout_status"];
          transfer_fee_pesewas?: number;
          trigger?: Database["public"]["Enums"]["payout_trigger"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payouts_payout_method_id_payout_methods_id_fk";
            columns: ["payout_method_id"];
            isOneToOne: false;
            referencedRelation: "payout_methods";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payouts_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payouts_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      platform_config: {
        Row: {
          created_at: string;
          flags: Json;
          id: number;
          limits: Json;
          platform_fee_bps: number;
          processing_fee_bps: number;
          timers: Json;
          updated_at: string;
          updated_by: string | null;
          version: number;
        };
        Insert: {
          created_at?: string;
          flags?: Json;
          id?: number;
          limits?: Json;
          platform_fee_bps?: number;
          processing_fee_bps?: number;
          timers?: Json;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
        };
        Update: {
          created_at?: string;
          flags?: Json;
          id?: number;
          limits?: Json;
          platform_fee_bps?: number;
          processing_fee_bps?: number;
          timers?: Json;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "platform_config_updated_by_users_id_fk";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "platform_config_updated_by_users_id_fk";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      platform_config_history: {
        Row: {
          created_at: string;
          id: string;
          snapshot: Json;
          updated_by: string | null;
          version: number;
        };
        Insert: {
          created_at?: string;
          id?: string;
          snapshot: Json;
          updated_by?: string | null;
          version: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          snapshot?: Json;
          updated_by?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "platform_config_history_updated_by_users_id_fk";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "platform_config_history_updated_by_users_id_fk";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      portfolio_items: {
        Row: {
          category_id: string | null;
          created_at: string;
          description: string | null;
          id: string;
          link: string | null;
          media: Json;
          sort_order: number;
          title: string;
          user_id: string;
        };
        Insert: {
          category_id?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          link?: string | null;
          media?: Json;
          sort_order?: number;
          title: string;
          user_id: string;
        };
        Update: {
          category_id?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          link?: string | null;
          media?: Json;
          sort_order?: number;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "portfolio_items_category_id_categories_id_fk";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "portfolio_items_user_id_freelancer_profiles_user_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "freelancer_profiles";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "portfolio_items_user_id_freelancer_profiles_user_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "public_freelancer_profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      proposal_allowances: {
        Row: {
          created_at: string;
          limit: number;
          period: string;
          used: number;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          limit: number;
          period: string;
          used?: number;
          user_id: string;
        };
        Update: {
          created_at?: string;
          limit?: number;
          period?: string;
          used?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "proposal_allowances_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proposal_allowances_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      proposals: {
        Row: {
          attachments: Json;
          client_id: string;
          cover_letter: string;
          created_at: string;
          decline_reason: Database["public"]["Enums"]["decline_reason"] | null;
          fee_preview: Json;
          freelancer_id: string;
          freelancer_snapshot: Json | null;
          id: string;
          job_id: string;
          pricing: Json;
          status: Database["public"]["Enums"]["proposal_status"];
          timeline_days: number | null;
          updated_at: string;
        };
        Insert: {
          attachments?: Json;
          client_id: string;
          cover_letter: string;
          created_at?: string;
          decline_reason?: Database["public"]["Enums"]["decline_reason"] | null;
          fee_preview: Json;
          freelancer_id: string;
          freelancer_snapshot?: Json | null;
          id?: string;
          job_id: string;
          pricing: Json;
          status?: Database["public"]["Enums"]["proposal_status"];
          timeline_days?: number | null;
          updated_at?: string;
        };
        Update: {
          attachments?: Json;
          client_id?: string;
          cover_letter?: string;
          created_at?: string;
          decline_reason?: Database["public"]["Enums"]["decline_reason"] | null;
          fee_preview?: Json;
          freelancer_id?: string;
          freelancer_snapshot?: Json | null;
          id?: string;
          job_id?: string;
          pricing?: Json;
          status?: Database["public"]["Enums"]["proposal_status"];
          timeline_days?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "proposals_client_id_users_id_fk";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proposals_client_id_users_id_fk";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "proposals_freelancer_id_users_id_fk";
            columns: ["freelancer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "proposals_freelancer_id_users_id_fk";
            columns: ["freelancer_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "proposals_job_id_jobs_id_fk";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
        ];
      };
      rate_limits: {
        Row: {
          created_at: string;
          key: string;
          refilled_at: string;
          tokens: number;
        };
        Insert: {
          created_at?: string;
          key: string;
          refilled_at?: string;
          tokens: number;
        };
        Update: {
          created_at?: string;
          key?: string;
          refilled_at?: string;
          tokens?: number;
        };
        Relationships: [];
      };
      receipts: {
        Row: {
          client_entity_type: Database["public"]["Enums"]["entity_type"] | null;
          contract_id: string | null;
          counterparty_name: string;
          created_at: string;
          id: string;
          issued_at: string;
          kind: Database["public"]["Enums"]["receipt_kind"];
          lines: Json;
          number: string;
          payment_id: string | null;
          payout_id: string | null;
          refund_id: string | null;
          total_pesewas: number;
          user_id: string;
        };
        Insert: {
          client_entity_type?:
            Database["public"]["Enums"]["entity_type"] | null;
          contract_id?: string | null;
          counterparty_name: string;
          created_at?: string;
          id?: string;
          issued_at?: string;
          kind: Database["public"]["Enums"]["receipt_kind"];
          lines: Json;
          number: string;
          payment_id?: string | null;
          payout_id?: string | null;
          refund_id?: string | null;
          total_pesewas: number;
          user_id: string;
        };
        Update: {
          client_entity_type?:
            Database["public"]["Enums"]["entity_type"] | null;
          contract_id?: string | null;
          counterparty_name?: string;
          created_at?: string;
          id?: string;
          issued_at?: string;
          kind?: Database["public"]["Enums"]["receipt_kind"];
          lines?: Json;
          number?: string;
          payment_id?: string | null;
          payout_id?: string | null;
          refund_id?: string | null;
          total_pesewas?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "receipts_contract_id_contracts_id_fk";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipts_payment_id_payments_id_fk";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipts_payout_id_payouts_id_fk";
            columns: ["payout_id"];
            isOneToOne: false;
            referencedRelation: "payouts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipts_refund_id_refunds_id_fk";
            columns: ["refund_id"];
            isOneToOne: false;
            referencedRelation: "refunds";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipts_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipts_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      refunds: {
        Row: {
          amount_pesewas: number;
          created_at: string;
          id: string;
          milestone_id: string;
          payment_id: string;
          paystack_refund_id: string | null;
          reason: string;
          requested_by: string | null;
          status: Database["public"]["Enums"]["refund_status"];
          updated_at: string;
        };
        Insert: {
          amount_pesewas: number;
          created_at?: string;
          id?: string;
          milestone_id: string;
          payment_id: string;
          paystack_refund_id?: string | null;
          reason: string;
          requested_by?: string | null;
          status?: Database["public"]["Enums"]["refund_status"];
          updated_at?: string;
        };
        Update: {
          amount_pesewas?: number;
          created_at?: string;
          id?: string;
          milestone_id?: string;
          payment_id?: string;
          paystack_refund_id?: string | null;
          reason?: string;
          requested_by?: string | null;
          status?: Database["public"]["Enums"]["refund_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "refunds_milestone_id_milestones_id_fk";
            columns: ["milestone_id"];
            isOneToOne: false;
            referencedRelation: "milestones";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "refunds_payment_id_payments_id_fk";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "refunds_requested_by_users_id_fk";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "refunds_requested_by_users_id_fk";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      reports: {
        Row: {
          action: string | null;
          created_at: string;
          details: string | null;
          handled_at: string | null;
          handled_by: string | null;
          id: string;
          reason_code: string;
          reporter_id: string;
          status: Database["public"]["Enums"]["report_status"];
          target_id: string;
          target_type: Database["public"]["Enums"]["report_target"];
        };
        Insert: {
          action?: string | null;
          created_at?: string;
          details?: string | null;
          handled_at?: string | null;
          handled_by?: string | null;
          id?: string;
          reason_code: string;
          reporter_id: string;
          status?: Database["public"]["Enums"]["report_status"];
          target_id: string;
          target_type: Database["public"]["Enums"]["report_target"];
        };
        Update: {
          action?: string | null;
          created_at?: string;
          details?: string | null;
          handled_at?: string | null;
          handled_by?: string | null;
          id?: string;
          reason_code?: string;
          reporter_id?: string;
          status?: Database["public"]["Enums"]["report_status"];
          target_id?: string;
          target_type?: Database["public"]["Enums"]["report_target"];
        };
        Relationships: [
          {
            foreignKeyName: "reports_handled_by_users_id_fk";
            columns: ["handled_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_handled_by_users_id_fk";
            columns: ["handled_by"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "reports_reporter_id_users_id_fk";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_reporter_id_users_id_fk";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      reviews: {
        Row: {
          contract_id: string;
          created_at: string;
          direction: Database["public"]["Enums"]["review_direction"];
          hidden_reason: string | null;
          id: string;
          overall: number;
          published_at: string | null;
          ratings: Json;
          reply: Json | null;
          reviewee_id: string;
          reviewer_id: string;
          status: Database["public"]["Enums"]["review_status"];
          submitted_at: string;
          text: string;
        };
        Insert: {
          contract_id: string;
          created_at?: string;
          direction: Database["public"]["Enums"]["review_direction"];
          hidden_reason?: string | null;
          id?: string;
          overall: number;
          published_at?: string | null;
          ratings: Json;
          reply?: Json | null;
          reviewee_id: string;
          reviewer_id: string;
          status?: Database["public"]["Enums"]["review_status"];
          submitted_at?: string;
          text: string;
        };
        Update: {
          contract_id?: string;
          created_at?: string;
          direction?: Database["public"]["Enums"]["review_direction"];
          hidden_reason?: string | null;
          id?: string;
          overall?: number;
          published_at?: string | null;
          ratings?: Json;
          reply?: Json | null;
          reviewee_id?: string;
          reviewer_id?: string;
          status?: Database["public"]["Enums"]["review_status"];
          submitted_at?: string;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reviews_contract_id_contracts_id_fk";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_reviewee_id_users_id_fk";
            columns: ["reviewee_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_reviewee_id_users_id_fk";
            columns: ["reviewee_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "reviews_reviewer_id_users_id_fk";
            columns: ["reviewer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_reviewer_id_users_id_fk";
            columns: ["reviewer_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      safety_events: {
        Row: {
          created_at: string;
          detail: Json | null;
          id: string;
          refs: Json | null;
          type: Database["public"]["Enums"]["safety_event_type"];
          user_id: string | null;
        };
        Insert: {
          created_at?: string;
          detail?: Json | null;
          id?: string;
          refs?: Json | null;
          type: Database["public"]["Enums"]["safety_event_type"];
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          detail?: Json | null;
          id?: string;
          refs?: Json | null;
          type?: Database["public"]["Enums"]["safety_event_type"];
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "safety_events_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "safety_events_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      scheduled_tasks: {
        Row: {
          attempts: number;
          completed_at: string | null;
          created_at: string;
          dedupe_key: string;
          id: string;
          last_error: string | null;
          locked_at: string | null;
          ref_id: string;
          ref_table: string;
          run_at: string;
          status: Database["public"]["Enums"]["task_status"];
          type: Database["public"]["Enums"]["task_type"];
        };
        Insert: {
          attempts?: number;
          completed_at?: string | null;
          created_at?: string;
          dedupe_key: string;
          id?: string;
          last_error?: string | null;
          locked_at?: string | null;
          ref_id: string;
          ref_table: string;
          run_at: string;
          status?: Database["public"]["Enums"]["task_status"];
          type: Database["public"]["Enums"]["task_type"];
        };
        Update: {
          attempts?: number;
          completed_at?: string | null;
          created_at?: string;
          dedupe_key?: string;
          id?: string;
          last_error?: string | null;
          locked_at?: string | null;
          ref_id?: string;
          ref_table?: string;
          run_at?: string;
          status?: Database["public"]["Enums"]["task_status"];
          type?: Database["public"]["Enums"]["task_type"];
        };
        Relationships: [];
      };
      services: {
        Row: {
          billing: Database["public"]["Enums"]["service_billing"];
          category_id: string;
          created_at: string;
          description: string | null;
          freelancer_id: string;
          freelancer_snapshot: Json | null;
          gallery: Json;
          id: string;
          min_price_pesewas: number | null;
          moderation: Json | null;
          published_at: string | null;
          requirements: Json;
          search: unknown;
          slug: string | null;
          stats: Json;
          status: Database["public"]["Enums"]["service_status"];
          subcategory_id: string;
          tags: string[];
          tiers: Json;
          title: string;
          updated_at: string;
        };
        Insert: {
          billing?: Database["public"]["Enums"]["service_billing"];
          category_id: string;
          created_at?: string;
          description?: string | null;
          freelancer_id: string;
          freelancer_snapshot?: Json | null;
          gallery?: Json;
          id?: string;
          min_price_pesewas?: number | null;
          moderation?: Json | null;
          published_at?: string | null;
          requirements?: Json;
          search?: unknown;
          slug?: string | null;
          stats?: Json;
          status?: Database["public"]["Enums"]["service_status"];
          subcategory_id: string;
          tags?: string[];
          tiers?: Json;
          title: string;
          updated_at?: string;
        };
        Update: {
          billing?: Database["public"]["Enums"]["service_billing"];
          category_id?: string;
          created_at?: string;
          description?: string | null;
          freelancer_id?: string;
          freelancer_snapshot?: Json | null;
          gallery?: Json;
          id?: string;
          min_price_pesewas?: number | null;
          moderation?: Json | null;
          published_at?: string | null;
          requirements?: Json;
          search?: unknown;
          slug?: string | null;
          stats?: Json;
          status?: Database["public"]["Enums"]["service_status"];
          subcategory_id?: string;
          tags?: string[];
          tiers?: Json;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "services_category_id_categories_id_fk";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "services_freelancer_id_users_id_fk";
            columns: ["freelancer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "services_freelancer_id_users_id_fk";
            columns: ["freelancer_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "services_subcategory_id_subcategories_id_fk";
            columns: ["subcategory_id"];
            isOneToOne: false;
            referencedRelation: "subcategories";
            referencedColumns: ["id"];
          },
        ];
      };
      sms_log: {
        Row: {
          cost_estimate: number | null;
          created_at: string;
          id: string;
          provider: string;
          status: string;
          template: string;
          to_hash: string;
        };
        Insert: {
          cost_estimate?: number | null;
          created_at?: string;
          id?: string;
          provider: string;
          status: string;
          template: string;
          to_hash: string;
        };
        Update: {
          cost_estimate?: number | null;
          created_at?: string;
          id?: string;
          provider?: string;
          status?: string;
          template?: string;
          to_hash?: string;
        };
        Relationships: [];
      };
      step_up_tokens: {
        Row: {
          created_at: string;
          expires_at: string;
          id: string;
          purpose: string;
          token_hash: string;
          used_at: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          expires_at: string;
          id?: string;
          purpose: string;
          token_hash: string;
          used_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          id?: string;
          purpose?: string;
          token_hash?: string;
          used_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "step_up_tokens_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "step_up_tokens_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      subcategories: {
        Row: {
          archived: boolean;
          category_id: string;
          created_at: string;
          id: string;
          name_key: string;
          restricted_to: Database["public"]["Enums"]["badge_type"] | null;
          slug: string;
          sort_order: number;
        };
        Insert: {
          archived?: boolean;
          category_id: string;
          created_at?: string;
          id: string;
          name_key: string;
          restricted_to?: Database["public"]["Enums"]["badge_type"] | null;
          slug: string;
          sort_order?: number;
        };
        Update: {
          archived?: boolean;
          category_id?: string;
          created_at?: string;
          id?: string;
          name_key?: string;
          restricted_to?: Database["public"]["Enums"]["badge_type"] | null;
          slug?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "subcategories_category_id_categories_id_fk";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      templates: {
        Row: {
          body: Json;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["template_kind"];
          subcategory_id: string;
          title_key: string;
        };
        Insert: {
          body?: Json;
          created_at?: string;
          id: string;
          kind: Database["public"]["Enums"]["template_kind"];
          subcategory_id: string;
          title_key: string;
        };
        Update: {
          body?: Json;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["template_kind"];
          subcategory_id?: string;
          title_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: "templates_subcategory_id_subcategories_id_fk";
            columns: ["subcategory_id"];
            isOneToOne: false;
            referencedRelation: "subcategories";
            referencedColumns: ["id"];
          },
        ];
      };
      users: {
        Row: {
          active_mode: Database["public"]["Enums"]["user_mode"];
          avatar_path: string | null;
          created_at: string;
          display_name: string;
          email: string | null;
          id: string;
          is_client: boolean;
          is_freelancer: boolean;
          last_seen_at: string | null;
          locale: string;
          notification_prefs: Json;
          onboarding: Json;
          phone_e164: string | null;
          phone_verified_at: string | null;
          status: Database["public"]["Enums"]["user_status"];
          suspension: Json | null;
          updated_at: string;
        };
        Insert: {
          active_mode?: Database["public"]["Enums"]["user_mode"];
          avatar_path?: string | null;
          created_at?: string;
          display_name: string;
          email?: string | null;
          id: string;
          is_client?: boolean;
          is_freelancer?: boolean;
          last_seen_at?: string | null;
          locale?: string;
          notification_prefs?: Json;
          onboarding?: Json;
          phone_e164?: string | null;
          phone_verified_at?: string | null;
          status?: Database["public"]["Enums"]["user_status"];
          suspension?: Json | null;
          updated_at?: string;
        };
        Update: {
          active_mode?: Database["public"]["Enums"]["user_mode"];
          avatar_path?: string | null;
          created_at?: string;
          display_name?: string;
          email?: string | null;
          id?: string;
          is_client?: boolean;
          is_freelancer?: boolean;
          last_seen_at?: string | null;
          locale?: string;
          notification_prefs?: Json;
          onboarding?: Json;
          phone_e164?: string | null;
          phone_verified_at?: string | null;
          status?: Database["public"]["Enums"]["user_status"];
          suspension?: Json | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      webhook_events: {
        Row: {
          created_at: string;
          dedupe_key: string;
          event: string;
          id: string;
          payload_hash: string;
          processed_at: string | null;
          provider: string;
          received_at: string;
          status: string;
        };
        Insert: {
          created_at?: string;
          dedupe_key: string;
          event: string;
          id?: string;
          payload_hash: string;
          processed_at?: string | null;
          provider: string;
          received_at?: string;
          status?: string;
        };
        Update: {
          created_at?: string;
          dedupe_key?: string;
          event?: string;
          id?: string;
          payload_hash?: string;
          processed_at?: string | null;
          provider?: string;
          received_at?: string;
          status?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      public_client_cards: {
        Row: {
          avatar_path: string | null;
          business_name: string | null;
          display_name: string | null;
          entity_type: Database["public"]["Enums"]["entity_type"] | null;
          region: Database["public"]["Enums"]["ghana_region"] | null;
          stats: Json | null;
          user_id: string | null;
          verified_payment: boolean | null;
          verified_phone: boolean | null;
        };
        Relationships: [
          {
            foreignKeyName: "client_profiles_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_profiles_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      public_freelancer_profiles: {
        Row: {
          availability: Json | null;
          avatar_path: string | null;
          badges: Json | null;
          bio: string | null;
          category_ids: string[] | null;
          certifications: Json | null;
          city: string | null;
          display_name: string | null;
          education: Json | null;
          experience: Json | null;
          handle: string | null;
          headline: string | null;
          hourly_guide_pesewas: number | null;
          languages: Json | null;
          monthly_from_pesewas: number | null;
          project_from_pesewas: number | null;
          region: Database["public"]["Enums"]["ghana_region"] | null;
          skills: string[] | null;
          stats: Json | null;
          subcategory_ids: string[] | null;
          tools: string[] | null;
          user_id: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "freelancer_profiles_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "freelancer_profiles_user_id_users_id_fk";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      wallets: {
        Row: {
          available_pesewas: number | null;
          clearing_pesewas: number | null;
          earned_lifetime_pesewas: number | null;
          in_securepay_pesewas: number | null;
          paid_out_lifetime_pesewas: number | null;
          user_id: string | null;
        };
        Insert: {
          available_pesewas?: never;
          clearing_pesewas?: never;
          earned_lifetime_pesewas?: never;
          in_securepay_pesewas?: never;
          paid_out_lifetime_pesewas?: never;
          user_id?: string | null;
        };
        Update: {
          available_pesewas?: never;
          clearing_pesewas?: never;
          earned_lifetime_pesewas?: never;
          in_securepay_pesewas?: never;
          paid_out_lifetime_pesewas?: never;
          user_id?: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      consume_rate_limit: {
        Args: { bucket_key: string; capacity: number; refill_per_sec: number };
        Returns: boolean;
      };
      has_admin_scope: { Args: { scope: string }; Returns: boolean };
      is_admin: { Args: never; Returns: boolean };
      is_suspended: { Args: { target: string }; Returns: boolean };
      show_limit: { Args: never; Returns: number };
      show_trgm: { Args: { "": string }; Returns: string[] };
    };
    Enums: {
      account_kind: "asset" | "liability" | "revenue" | "expense";
      activity_type:
        | "contract_created"
        | "requirements_submitted"
        | "contract_completed"
        | "contract_ended"
        | "milestone_added"
        | "milestone_funding_started"
        | "milestone_funded"
        | "delivery_submitted"
        | "revision_requested"
        | "milestone_approved"
        | "milestone_auto_approved"
        | "milestone_released"
        | "refund_requested"
        | "refund_accepted"
        | "refund_declined"
        | "request_escalated"
        | "dispute_opened"
        | "dispute_decided"
        | "cycle_opened"
        | "retainer_paused"
        | "retainer_resumed"
        | "retainer_cancelled"
        | "review_submitted";
      actor_role: "client" | "freelancer" | "admin" | "system";
      application_status:
        "draft" | "submitted" | "approved" | "changes_requested" | "rejected";
      approval_actor: "client" | "auto" | "admin";
      badge_type:
        | "verified_id"
        | "icag_member"
        | "icag_practising"
        | "acca"
        | "cima"
        | "citg"
        | "cimg";
      budget_kind: "fixed" | "range" | "monthly";
      clearing_status: "clearing" | "available";
      concierge_status: "new" | "shortlisting" | "sent" | "hired" | "closed";
      contract_source: "service" | "proposal" | "custom_offer" | "concierge";
      contract_state:
        | "awaiting_requirements"
        | "active"
        | "paused"
        | "in_dispute"
        | "completed"
        | "cancelled"
        | "ended";
      contract_type: "milestones" | "monthly";
      conversation_kind: "pair" | "contract";
      credential_body: "ICAG" | "ACCA" | "CIMA" | "CITG" | "CIMG";
      credential_status: "submitted" | "verified" | "rejected" | "expired";
      decline_reason:
        "budget" | "experience" | "timing" | "hired_other" | "other";
      delivery_status: "submitted" | "accepted" | "revision_requested";
      dispute_state:
        "open" | "awaiting_response" | "under_review" | "decided" | "closed";
      entity_type:
        "individual" | "sole_proprietor" | "company" | "ngo" | "government";
      experience_level: "entry" | "intermediate" | "expert";
      ghana_region:
        | "greater-accra"
        | "ashanti"
        | "western"
        | "western-north"
        | "central"
        | "eastern"
        | "volta"
        | "oti"
        | "northern"
        | "savannah"
        | "north-east"
        | "upper-east"
        | "upper-west"
        | "bono"
        | "bono-east"
        | "ahafo";
      job_status:
        | "draft"
        | "pending_review"
        | "open"
        | "closed"
        | "filled"
        | "cancelled"
        | "rejected";
      job_visibility: "public" | "invite_only";
      kyc_provider: "smileid" | "mock";
      kyc_status:
        | "none"
        | "initiated"
        | "pending"
        | "verified"
        | "failed"
        | "manual_review"
        | "expired";
      ledger_tx_type:
        | "fund"
        | "release"
        | "clear"
        | "payout_init"
        | "payout_success"
        | "payout_fail"
        | "refund_init"
        | "refund_processed"
        | "refund_failed"
        | "fee_expense"
        | "adjustment";
      location_mode: "remote" | "onsite_possible";
      milestone_kind: "milestone" | "cycle";
      milestone_state:
        | "scheduled"
        | "awaiting_funding"
        | "funding_pending"
        | "funded"
        | "submitted"
        | "revision_requested"
        | "approved"
        | "released"
        | "in_dispute"
        | "refunded"
        | "partially_refunded"
        | "cancelled";
      notif_type:
        | "application_decided"
        | "verification_result"
        | "proposal_received"
        | "proposal_status"
        | "offer_received"
        | "offer_status"
        | "contract_started"
        | "requirements_needed"
        | "milestone_awaiting_funding"
        | "milestone_funded"
        | "delivery_submitted"
        | "revision_requested"
        | "auto_approve_reminder"
        | "milestone_released"
        | "funds_available"
        | "payout_sent"
        | "payout_failed"
        | "cycle_opened"
        | "request_received"
        | "request_status"
        | "dispute_update"
        | "review_received"
        | "message_received"
        | "concierge_shortlist"
        | "account_status"
        | "credential_result"
        | "credential_expiring"
        | "job_invited"
        | "job_stale_nudge"
        | "job_status";
      offer_status: "sent" | "accepted" | "declined" | "withdrawn" | "expired";
      outbox_channel: "email" | "sms";
      outbox_status: "pending" | "sending" | "sent" | "failed" | "skipped";
      party_role: "client" | "freelancer";
      payment_kind: "milestone_funding";
      payment_status:
        | "initialized"
        | "pending"
        | "success"
        | "failed"
        | "abandoned"
        | "reversed";
      payout_method_type: "mobile_money" | "bank";
      payout_status:
        "queued" | "processing" | "success" | "failed" | "reversed" | "on_hold";
      payout_trigger: "auto" | "manual" | "admin_retry";
      proposal_status:
        | "submitted"
        | "shortlisted"
        | "declined"
        | "withdrawn"
        | "hired"
        | "closed";
      receipt_kind: "payment" | "payout" | "refund";
      refund_status:
        | "queued"
        | "pending"
        | "processing"
        | "processed"
        | "needs_attention"
        | "failed";
      report_status: "open" | "actioned" | "dismissed";
      report_target: "user" | "service" | "job" | "message" | "review";
      request_status:
        | "open"
        | "accepted"
        | "declined"
        | "escalated"
        | "withdrawn"
        | "resolved";
      request_type: "cancel_contract" | "refund_milestone";
      review_direction: "client_to_freelancer" | "freelancer_to_client";
      review_status: "sealed" | "published" | "hidden";
      safety_event_type:
        | "contact_info_masked"
        | "rate_limited"
        | "duplicate_id"
        | "duplicate_payout_method"
        | "suspicious_login"
        | "webhook_signature_failed"
        | "payment_anomaly"
        | "kyc_spoof_detected"
        | "provider_unavailable";
      service_billing: "one_off" | "monthly";
      service_status:
        | "draft"
        | "pending_review"
        | "published"
        | "changes_requested"
        | "paused"
        | "archived";
      task_status: "pending" | "running" | "done" | "failed" | "cancelled";
      task_type:
        | "verify_payment"
        | "auto_approve"
        | "remind_approval"
        | "clear_funds"
        | "run_payout"
        | "verify_payout"
        | "open_cycle"
        | "remind_funding"
        | "publish_reviews"
        | "escalate_request"
        | "expire_offer"
        | "requirements_deadline"
        | "dispute_response_deadline"
        | "reset_allowances"
        | "stale_job_nudge"
        | "drain_outbox"
        | "refresh_snapshots"
        | "prune"
        | "kyc_retry_poll"
        | "expire_credentials"
        | "data_export"
        | "account_purge"
        | "run_payout_retry_same_ref"
        | "noop"
        | "run_refund";
      template_kind: "job" | "service";
      user_mode: "client" | "freelancer";
      user_status: "active" | "suspended" | "deleted";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      account_kind: ["asset", "liability", "revenue", "expense"],
      activity_type: [
        "contract_created",
        "requirements_submitted",
        "contract_completed",
        "contract_ended",
        "milestone_added",
        "milestone_funding_started",
        "milestone_funded",
        "delivery_submitted",
        "revision_requested",
        "milestone_approved",
        "milestone_auto_approved",
        "milestone_released",
        "refund_requested",
        "refund_accepted",
        "refund_declined",
        "request_escalated",
        "dispute_opened",
        "dispute_decided",
        "cycle_opened",
        "retainer_paused",
        "retainer_resumed",
        "retainer_cancelled",
        "review_submitted",
      ],
      actor_role: ["client", "freelancer", "admin", "system"],
      application_status: [
        "draft",
        "submitted",
        "approved",
        "changes_requested",
        "rejected",
      ],
      approval_actor: ["client", "auto", "admin"],
      badge_type: [
        "verified_id",
        "icag_member",
        "icag_practising",
        "acca",
        "cima",
        "citg",
        "cimg",
      ],
      budget_kind: ["fixed", "range", "monthly"],
      clearing_status: ["clearing", "available"],
      concierge_status: ["new", "shortlisting", "sent", "hired", "closed"],
      contract_source: ["service", "proposal", "custom_offer", "concierge"],
      contract_state: [
        "awaiting_requirements",
        "active",
        "paused",
        "in_dispute",
        "completed",
        "cancelled",
        "ended",
      ],
      contract_type: ["milestones", "monthly"],
      conversation_kind: ["pair", "contract"],
      credential_body: ["ICAG", "ACCA", "CIMA", "CITG", "CIMG"],
      credential_status: ["submitted", "verified", "rejected", "expired"],
      decline_reason: [
        "budget",
        "experience",
        "timing",
        "hired_other",
        "other",
      ],
      delivery_status: ["submitted", "accepted", "revision_requested"],
      dispute_state: [
        "open",
        "awaiting_response",
        "under_review",
        "decided",
        "closed",
      ],
      entity_type: [
        "individual",
        "sole_proprietor",
        "company",
        "ngo",
        "government",
      ],
      experience_level: ["entry", "intermediate", "expert"],
      ghana_region: [
        "greater-accra",
        "ashanti",
        "western",
        "western-north",
        "central",
        "eastern",
        "volta",
        "oti",
        "northern",
        "savannah",
        "north-east",
        "upper-east",
        "upper-west",
        "bono",
        "bono-east",
        "ahafo",
      ],
      job_status: [
        "draft",
        "pending_review",
        "open",
        "closed",
        "filled",
        "cancelled",
        "rejected",
      ],
      job_visibility: ["public", "invite_only"],
      kyc_provider: ["smileid", "mock"],
      kyc_status: [
        "none",
        "initiated",
        "pending",
        "verified",
        "failed",
        "manual_review",
        "expired",
      ],
      ledger_tx_type: [
        "fund",
        "release",
        "clear",
        "payout_init",
        "payout_success",
        "payout_fail",
        "refund_init",
        "refund_processed",
        "refund_failed",
        "fee_expense",
        "adjustment",
      ],
      location_mode: ["remote", "onsite_possible"],
      milestone_kind: ["milestone", "cycle"],
      milestone_state: [
        "scheduled",
        "awaiting_funding",
        "funding_pending",
        "funded",
        "submitted",
        "revision_requested",
        "approved",
        "released",
        "in_dispute",
        "refunded",
        "partially_refunded",
        "cancelled",
      ],
      notif_type: [
        "application_decided",
        "verification_result",
        "proposal_received",
        "proposal_status",
        "offer_received",
        "offer_status",
        "contract_started",
        "requirements_needed",
        "milestone_awaiting_funding",
        "milestone_funded",
        "delivery_submitted",
        "revision_requested",
        "auto_approve_reminder",
        "milestone_released",
        "funds_available",
        "payout_sent",
        "payout_failed",
        "cycle_opened",
        "request_received",
        "request_status",
        "dispute_update",
        "review_received",
        "message_received",
        "concierge_shortlist",
        "account_status",
        "credential_result",
        "credential_expiring",
        "job_invited",
        "job_stale_nudge",
        "job_status",
      ],
      offer_status: ["sent", "accepted", "declined", "withdrawn", "expired"],
      outbox_channel: ["email", "sms"],
      outbox_status: ["pending", "sending", "sent", "failed", "skipped"],
      party_role: ["client", "freelancer"],
      payment_kind: ["milestone_funding"],
      payment_status: [
        "initialized",
        "pending",
        "success",
        "failed",
        "abandoned",
        "reversed",
      ],
      payout_method_type: ["mobile_money", "bank"],
      payout_status: [
        "queued",
        "processing",
        "success",
        "failed",
        "reversed",
        "on_hold",
      ],
      payout_trigger: ["auto", "manual", "admin_retry"],
      proposal_status: [
        "submitted",
        "shortlisted",
        "declined",
        "withdrawn",
        "hired",
        "closed",
      ],
      receipt_kind: ["payment", "payout", "refund"],
      refund_status: [
        "queued",
        "pending",
        "processing",
        "processed",
        "needs_attention",
        "failed",
      ],
      report_status: ["open", "actioned", "dismissed"],
      report_target: ["user", "service", "job", "message", "review"],
      request_status: [
        "open",
        "accepted",
        "declined",
        "escalated",
        "withdrawn",
        "resolved",
      ],
      request_type: ["cancel_contract", "refund_milestone"],
      review_direction: ["client_to_freelancer", "freelancer_to_client"],
      review_status: ["sealed", "published", "hidden"],
      safety_event_type: [
        "contact_info_masked",
        "rate_limited",
        "duplicate_id",
        "duplicate_payout_method",
        "suspicious_login",
        "webhook_signature_failed",
        "payment_anomaly",
        "kyc_spoof_detected",
        "provider_unavailable",
      ],
      service_billing: ["one_off", "monthly"],
      service_status: [
        "draft",
        "pending_review",
        "published",
        "changes_requested",
        "paused",
        "archived",
      ],
      task_status: ["pending", "running", "done", "failed", "cancelled"],
      task_type: [
        "verify_payment",
        "auto_approve",
        "remind_approval",
        "clear_funds",
        "run_payout",
        "verify_payout",
        "open_cycle",
        "remind_funding",
        "publish_reviews",
        "escalate_request",
        "expire_offer",
        "requirements_deadline",
        "dispute_response_deadline",
        "reset_allowances",
        "stale_job_nudge",
        "drain_outbox",
        "refresh_snapshots",
        "prune",
        "kyc_retry_poll",
        "expire_credentials",
        "data_export",
        "account_purge",
        "run_payout_retry_same_ref",
        "noop",
        "run_refund",
      ],
      template_kind: ["job", "service"],
      user_mode: ["client", "freelancer"],
      user_status: ["active", "suspended", "deleted"],
    },
  },
} as const;
