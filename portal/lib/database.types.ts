
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "class_materials": {
                  Row: {
                    "class_id": number,"id": number,"label": string,"position": number,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": number,"id"?: never,"label": string,"position"?: number,"url": string
                  }
                  Update: {
                    "class_id"?: number,"id"?: never,"label"?: string,"position"?: number,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_materials_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    }
                  ]
                },"class_reviews": {
                  Row: {
                    "class_id": number,"reviewed_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": number,"reviewed_at"?: string,"user_id": string
                  }
                  Update: {
                    "class_id"?: number,"reviewed_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_reviews_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_reviews_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"classes": {
                  Row: {
                    "class_date": string,"created_at": string,"id": number,"notified_at": string | null,"number": number,"published_at": string | null,"status": string,"summary_images": (string)[],"summary_md": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_date": string,"created_at"?: string,"id"?: never,"notified_at"?: string | null,"number": number,"published_at"?: string | null,"status"?: string,"summary_images"?: (string)[],"summary_md"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "class_date"?: string,"created_at"?: string,"id"?: never,"notified_at"?: string | null,"number"?: number,"published_at"?: string | null,"status"?: string,"summary_images"?: (string)[],"summary_md"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"email_problems": {
                  Row: {
                    "detail": string | null,"email": string,"kind": string,"reported_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "detail"?: string | null,"email": string,"kind": string,"reported_at"?: string,"user_id": string
                  }
                  Update: {
                    "detail"?: string | null,"email"?: string,"kind"?: string,"reported_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_problems_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"homework": {
                  Row: {
                    "class_id": number,"deadline": string | null,"handin_expected": boolean,"id": number,"images": (string)[],"instructions_md": string,"position": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": number,"deadline"?: string | null,"handin_expected"?: boolean,"id"?: never,"images"?: (string)[],"instructions_md"?: string,"position"?: number,"title": string
                  }
                  Update: {
                    "class_id"?: number,"deadline"?: string | null,"handin_expected"?: boolean,"id"?: never,"images"?: (string)[],"instructions_md"?: string,"position"?: number,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "homework_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    }
                  ]
                },"homework_status": {
                  Row: {
                    "done_at": string,"handin_url": string | null,"homework_id": number,"note": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "done_at"?: string,"handin_url"?: string | null,"homework_id": number,"note"?: string | null,"user_id": string
                  }
                  Update: {
                    "done_at"?: string,"handin_url"?: string | null,"homework_id"?: number,"note"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "homework_status_homework_id_fkey"
      columns: ["homework_id"]
isOneToOne: false
      referencedRelation: "homework"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "homework_status_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"login_failures": {
                  Row: {
                    "attempted_at": string,"email_hash": string,"id": number,"ip": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempted_at"?: string,"email_hash": string,"id"?: never,"ip": string
                  }
                  Update: {
                    "attempted_at"?: string,"email_hash"?: string,"id"?: never,"ip"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notifications": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"id": number,"kind": string,"post_id": number | null,"read_at": string | null,"thread_id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"id"?: never,"kind": string,"post_id"?: number | null,"read_at"?: string | null,"thread_id": number,"user_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"id"?: never,"kind"?: string,"post_id"?: number | null,"read_at"?: string | null,"thread_id"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_thread_id_fkey"
      columns: ["thread_id"]
isOneToOne: false
      referencedRelation: "threads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"posts": {
                  Row: {
                    "author_id": string | null,"body_md": string,"created_at": string,"edited_at": string | null,"id": number,"images": (string)[],"quoted": boolean,"reply_to": number | null,"thread_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body_md": string,"created_at"?: string,"edited_at"?: string | null,"id"?: never,"images"?: (string)[],"quoted"?: boolean,"reply_to"?: number | null,"thread_id": number
                  }
                  Update: {
                    "author_id"?: string | null,"body_md"?: string,"created_at"?: string,"edited_at"?: string | null,"id"?: never,"images"?: (string)[],"quoted"?: boolean,"reply_to"?: number | null,"thread_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "posts_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "posts_reply_to_fkey"
      columns: ["reply_to"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "posts_thread_id_fkey"
      columns: ["thread_id"]
isOneToOne: false
      referencedRelation: "threads"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "email_new_classes": boolean,"email_reminders": boolean,"email_replies": boolean,"full_name": string,"id": string,"joined_at": string,"reads_since": string,"reminded_at": string | null,"role": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "email_new_classes"?: boolean,"email_reminders"?: boolean,"email_replies"?: boolean,"full_name": string,"id": string,"joined_at"?: string,"reads_since"?: string,"reminded_at"?: string | null,"role"?: string,"status"?: string
                  }
                  Update: {
                    "email_new_classes"?: boolean,"email_reminders"?: boolean,"email_replies"?: boolean,"full_name"?: string,"id"?: string,"joined_at"?: string,"reads_since"?: string,"reminded_at"?: string | null,"role"?: string,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reactions": {
                  Row: {
                    "created_at": string,"emoji": string,"id": number,"post_id": number | null,"thread_id": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"emoji": string,"id"?: never,"post_id"?: number | null,"thread_id"?: number | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"emoji"?: string,"id"?: never,"post_id"?: number | null,"thread_id"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reactions_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reactions_thread_id_fkey"
      columns: ["thread_id"]
isOneToOne: false
      referencedRelation: "threads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"settings": {
                  Row: {
                    "id": number,"join_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: number,"join_code": string
                  }
                  Update: {
                    "id"?: number,"join_code"?: string
                  }
                  Relationships: [
                    
                  ]
                },"signup_attempts": {
                  Row: {
                    "attempted_at": string,"id": number,"ip": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempted_at"?: string,"id"?: never,"ip": string
                  }
                  Update: {
                    "attempted_at"?: string,"id"?: never,"ip"?: string
                  }
                  Relationships: [
                    
                  ]
                },"thread_reads": {
                  Row: {
                    "last_read_at": string,"thread_id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "last_read_at"?: string,"thread_id": number,"user_id": string
                  }
                  Update: {
                    "last_read_at"?: string,"thread_id"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "thread_reads_thread_id_fkey"
      columns: ["thread_id"]
isOneToOne: false
      referencedRelation: "threads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "thread_reads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"threads": {
                  Row: {
                    "answer_post_id": number | null,"author_id": string | null,"body_md": string,"class_id": number | null,"created_at": string,"edited_at": string | null,"id": number,"images": (string)[],"is_class_thread": boolean,"last_activity_at": string,"pinned": boolean,"title": string,"topic": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_post_id"?: number | null,"author_id"?: string | null,"body_md": string,"class_id"?: number | null,"created_at"?: string,"edited_at"?: string | null,"id"?: never,"images"?: (string)[],"is_class_thread"?: boolean,"last_activity_at"?: string,"pinned"?: boolean,"title": string,"topic"?: string
                  }
                  Update: {
                    "answer_post_id"?: number | null,"author_id"?: string | null,"body_md"?: string,"class_id"?: number | null,"created_at"?: string,"edited_at"?: string | null,"id"?: never,"images"?: (string)[],"is_class_thread"?: boolean,"last_activity_at"?: string,"pinned"?: boolean,"title"?: string,"topic"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "threads_answer_post_id_fkey"
      columns: ["answer_post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "threads_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "threads_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_class_handin_counts":
{ Args: Record<PropertyKey, never>; Returns: {
              "class_id": number,"done": number
            }[]
                           },
"admin_member_counts":
{ Args: Record<PropertyKey, never>; Returns: {
              "done": number,"reviewed": number,"user_id": string
            }[]
                           },
"is_active_member":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"mark_thread_read":
{ Args: { "p_thread": number }; Returns: undefined
                           },
"post_in_thread":
{ Args: { "p_post": number,"p_thread": number }; Returns: boolean
                           },
"reminder_recipients":
{ Args: { "inactive_before": string,"reminded_before": string }; Returns: {
              "email": string,"full_name": string,"id": string,"joined_at": string
            }[]
                           },
"save_class_with_images":
{ Args: { "p_class_date": string,"p_homework": Json,"p_id": number,"p_materials": Json,"p_number": number,"p_status": string,"p_summary_images": (string)[],"p_summary_md": string,"p_title": string }; Returns: number
                           },
"set_thread_answer":
{ Args: { "p_post": number,"p_thread": number }; Returns: undefined
                           },
"thread_activity":
{ Args: Record<PropertyKey, never>; Returns: {
              "is_new": boolean,"thread_id": number,"unread_count": number
            }[]
                           } |
{ Args: { "p_thread_ids": (number)[] }; Returns: {
              "is_new": boolean,"thread_id": number,"unread_count": number
            }[]
                           },
"unused_images":
{ Args: { "p_limit"?: number,"p_older_than"?: string }; Returns: string[]
                           },
"user_emails":
{ Args: { "p_ids": (string)[] }; Returns: {
              "email": string,"id": string
            }[]
                           },
"user_id_by_email":
{ Args: { "p_email": string }; Returns: string
                           },
"valid_image_paths":
{ Args: { "p_owner": string,"p_paths": (string)[] }; Returns: boolean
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
