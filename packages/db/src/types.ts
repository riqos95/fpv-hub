/**
 * Typy bazy w formacie `supabase gen types typescript`.
 * Po podłączeniu projektu: `pnpm db:types` nadpisze ten plik wygenerowanymi typami.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type AppRole = "owner" | "moderator";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          display_name: string | null;
          bio: string | null;
          avatar_path: string | null;
          location: string | null;
          experience_level: string | null;
          favorite_style: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: {
          username?: string;
          display_name?: string | null;
          bio?: string | null;
          avatar_path?: string | null;
          location?: string | null;
          experience_level?: string | null;
          favorite_style?: string | null;
        };
        Relationships: [];
      };
      user_roles: {
        Row: { user_id: string; role: AppRole; granted_by: string | null; granted_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      account_bans: {
        Row: { user_id: string; reason: string; banned_by: string | null; banned_at: string; expires_at: string | null };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      admin_audit_log: {
        Row: {
          id: number;
          actor_id: string | null;
          actor_role: string | null;
          action: string;
          target_table: string | null;
          target_id: string | null;
          old_data: Json | null;
          new_data: Json | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      admin_set_role: { Args: { p_target: string; p_role: AppRole | null }; Returns: undefined };
      admin_ban_user: { Args: { p_target: string; p_reason: string; p_expires_at?: string | null }; Returns: undefined };
      admin_unban_user: { Args: { p_target: string }; Returns: undefined };
      bootstrap_owner: { Args: { p_user: string }; Returns: undefined };
      recover_owner: { Args: { p_new_owner: string }; Returns: undefined };
    };
    Enums: { app_role: AppRole };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type Profile = Tables<"profiles">;
