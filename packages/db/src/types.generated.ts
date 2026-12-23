// Wygenerowane: pnpm db:types (supabase gen types). Nie edytuj ręcznie.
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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      account_bans: {
        Row: {
          banned_at: string
          banned_by: string | null
          expires_at: string | null
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          banned_at?: string
          banned_by?: string | null
          expires_at?: string | null
          reason: string
          user_id: string
        }
        Update: {
          banned_at?: string
          banned_by?: string | null
          expires_at?: string | null
          reason?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: string | null
          created_at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          target_id: string | null
          target_table: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          target_id?: string | null
          target_table?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          target_id?: string | null
          target_table?: string | null
        }
        Relationships: []
      }
      affiliate_links: {
        Row: {
          component_id: string
          created_at: string
          id: string
          is_active: boolean
          store_name: string
          url: string
        }
        ComputedFields: never
        Insert: {
          component_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          store_name: string
          url: string
        }
        Update: {
          component_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          store_name?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "affiliate_links_component_id_fkey"
            columns: ["component_id"]
            isOneToOne: false
            referencedRelation: "components"
            referencedColumns: ["id"]
          },
        ]
      }
      article_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name_en: string
          name_pl: string
          position: number
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name_en: string
          name_pl: string
          position?: number
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name_en?: string
          name_pl?: string
          position?: number
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      articles: {
        Row: {
          author_id: string | null
          body: string
          category_id: string
          comment_count: number
          created_at: string
          edited_at: string | null
          excerpt: string | null
          id: string
          is_demo: boolean
          level: string
          published_at: string | null
          slug: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          category_id: string
          comment_count?: number
          created_at?: string
          edited_at?: string | null
          excerpt?: string | null
          id?: string
          is_demo?: boolean
          level?: string
          published_at?: string | null
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          category_id?: string
          comment_count?: number
          created_at?: string
          edited_at?: string | null
          excerpt?: string | null
          id?: string
          is_demo?: boolean
          level?: string
          published_at?: string | null
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "articles_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "articles_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "article_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      bookmarks: {
        Row: {
          article_id: string | null
          build_id: string | null
          component_id: string | null
          created_at: string
          id: string
          post_id: string | null
          spot_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          article_id?: string | null
          build_id?: string | null
          component_id?: string | null
          created_at?: string
          id?: string
          post_id?: string | null
          spot_id?: string | null
          user_id?: string
        }
        Update: {
          article_id?: string | null
          build_id?: string | null
          component_id?: string | null
          created_at?: string
          id?: string
          post_id?: string | null
          spot_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmarks_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookmarks_build_id_fkey"
            columns: ["build_id"]
            isOneToOne: false
            referencedRelation: "builds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookmarks_component_id_fkey"
            columns: ["component_id"]
            isOneToOne: false
            referencedRelation: "components"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookmarks_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookmarks_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookmarks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      build_components: {
        Row: {
          build_id: string
          component_id: string | null
          custom_name: string | null
          id: string
          notes: string | null
          position: number
          price_pln: number | null
          quantity: number
          slot: string
        }
        ComputedFields: never
        Insert: {
          build_id: string
          component_id?: string | null
          custom_name?: string | null
          id?: string
          notes?: string | null
          position?: number
          price_pln?: number | null
          quantity?: number
          slot: string
        }
        Update: {
          build_id?: string
          component_id?: string | null
          custom_name?: string | null
          id?: string
          notes?: string | null
          position?: number
          price_pln?: number | null
          quantity?: number
          slot?: string
        }
        Relationships: [
          {
            foreignKeyName: "build_components_build_id_fkey"
            columns: ["build_id"]
            isOneToOne: false
            referencedRelation: "builds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "build_components_component_id_fkey"
            columns: ["component_id"]
            isOneToOne: false
            referencedRelation: "components"
            referencedColumns: ["id"]
          },
        ]
      }
      build_media: {
        Row: {
          build_id: string
          created_at: string
          height: number | null
          id: string
          path: string
          position: number
          thumb_path: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          build_id: string
          created_at?: string
          height?: number | null
          id?: string
          path: string
          position?: number
          thumb_path?: string | null
          width?: number | null
        }
        Update: {
          build_id?: string
          created_at?: string
          height?: number | null
          id?: string
          path?: string
          position?: number
          thumb_path?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "build_media_build_id_fkey"
            columns: ["build_id"]
            isOneToOne: false
            referencedRelation: "builds"
            referencedColumns: ["id"]
          },
        ]
      }
      build_ratings: {
        Row: {
          build_id: string
          created_at: string
          rating: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          build_id: string
          created_at?: string
          rating: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          build_id?: string
          created_at?: string
          rating?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "build_ratings_build_id_fkey"
            columns: ["build_id"]
            isOneToOne: false
            referencedRelation: "builds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "build_ratings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      builds: {
        Row: {
          author_id: string | null
          category: string
          comment_count: number
          control_system: string
          copied_from: string | null
          copy_count: number
          created_at: string
          description: string | null
          edited_at: string | null
          est_cost_pln: number | null
          hidden_at: string | null
          hidden_by: string | null
          hidden_reason: string | null
          id: string
          is_demo: boolean
          name: string
          published_at: string | null
          purpose: string
          rating_avg: number | null
          rating_count: number
          updated_at: string
          video_system: string
          weight_g: number | null
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          category: string
          comment_count?: number
          control_system?: string
          copied_from?: string | null
          copy_count?: number
          created_at?: string
          description?: string | null
          edited_at?: string | null
          est_cost_pln?: number | null
          hidden_at?: string | null
          hidden_by?: string | null
          hidden_reason?: string | null
          id?: string
          is_demo?: boolean
          name: string
          published_at?: string | null
          purpose?: string
          rating_avg?: number | null
          rating_count?: number
          updated_at?: string
          video_system?: string
          weight_g?: number | null
        }
        Update: {
          author_id?: string | null
          category?: string
          comment_count?: number
          control_system?: string
          copied_from?: string | null
          copy_count?: number
          created_at?: string
          description?: string | null
          edited_at?: string | null
          est_cost_pln?: number | null
          hidden_at?: string | null
          hidden_by?: string | null
          hidden_reason?: string | null
          id?: string
          is_demo?: boolean
          name?: string
          published_at?: string | null
          purpose?: string
          rating_avg?: number | null
          rating_count?: number
          updated_at?: string
          video_system?: string
          weight_g?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "builds_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "builds_copied_from_fkey"
            columns: ["copied_from"]
            isOneToOne: false
            referencedRelation: "builds"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_items: {
        Row: {
          created_at: string
          id: string
          label: string
          section: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          section: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          section?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cities: {
        Row: {
          id: number
          lat: number
          lng: number
          name: string
          population: number
          region: string
          search: string
        }
        ComputedFields: never
        Insert: {
          id: number
          lat: number
          lng: number
          name: string
          population: number
          region: string
          search: string
        }
        Update: {
          id?: number
          lat?: number
          lng?: number
          name?: string
          population?: number
          region?: string
          search?: string
        }
        Relationships: []
      }
      comments: {
        Row: {
          article_id: string | null
          author_id: string
          body: string
          build_id: string | null
          created_at: string
          edited_at: string | null
          hidden_at: string | null
          hidden_by: string | null
          hidden_reason: string | null
          id: string
          mentions: string[]
          parent_id: string | null
          post_id: string | null
          spot_id: string | null
        }
        ComputedFields: never
        Insert: {
          article_id?: string | null
          author_id?: string
          body: string
          build_id?: string | null
          created_at?: string
          edited_at?: string | null
          hidden_at?: string | null
          hidden_by?: string | null
          hidden_reason?: string | null
          id?: string
          mentions?: string[]
          parent_id?: string | null
          post_id?: string | null
          spot_id?: string | null
        }
        Update: {
          article_id?: string | null
          author_id?: string
          body?: string
          build_id?: string | null
          created_at?: string
          edited_at?: string | null
          hidden_at?: string | null
          hidden_by?: string | null
          hidden_reason?: string | null
          id?: string
          mentions?: string[]
          parent_id?: string | null
          post_id?: string | null
          spot_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comments_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_build_id_fkey"
            columns: ["build_id"]
            isOneToOne: false
            referencedRelation: "builds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      component_categories: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          is_active: boolean
          name_en: string
          name_pl: string
          position: number
          slug: string
          spec_fields: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          is_active?: boolean
          name_en: string
          name_pl: string
          position?: number
          slug: string
          spec_fields?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          is_active?: boolean
          name_en?: string
          name_pl?: string
          position?: number
          slug?: string
          spec_fields?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      component_reviews: {
        Row: {
          author_id: string
          body: string | null
          component_id: string
          created_at: string
          edited_at: string | null
          hidden_at: string | null
          hidden_by: string | null
          hidden_reason: string | null
          id: string
          rating: number
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          body?: string | null
          component_id: string
          created_at?: string
          edited_at?: string | null
          hidden_at?: string | null
          hidden_by?: string | null
          hidden_reason?: string | null
          id?: string
          rating: number
        }
        Update: {
          author_id?: string
          body?: string | null
          component_id?: string
          created_at?: string
          edited_at?: string | null
          hidden_at?: string | null
          hidden_by?: string | null
          hidden_reason?: string | null
          id?: string
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "component_reviews_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "component_reviews_component_id_fkey"
            columns: ["component_id"]
            isOneToOne: false
            referencedRelation: "components"
            referencedColumns: ["id"]
          },
        ]
      }
      components: {
        Row: {
          category_id: string
          compatibility: string | null
          created_at: string
          created_by: string | null
          description: string | null
          from_build: boolean
          id: string
          image_path: string | null
          image_thumb_path: string | null
          is_demo: boolean
          manufacturer: string
          name: string
          price_pln: number | null
          rating_avg: number | null
          rejection_reason: string | null
          review_count: number
          reviewed_at: string | null
          reviewed_by: string | null
          source_url: string | null
          specs: NonNullable<Json>
          status: string
          updated_at: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          category_id: string
          compatibility?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          from_build?: boolean
          id?: string
          image_path?: string | null
          image_thumb_path?: string | null
          is_demo?: boolean
          manufacturer: string
          name: string
          price_pln?: number | null
          rating_avg?: number | null
          rejection_reason?: string | null
          review_count?: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_url?: string | null
          specs?: NonNullable<Json>
          status?: string
          updated_at?: string
          verified?: boolean
        }
        Update: {
          category_id?: string
          compatibility?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          from_build?: boolean
          id?: string
          image_path?: string | null
          image_thumb_path?: string | null
          is_demo?: boolean
          manufacturer?: string
          name?: string
          price_pln?: number | null
          rating_avg?: number | null
          rejection_reason?: string | null
          review_count?: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_url?: string | null
          specs?: NonNullable<Json>
          status?: string
          updated_at?: string
          verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "components_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "component_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_profiles: {
        Row: {
          city_id: number
          created_at: string
          note: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city_id: number
          created_at?: string
          note?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          city_id?: number
          created_at?: string
          note?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crew_profiles_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          body: string
          created_at: string
          handled_at: string | null
          handled_by: string | null
          id: string
          kind: string
          page_path: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind: string
          page_path?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind?: string
          page_path?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      follows: {
        Row: {
          created_at: string
          followee_id: string
          follower_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          followee_id: string
          follower_id?: string
        }
        Update: {
          created_at?: string
          followee_id?: string
          follower_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_followee_id_fkey"
            columns: ["followee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          created_at: string
          id: number
          read_at: string | null
          recipient_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: never
          read_at?: string | null
          recipient_id: string
          sender_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: never
          read_at?: string | null
          recipient_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      news_items: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          link_url: string | null
          published_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          link_url?: string | null
          published_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          link_url?: string | null
          published_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "news_items_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          article_id: string | null
          build_id: string | null
          comment_id: string | null
          component_id: string | null
          created_at: string
          detail: string | null
          id: number
          post_id: string | null
          read_at: string | null
          recipient_id: string
          spot_id: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          article_id?: string | null
          build_id?: string | null
          comment_id?: string | null
          component_id?: string | null
          created_at?: string
          detail?: string | null
          id?: never
          post_id?: string | null
          read_at?: string | null
          recipient_id: string
          spot_id?: string | null
          type: string
        }
        Update: {
          actor_id?: string | null
          article_id?: string | null
          build_id?: string | null
          comment_id?: string | null
          component_id?: string | null
          created_at?: string
          detail?: string | null
          id?: never
          post_id?: string | null
          read_at?: string | null
          recipient_id?: string
          spot_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_build_id_fkey"
            columns: ["build_id"]
            isOneToOne: false
            referencedRelation: "builds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_component_id_fkey"
            columns: ["component_id"]
            isOneToOne: false
            referencedRelation: "components"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      post_media: {
        Row: {
          created_at: string
          height: number | null
          id: string
          kind: string
          path: string
          position: number
          post_id: string
          thumb_path: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          height?: number | null
          id?: string
          kind: string
          path: string
          position?: number
          post_id: string
          thumb_path?: string | null
          width?: number | null
        }
        Update: {
          created_at?: string
          height?: number | null
          id?: string
          kind?: string
          path?: string
          position?: number
          post_id?: string
          thumb_path?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "post_media_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          author_id: string
          body: string
          category: string
          comment_count: number
          created_at: string
          edited_at: string | null
          hidden_at: string | null
          hidden_by: string | null
          hidden_reason: string | null
          id: string
          mentions: string[]
          published_at: string | null
          reaction_count: number
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          body: string
          category?: string
          comment_count?: number
          created_at?: string
          edited_at?: string | null
          hidden_at?: string | null
          hidden_by?: string | null
          hidden_reason?: string | null
          id?: string
          mentions?: string[]
          published_at?: string | null
          reaction_count?: number
        }
        Update: {
          author_id?: string
          body?: string
          category?: string
          comment_count?: number
          created_at?: string
          edited_at?: string | null
          hidden_at?: string | null
          hidden_by?: string | null
          hidden_reason?: string | null
          id?: string
          mentions?: string[]
          published_at?: string | null
          reaction_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          bio: string | null
          created_at: string
          display_name: string | null
          experience_level: string | null
          favorite_style: string | null
          id: string
          location: string | null
          points: number
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          experience_level?: string | null
          favorite_style?: string | null
          id: string
          location?: string | null
          points?: number
          updated_at?: string
          username: string
        }
        Update: {
          avatar_path?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          experience_level?: string | null
          favorite_style?: string | null
          id?: string
          location?: string | null
          points?: number
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_test_at: string | null
          locale: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_test_at?: string | null
          locale?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_test_at?: string | null
          locale?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reactions: {
        Row: {
          comment_id: string | null
          created_at: string
          id: string
          kind: string
          post_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id?: string | null
          created_at?: string
          id?: string
          kind: string
          post_id?: string | null
          user_id?: string
        }
        Update: {
          comment_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          post_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reactions_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          build_id: string | null
          comment_id: string | null
          created_at: string
          details: string | null
          evidence: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          post_id: string | null
          profile_id: string | null
          reason: string
          reporter_id: string | null
          resolution: string | null
          review_id: string | null
          spot_id: string | null
          status: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          build_id?: string | null
          comment_id?: string | null
          created_at?: string
          details?: string | null
          evidence?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          post_id?: string | null
          profile_id?: string | null
          reason: string
          reporter_id?: string | null
          resolution?: string | null
          review_id?: string | null
          spot_id?: string | null
          status?: string
          target_type: string
        }
        Update: {
          build_id?: string | null
          comment_id?: string | null
          created_at?: string
          details?: string | null
          evidence?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          post_id?: string | null
          profile_id?: string | null
          reason?: string
          reporter_id?: string | null
          resolution?: string | null
          review_id?: string | null
          spot_id?: string | null
          status?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_build_id_fkey"
            columns: ["build_id"]
            isOneToOne: false
            referencedRelation: "builds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "component_reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      spot_locations: {
        Row: {
          lat: number
          lng: number
          spot_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          lat: number
          lng: number
          spot_id: string
          updated_at?: string
        }
        Update: {
          lat?: number
          lng?: number
          spot_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "spot_locations_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: true
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      spot_media: {
        Row: {
          created_at: string
          height: number | null
          id: string
          path: string
          position: number
          spot_id: string
          thumb_path: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          height?: number | null
          id?: string
          path: string
          position?: number
          spot_id: string
          thumb_path?: string | null
          width?: number | null
        }
        Update: {
          created_at?: string
          height?: number | null
          id?: string
          path?: string
          position?: number
          spot_id?: string
          thumb_path?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "spot_media_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      spot_ratings: {
        Row: {
          created_at: string
          rating: number
          spot_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          rating: number
          spot_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          rating?: number
          spot_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "spot_ratings_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spot_ratings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      spots: {
        Row: {
          access: string
          author_id: string
          comment_count: number
          created_at: string
          description: string | null
          edited_at: string | null
          hidden_at: string | null
          hidden_by: string | null
          hidden_reason: string | null
          hide_exact: boolean
          id: string
          name: string
          obstacles: string | null
          public_lat: number | null
          public_lng: number | null
          rating_avg: number | null
          rating_count: number
          terrain: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access?: string
          author_id?: string
          comment_count?: number
          created_at?: string
          description?: string | null
          edited_at?: string | null
          hidden_at?: string | null
          hidden_by?: string | null
          hidden_reason?: string | null
          hide_exact?: boolean
          id?: string
          name: string
          obstacles?: string | null
          public_lat?: number | null
          public_lng?: number | null
          rating_avg?: number | null
          rating_count?: number
          terrain: string
          updated_at?: string
        }
        Update: {
          access?: string
          author_id?: string
          comment_count?: number
          created_at?: string
          description?: string | null
          edited_at?: string | null
          hidden_at?: string | null
          hidden_by?: string | null
          hidden_reason?: string | null
          hide_exact?: boolean
          id?: string
          name?: string
          obstacles?: string | null
          public_lat?: number | null
          public_lng?: number | null
          rating_avg?: number | null
          rating_count?: number
          terrain?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "spots_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id?: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          granted_at: string
          granted_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by?: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_build_component: {
        Args: { p_manufacturer: string; p_name: string; p_slot: string }
        Returns: string
      }
      admin_ban_user: {
        Args: { p_expires_at?: string; p_reason: string; p_target: string }
        Returns: undefined
      }
      admin_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_set_role: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"]
          p_target: string
        }
        Returns: undefined
      }
      admin_unban_user: { Args: { p_target: string }; Returns: undefined }
      admin_visit_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      bootstrap_owner: { Args: { p_user: string }; Returns: undefined }
      component_build_prices: {
        Args: { p_ids: string[] }
        Returns: {
          build_count: number
          component_id: string
          price_median: number
        }[]
      }
      copy_build: { Args: { p_build: string }; Returns: string }
      crew_city: { Args: { p_user: string }; Returns: string }
      crew_nearby: {
        Args: { p_radius?: number }
        Returns: {
          avatar_path: string
          city: string
          display_name: string
          distance_km: number
          experience_level: string
          favorite_style: string
          note: string
          points: number
          region: string
          user_id: string
          username: string
        }[]
      }
      mod_delete_build_component: { Args: { p_id: string }; Returns: undefined }
      mod_delete_content: {
        Args: { p_id: string; p_reason: string; p_type: string }
        Returns: Json
      }
      mod_delete_feedback: { Args: { p_id: string }; Returns: undefined }
      mod_reset_profile: {
        Args: { p_reason: string; p_user: string }
        Returns: Json
      }
      mod_resolve_report: {
        Args: { p_report: string; p_resolution?: string; p_status: string }
        Returns: undefined
      }
      mod_review_component: {
        Args: { p_approve: boolean; p_id: string; p_reason?: string }
        Returns: undefined
      }
      mod_set_build_hidden: {
        Args: { p_build: string; p_hidden: boolean; p_reason?: string }
        Returns: undefined
      }
      mod_set_comment_hidden: {
        Args: { p_comment: string; p_hidden: boolean; p_reason?: string }
        Returns: undefined
      }
      mod_set_feedback_status: {
        Args: { p_done: boolean; p_id: string }
        Returns: undefined
      }
      mod_set_post_hidden: {
        Args: { p_hidden: boolean; p_post: string; p_reason?: string }
        Returns: undefined
      }
      mod_set_review_hidden: {
        Args: { p_hidden: boolean; p_reason?: string; p_review: string }
        Returns: undefined
      }
      mod_set_spot_hidden: {
        Args: { p_hidden: boolean; p_reason?: string; p_spot: string }
        Returns: undefined
      }
      my_conversations: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_path: string
          display_name: string
          last_at: string
          last_body: string
          last_mine: boolean
          peer_id: string
          unread: number
          username: string
        }[]
      }
      push_forget: { Args: { p_ids: string[] }; Returns: undefined }
      push_payload: {
        Args: { p_notification?: number; p_test_user?: string }
        Returns: Json
      }
      recover_owner: { Args: { p_new_owner: string }; Returns: undefined }
      report_message: {
        Args: { p_details?: string; p_message: number; p_reason: string }
        Returns: undefined
      }
      save_push_subscription: {
        Args: {
          p_auth: string
          p_endpoint: string
          p_locale: string
          p_p256dh: string
        }
        Returns: undefined
      }
      send_message: { Args: { p_body: string; p_to: string }; Returns: number }
      send_test_push: { Args: Record<PropertyKey, never>; Returns: boolean }
      set_component_image: {
        Args: { p_id: string; p_path: string; p_thumb?: string }
        Returns: Json
      }
      set_crew: {
        Args: { p_city: number; p_note?: string }
        Returns: undefined
      }
      sync_messages: {
        Args: { p_after: number; p_peer: string }
        Returns: {
          body: string
          created_at: string
          id: number
          sender_id: string
        }[]
      }
      track_visit: {
        Args: { p_path: string; p_referrer?: string; p_source?: string }
        Returns: undefined
      }
      unread_message_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
    }
    Enums: {
      app_role: "owner" | "moderator"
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
      app_role: ["owner", "moderator"],
    },
  },
} as const
