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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_users: {
        Row: {
          created_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      album_access_requests: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string | null
          name: string
          status: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          message?: string | null
          name: string
          status?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string | null
          name?: string
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      client_errors: {
        Row: {
          fingerprint: string
          first_seen: string
          id: number
          last_seen: string
          message: string
          occurrences: number
          path: string | null
          source: string | null
          stack: string | null
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          fingerprint: string
          first_seen?: string
          id?: never
          last_seen?: string
          message: string
          occurrences?: number
          path?: string | null
          source?: string | null
          stack?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          fingerprint?: string
          first_seen?: string
          id?: never
          last_seen?: string
          message?: string
          occurrences?: number
          path?: string | null
          source?: string | null
          stack?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          name: string
          read: boolean
          subject: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          read?: boolean
          subject: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          read?: boolean
          subject?: string
        }
        Relationships: []
      }
      filebox_activity_log: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          id: string
          item_id: string
          item_name: string
          item_type: string
          user_id: string
        }
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          id?: string
          item_id: string
          item_name: string
          item_type: string
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          id?: string
          item_id?: string
          item_name?: string
          item_type?: string
          user_id?: string
        }
        Relationships: []
      }
      filebox_favorites: {
        Row: {
          created_at: string
          id: string
          item_id: string
          item_type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          item_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          item_type?: string
          user_id?: string
        }
        Relationships: []
      }
      filebox_files: {
        Row: {
          created_at: string
          deleted_at: string | null
          file_path: string
          file_size: number
          folder_id: string | null
          id: string
          last_accessed_at: string | null
          mime_type: string | null
          name: string
          owner_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          file_path: string
          file_size?: number
          folder_id?: string | null
          id?: string
          last_accessed_at?: string | null
          mime_type?: string | null
          name: string
          owner_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          file_path?: string
          file_size?: number
          folder_id?: string | null
          id?: string
          last_accessed_at?: string | null
          mime_type?: string | null
          name?: string
          owner_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "filebox_files_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "filebox_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      filebox_folders: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          last_accessed_at: string | null
          name: string
          owner_id: string
          parent_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          last_accessed_at?: string | null
          name: string
          owner_id: string
          parent_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          last_accessed_at?: string | null
          name?: string
          owner_id?: string
          parent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "filebox_folders_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "filebox_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      filebox_permissions: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          storage_limit_mb: number
          user_id: string
        }
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          storage_limit_mb?: number
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          storage_limit_mb?: number
          user_id?: string
        }
        Relationships: []
      }
      filebox_shares: {
        Row: {
          can_reshare: boolean
          created_at: string
          download_count: number | null
          expires_at: string | null
          id: string
          item_id: string
          item_type: string
          max_downloads: number | null
          owner_id: string
          permission: string
          shared_with_id: string
        }
        Insert: {
          can_reshare?: boolean
          created_at?: string
          download_count?: number | null
          expires_at?: string | null
          id?: string
          item_id: string
          item_type: string
          max_downloads?: number | null
          owner_id: string
          permission?: string
          shared_with_id: string
        }
        Update: {
          can_reshare?: boolean
          created_at?: string
          download_count?: number | null
          expires_at?: string | null
          id?: string
          item_id?: string
          item_type?: string
          max_downloads?: number | null
          owner_id?: string
          permission?: string
          shared_with_id?: string
        }
        Relationships: []
      }
      music_access_requests: {
        Row: {
          created_at: string
          id: string
          message: string | null
          processed_at: string | null
          processed_by: string | null
          request_type: string
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          message?: string | null
          processed_at?: string | null
          processed_by?: string | null
          request_type: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string | null
          processed_at?: string | null
          processed_by?: string | null
          request_type?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      music_albums: {
        Row: {
          artist: string | null
          cover_image_path: string | null
          created_at: string
          created_by: string
          description: string | null
          id: string
          release_year: number | null
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          artist?: string | null
          cover_image_path?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          release_year?: number | null
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          artist?: string | null
          cover_image_path?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          release_year?: number | null
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      music_favorites: {
        Row: {
          created_at: string
          id: string
          track_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          track_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          track_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "music_favorites_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "music_tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      music_permissions: {
        Row: {
          can_listen: boolean
          can_upload: boolean
          created_at: string
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          can_listen?: boolean
          can_upload?: boolean
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          can_listen?: boolean
          can_upload?: boolean
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      music_playlist_tracks: {
        Row: {
          added_at: string
          id: string
          playlist_id: string
          sort_order: number
          track_id: string
        }
        Insert: {
          added_at?: string
          id?: string
          playlist_id: string
          sort_order?: number
          track_id: string
        }
        Update: {
          added_at?: string
          id?: string
          playlist_id?: string
          sort_order?: number
          track_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "music_playlist_tracks_playlist_id_fkey"
            columns: ["playlist_id"]
            isOneToOne: false
            referencedRelation: "music_playlists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "music_playlist_tracks_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "music_tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      music_playlists: {
        Row: {
          cover_image_path: string | null
          created_at: string
          description: string | null
          id: string
          is_public: boolean
          name: string
          sort_order: number
          updated_at: string
          user_id: string
        }
        Insert: {
          cover_image_path?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_public?: boolean
          name: string
          sort_order?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          cover_image_path?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_public?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      music_plays: {
        Row: {
          completed: boolean | null
          duration_played: number | null
          id: string
          played_at: string
          track_id: string
          user_id: string | null
          visitor_id: string | null
        }
        Insert: {
          completed?: boolean | null
          duration_played?: number | null
          id?: string
          played_at?: string
          track_id: string
          user_id?: string | null
          visitor_id?: string | null
        }
        Update: {
          completed?: boolean | null
          duration_played?: number | null
          id?: string
          played_at?: string
          track_id?: string
          user_id?: string | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "music_plays_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "music_tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      music_tracks: {
        Row: {
          album_id: string | null
          artist: string | null
          cover_image_path: string | null
          created_at: string
          duration: number | null
          file_path: string
          file_size: number | null
          id: string
          sort_order: number
          title: string
          track_number: number | null
          updated_at: string
          uploaded_by: string
        }
        Insert: {
          album_id?: string | null
          artist?: string | null
          cover_image_path?: string | null
          created_at?: string
          duration?: number | null
          file_path: string
          file_size?: number | null
          id?: string
          sort_order?: number
          title: string
          track_number?: number | null
          updated_at?: string
          uploaded_by: string
        }
        Update: {
          album_id?: string | null
          artist?: string | null
          cover_image_path?: string | null
          created_at?: string
          duration?: number | null
          file_path?: string
          file_size?: number | null
          id?: string
          sort_order?: number
          title?: string
          track_number?: number | null
          updated_at?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "music_tracks_album_id_fkey"
            columns: ["album_id"]
            isOneToOne: false
            referencedRelation: "music_albums"
            referencedColumns: ["id"]
          },
        ]
      }
      page_visits: {
        Row: {
          country: string | null
          created_at: string
          id: string
          page_path: string
          referrer: string | null
          user_agent: string | null
          visitor_id: string
        }
        Insert: {
          country?: string | null
          created_at?: string
          id?: string
          page_path: string
          referrer?: string | null
          user_agent?: string | null
          visitor_id: string
        }
        Update: {
          country?: string | null
          created_at?: string
          id?: string
          page_path?: string
          referrer?: string | null
          user_agent?: string | null
          visitor_id?: string
        }
        Relationships: []
      }
      photo_albums: {
        Row: {
          cover_photo_id: string | null
          cover_position: string
          created_at: string
          description: string | null
          id: string
          location: string | null
          name: string
          period: string | null
          updated_at: string
        }
        Insert: {
          cover_photo_id?: string | null
          cover_position?: string
          created_at?: string
          description?: string | null
          id?: string
          location?: string | null
          name: string
          period?: string | null
          updated_at?: string
        }
        Update: {
          cover_photo_id?: string | null
          cover_position?: string
          created_at?: string
          description?: string | null
          id?: string
          location?: string | null
          name?: string
          period?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_cover_photo"
            columns: ["cover_photo_id"]
            isOneToOne: false
            referencedRelation: "photos"
            referencedColumns: ["id"]
          },
        ]
      }
      photo_views: {
        Row: {
          id: string
          photo_id: string
          user_id: string | null
          viewed_at: string
          visitor_id: string | null
        }
        Insert: {
          id?: string
          photo_id: string
          user_id?: string | null
          viewed_at?: string
          visitor_id?: string | null
        }
        Update: {
          id?: string
          photo_id?: string
          user_id?: string | null
          viewed_at?: string
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "photo_views_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "photos"
            referencedColumns: ["id"]
          },
        ]
      }
      photos: {
        Row: {
          album_id: string
          created_at: string
          description: string | null
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          mime_type: string | null
          sort_order: number
          thumb_path: string | null
          title: string | null
          uploaded_by: string | null
        }
        Insert: {
          album_id: string
          created_at?: string
          description?: string | null
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          sort_order?: number
          thumb_path?: string | null
          title?: string | null
          uploaded_by?: string | null
        }
        Update: {
          album_id?: string
          created_at?: string
          description?: string | null
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          sort_order?: number
          thumb_path?: string | null
          title?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "photos_album_id_fkey"
            columns: ["album_id"]
            isOneToOne: false
            referencedRelation: "photo_albums"
            referencedColumns: ["id"]
          },
        ]
      }
      private_contact: {
        Row: {
          birth_date: string | null
          city: string | null
          id: number
          phone_display: string | null
          phone_intl: string | null
          postal_code: string | null
          street: string | null
          updated_at: string
        }
        Insert: {
          birth_date?: string | null
          city?: string | null
          id?: number
          phone_display?: string | null
          phone_intl?: string | null
          postal_code?: string | null
          street?: string | null
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          city?: string | null
          id?: number
          phone_display?: string | null
          phone_intl?: string | null
          postal_code?: string | null
          street?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          has_album_access: boolean | null
          id: string
          is_admin: boolean | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          has_album_access?: boolean | null
          id: string
          is_admin?: boolean | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          has_album_access?: boolean | null
          id?: string
          is_admin?: boolean | null
          updated_at?: string
        }
        Relationships: []
      }
      section_views: {
        Row: {
          created_at: string
          id: string
          page_path: string
          scroll_depth: number | null
          section_id: string
          section_name: string
          view_duration_ms: number | null
          visitor_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          page_path: string
          scroll_depth?: number | null
          section_id: string
          section_name: string
          view_duration_ms?: number | null
          visitor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          page_path?: string
          scroll_depth?: number | null
          section_id?: string
          section_name?: string
          view_duration_ms?: number | null
          visitor_id?: string
        }
        Relationships: []
      }
      site_config: {
        Row: {
          id: number
          maintenance_mode: boolean
          password_min_length: number
          password_require_lowercase: boolean
          password_require_numbers: boolean
          password_require_symbols: boolean
          password_require_uppercase: boolean
          refresh_token_lifetime_days: number
          session_timeout_minutes: number
          site_name: string
          token_lifetime_hours: number
          updated_at: string
        }
        Insert: {
          id?: number
          maintenance_mode?: boolean
          password_min_length?: number
          password_require_lowercase?: boolean
          password_require_numbers?: boolean
          password_require_symbols?: boolean
          password_require_uppercase?: boolean
          refresh_token_lifetime_days?: number
          session_timeout_minutes?: number
          site_name?: string
          token_lifetime_hours?: number
          updated_at?: string
        }
        Update: {
          id?: number
          maintenance_mode?: boolean
          password_min_length?: number
          password_require_lowercase?: boolean
          password_require_numbers?: boolean
          password_require_symbols?: boolean
          password_require_uppercase?: boolean
          refresh_token_lifetime_days?: number
          session_timeout_minutes?: number
          site_name?: string
          token_lifetime_hours?: number
          updated_at?: string
        }
        Relationships: []
      }
      webdav_locks: {
        Row: {
          created_at: string
          depth: string
          expires_at: string
          id: string
          lock_scope: string
          lock_token: string
          lock_type: string
          owner_info: string | null
          resource_id: string
          resource_path: string
          resource_type: string
          timeout_seconds: number
          user_id: string
        }
        Insert: {
          created_at?: string
          depth?: string
          expires_at?: string
          id?: string
          lock_scope?: string
          lock_token: string
          lock_type?: string
          owner_info?: string | null
          resource_id: string
          resource_path: string
          resource_type: string
          timeout_seconds?: number
          user_id: string
        }
        Update: {
          created_at?: string
          depth?: string
          expires_at?: string
          id?: string
          lock_scope?: string
          lock_token?: string
          lock_type?: string
          owner_info?: string | null
          resource_id?: string
          resource_path?: string
          resource_type?: string
          timeout_seconds?: number
          user_id?: string
        }
        Relationships: []
      }
      webdav_tokens: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          last_used_at: string | null
          token: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          last_used_at?: string | null
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          last_used_at?: string | null
          token?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_storage_usage: {
        Args: never
        Returns: { bucket: string; bytes: number; files: number }[]
      }
      can_reshare_with_permission: {
        Args: {
          p_item_id: string
          p_item_type: string
          p_new_permission: string
        }
        Returns: boolean
      }
      is_current_user_admin: { Args: never; Returns: boolean }
      log_client_error: {
        Args: {
          p_message: string
          p_path?: string
          p_source?: string
          p_stack?: string
          p_user_agent?: string
        }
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
