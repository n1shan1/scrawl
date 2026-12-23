
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "activity": {
                  Row: {
                    "action": string,"actor": string,"created_at": string,"id": number,"owner_id": string,"quote_id": string,"total_cents": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor"?: string,"created_at"?: string,"id"?: never,"owner_id": string,"quote_id": string,"total_cents"?: number | null
                  }
                  Update: {
                    "action"?: string,"actor"?: string,"created_at"?: string,"id"?: never,"owner_id"?: string,"quote_id"?: string,"total_cents"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: false
      referencedRelation: "quote"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_use": {
                  Row: {
                    "cost_micros": number,"created_at": string,"id": number,"owner_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_micros": number,"created_at"?: string,"id"?: never,"owner_id"?: string | null
                  }
                  Update: {
                    "cost_micros"?: number,"created_at"?: string,"id"?: never,"owner_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"customer": {
                  Row: {
                    "address": string,"contact_consent": boolean,"created_at": string,"email": string,"id": string,"name": string,"owner_id": string,"phone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string,"contact_consent"?: boolean,"created_at"?: string,"email"?: string,"id"?: string,"name"?: string,"owner_id": string,"phone"?: string
                  }
                  Update: {
                    "address"?: string,"contact_consent"?: boolean,"created_at"?: string,"email"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"phone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"demo_start": {
                  Row: {
                    "client": string,"created_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client": string,"created_at"?: string
                  }
                  Update: {
                    "client"?: string,"created_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lead": {
                  Row: {
                    "created_at": string,"customer_id": string,"first_reply_at": string | null,"id": string,"owner_id": string,"service": string,"source": string,"status": string,"urgency": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id": string,"first_reply_at"?: string | null,"id"?: string,"owner_id": string,"service"?: string,"source"?: string,"status"?: string,"urgency"?: string
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: string,"first_reply_at"?: string | null,"id"?: string,"owner_id"?: string,"service"?: string,"source"?: string,"status"?: string,"urgency"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customer"
      referencedColumns: ["id"]
    }
                  ]
                },"price_item": {
                  Row: {
                    "active": boolean,"category": string,"created_at": string,"id": string,"name": string,"owner_id": string,"unit": string,"unit_price_cents": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"category": string,"created_at"?: string,"id"?: string,"name": string,"owner_id"?: string,"unit": string,"unit_price_cents": number
                  }
                  Update: {
                    "active"?: boolean,"category"?: string,"created_at"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"unit"?: string,"unit_price_cents"?: number
                  }
                  Relationships: [
                    
                  ]
                },"quote": {
                  Row: {
                    "approved_at": string | null,"assumptions": string,"created_at": string,"id": string,"lead_id": string,"notes": string,"number": number,"owner_id": string,"questions": (string)[],"scope": string,"status": string,"subtotal_cents": number,"tax_bp": number,"tax_cents": number,"total_cents": number,"updated_at": string,"valid_until": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"assumptions"?: string,"created_at"?: string,"id"?: string,"lead_id": string,"notes"?: string,"number": number,"owner_id": string,"questions"?: (string)[],"scope"?: string,"status"?: string,"subtotal_cents"?: number,"tax_bp"?: number,"tax_cents"?: number,"total_cents"?: number,"updated_at"?: string,"valid_until": string,"version"?: number
                  }
                  Update: {
                    "approved_at"?: string | null,"assumptions"?: string,"created_at"?: string,"id"?: string,"lead_id"?: string,"notes"?: string,"number"?: number,"owner_id"?: string,"questions"?: (string)[],"scope"?: string,"status"?: string,"subtotal_cents"?: number,"tax_bp"?: number,"tax_cents"?: number,"total_cents"?: number,"updated_at"?: string,"valid_until"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quote_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: true
      referencedRelation: "lead"
      referencedColumns: ["id"]
    }
                  ]
                },"quote_line": {
                  Row: {
                    "description": string,"id": string,"note": string,"owner_id": string,"photo_id": string | null,"position": number,"price_item_id": string | null,"quantity": number | null,"quote_id": string,"reason": string,"seen": string,"source": string,"total_cents": number | null,"unit": string,"unit_price_cents": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "description": string,"id"?: string,"note"?: string,"owner_id": string,"photo_id"?: string | null,"position": number,"price_item_id"?: string | null,"quantity"?: number | null,"quote_id": string,"reason"?: string,"seen"?: string,"source"?: string,"total_cents"?: never,"unit": string,"unit_price_cents"?: number | null
                  }
                  Update: {
                    "description"?: string,"id"?: string,"note"?: string,"owner_id"?: string,"photo_id"?: string | null,"position"?: number,"price_item_id"?: string | null,"quantity"?: number | null,"quote_id"?: string,"reason"?: string,"seen"?: string,"source"?: string,"total_cents"?: never,"unit"?: string,"unit_price_cents"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "quote_line_photo_id_fkey"
      columns: ["photo_id"]
isOneToOne: false
      referencedRelation: "quote_photo"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quote_line_price_item_id_fkey"
      columns: ["price_item_id"]
isOneToOne: false
      referencedRelation: "price_item"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quote_line_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: false
      referencedRelation: "quote"
      referencedColumns: ["id"]
    }
                  ]
                },"quote_photo": {
                  Row: {
                    "assumed": (string)[],"created_at": string,"height": number,"id": string,"number": number,"owner_id": string,"quote_id": string,"seen": (string)[],"size": number,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "assumed"?: (string)[],"created_at"?: string,"height": number,"id"?: string,"number": number,"owner_id": string,"quote_id": string,"seen"?: (string)[],"size": number,"width": number
                  }
                  Update: {
                    "assumed"?: (string)[],"created_at"?: string,"height"?: number,"id"?: string,"number"?: number,"owner_id"?: string,"quote_id"?: string,"seen"?: (string)[],"size"?: number,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quote_photo_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: false
      referencedRelation: "quote"
      referencedColumns: ["id"]
    }
                  ]
                },"quote_photo_file": {
                  Row: {
                    "bytes": string,"photo_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bytes": string,"photo_id": string
                  }
                  Update: {
                    "bytes"?: string,"photo_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quote_photo_file_photo_id_fkey"
      columns: ["photo_id"]
isOneToOne: true
      referencedRelation: "quote_photo"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_demo_quotes":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"add_photo":
{ Args: { "p_bytes": string,"p_height": number,"p_quote": string,"p_width": number }; Returns: {
              "id": string,"number": number
            }[]
                           },
"allow_demo_start":
{ Args: { "p_client": string,"p_limit": number }; Returns: boolean
                           },
"approve_quote":
{ Args: { "p_id": string,"p_total": number,"p_version": number }; Returns: undefined
                           },
"begin_ai_use":
{ Args: { "p_day_limit": number,"p_month_cap": number,"p_owner": string,"p_owner_limit": number,"p_reserve": number }; Returns: {
              "id": number,"refused": string
            }[]
                           },
"business_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"clear_old_demos":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"create_quote":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"delete_photo":
{ Args: { "p_id": string }; Returns: undefined
                           },
"delete_quote":
{ Args: { "p_id": string }; Returns: undefined
                           },
"finish_ai_use":
{ Args: { "p_cost": number,"p_id": number }; Returns: undefined
                           },
"lock_draft":
{ Args: { "p_id": string,"p_version": number }; Returns: {
              "approved_at": string | null,
"assumptions": string,
"created_at": string,
"id": string,
"lead_id": string,
"notes": string,
"number": number,
"owner_id": string,
"questions": (string)[],
"scope": string,
"status": string,
"subtotal_cents": number,
"tax_bp": number,
"tax_cents": number,
"total_cents": number,
"updated_at": string,
"valid_until": string,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "quote"
        isOneToOne: true
        isSetofReturn: false
      } },
"recalculate":
{ Args: { "p_quote": string }; Returns: undefined
                           },
"reopen_quote":
{ Args: { "p_id": string }; Returns: undefined
                           },
"reset_demo":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"save_quote":
{ Args: { "p": Json,"p_id": string,"p_version": number }; Returns: number
                           },
"start_demo":
{ Args: Record<PropertyKey, never>; Returns: undefined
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
