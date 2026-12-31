export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      activity_log: {
        Row: {
          action: string;
          created_at: string;
          details: string | null;
          id: string;
          record_id: string | null;
          table_name: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          created_at?: string;
          details?: string | null;
          id?: string;
          record_id?: string | null;
          table_name: string;
          user_id?: string | null;
        };
        Update: {
          action?: string;
          created_at?: string;
          details?: string | null;
          id?: string;
          record_id?: string | null;
          table_name?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "activity_log_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      advance_cash_additions: {
        Row: {
          amount: number;
          created_at: string;
          created_by: string;
          date: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          created_by?: string;
          date: string;
          id?: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          created_by?: string;
          date?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "advance_cash_additions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      salary_attendance: {
        Row: {
          date: string;
          note: string;
          present: number | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          date: string;
          note?: string;
          present?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          date?: string;
          note?: string;
          present?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      salary_entries: {
        Row: {
          amount: number;
          date: string;
          id: string;
          slot: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount?: number;
          date: string;
          id?: string;
          slot: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          amount?: number;
          date?: string;
          id?: string;
          slot?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      salary_staff: {
        Row: {
          name: string;
          slot: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          name?: string;
          slot: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          name?: string;
          slot?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      advance_day_entries: {
        Row: {
          amount: number;
          date: string;
          field: string;
          id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount?: number;
          date: string;
          field: string;
          id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          amount?: number;
          date?: string;
          field?: string;
          id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      advance_entries: {
        Row: {
          amount: number;
          date: string;
          field: string;
          id: string;
          party: string | null;
          supplier: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount?: number;
          date: string;
          field: string;
          id?: string;
          party?: string | null;
          supplier: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          amount?: number;
          date?: string;
          field?: string;
          id?: string;
          party?: string | null;
          supplier?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      bootstrap_state: {
        Row: {
          claimed: boolean;
          completed: boolean;
          id: boolean;
        };
        ComputedFields: never;
        Insert: {
          claimed?: boolean;
          completed?: boolean;
          id?: boolean;
        };
        Update: {
          claimed?: boolean;
          completed?: boolean;
          id?: boolean;
        };
        Relationships: [];
      };
      buyer_nonrefundable: {
        Row: {
          amount: number;
          buyer_id: string;
          date: string;
          id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount?: number;
          buyer_id: string;
          date: string;
          id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          amount?: number;
          buyer_id?: string;
          date?: string;
          id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "buyer_nonrefundable_buyer_id_fkey";
            columns: ["buyer_id"];
            isOneToOne: false;
            referencedRelation: "buyers";
            referencedColumns: ["id"];
          },
        ];
      };
      buyer_dag_edits: {
        Row: {
          amount: number;
          buyer_id: string;
          date: string;
          id: string;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          buyer_id: string;
          date: string;
          id?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Update: {
          amount?: number;
          buyer_id?: string;
          date?: string;
          id?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "buyer_dag_edits_buyer_id_fkey";
            columns: ["buyer_id"];
            isOneToOne: false;
            referencedRelation: "buyers";
            referencedColumns: ["id"];
          },
        ];
      };
      buyer_old_dues: {
        Row: {
          amount: number;
          buyer_id: string;
          created_at: string;
          created_by: string;
          date: string;
          id: string;
          note: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          buyer_id: string;
          created_at?: string;
          created_by?: string;
          date: string;
          id?: string;
          note?: string;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          buyer_id?: string;
          created_at?: string;
          created_by?: string;
          date?: string;
          id?: string;
          note?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "buyer_old_dues_buyer_id_fkey";
            columns: ["buyer_id"];
            isOneToOne: false;
            referencedRelation: "buyers";
            referencedColumns: ["id"];
          },
        ];
      };
      buyer_payments: {
        Row: {
          amount: number;
          buyer_id: string;
          chalan_id: string | null;
          created_at: string;
          created_by: string;
          date: string;
          for_date: string | null;
          id: string;
          note: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          buyer_id: string;
          chalan_id?: string | null;
          created_at?: string;
          created_by?: string;
          date: string;
          for_date?: string | null;
          id?: string;
          note?: string;
        };
        Update: {
          amount?: number;
          buyer_id?: string;
          chalan_id?: string | null;
          created_at?: string;
          created_by?: string;
          date?: string;
          for_date?: string | null;
          id?: string;
          note?: string;
        };
        Relationships: [
          {
            foreignKeyName: "buyer_payments_buyer_id_fkey";
            columns: ["buyer_id"];
            isOneToOne: false;
            referencedRelation: "buyers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "buyer_payments_chalan_id_fkey";
            columns: ["chalan_id"];
            isOneToOne: false;
            referencedRelation: "chalans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "buyer_payments_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      buyers: {
        Row: {
          active: boolean;
          address: string;
          created_at: string;
          created_by: string;
          hidden_at: string | null;
          hidden_by: string | null;
          id: string;
          name: string;
          phone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          address?: string;
          created_at?: string;
          created_by?: string;
          hidden_at?: string | null;
          hidden_by?: string | null;
          id?: string;
          name: string;
          phone?: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          address?: string;
          created_at?: string;
          created_by?: string;
          hidden_at?: string | null;
          hidden_by?: string | null;
          id?: string;
          name?: string;
          phone?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "buyers_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      chalans: {
        Row: {
          address: string;
          advance: number;
          association: number;
          commission: number;
          commission_rate: number;
          created_at: string;
          created_by: string;
          date: string;
          deleted: boolean;
          expenses: number;
          extra: number;
          gross: number;
          id: string;
          items: NonNullable<Json>;
          labor: number;
          labor_override: number | null;
          net: number;
          number: number | null;
          phone: string;
          supplier_name: string;
          tax: number;
          tax_override: number | null;
          updated_at: string;
          weight: number;
        };
        ComputedFields: never;
        Insert: {
          address?: string;
          advance?: number;
          association?: number;
          commission?: number;
          commission_rate?: number;
          created_at?: string;
          created_by?: string;
          date: string;
          deleted?: boolean;
          expenses?: number;
          extra?: number;
          gross?: number;
          id?: string;
          items: NonNullable<Json>;
          labor?: number;
          labor_override?: number | null;
          net?: number;
          number?: number | null;
          phone?: string;
          supplier_name: string;
          tax?: number;
          tax_override?: number | null;
          updated_at?: string;
          weight?: number;
        };
        Update: {
          address?: string;
          advance?: number;
          association?: number;
          commission?: number;
          commission_rate?: number;
          created_at?: string;
          created_by?: string;
          date?: string;
          deleted?: boolean;
          expenses?: number;
          extra?: number;
          gross?: number;
          id?: string;
          items?: NonNullable<Json>;
          labor?: number;
          labor_override?: number | null;
          net?: number;
          number?: number | null;
          phone?: string;
          supplier_name?: string;
          tax?: number;
          tax_override?: number | null;
          updated_at?: string;
          weight?: number;
        };
        Relationships: [
          {
            foreignKeyName: "chalans_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      saved_suppliers: {
        Row: { address: string; key: string; name: string; phone: string; saved_at: string };
        ComputedFields: never;
        Insert: { address?: string; key: string; name: string; phone?: string; saved_at?: string };
        Update: { address?: string; key?: string; name?: string; phone?: string; saved_at?: string };
        Relationships: [];
      };
      hidden_suppliers: {
        Row: {
          hidden_at: string;
          hidden_by: string | null;
          key: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          hidden_at?: string;
          hidden_by?: string | null;
          key: string;
          name: string;
        };
        Update: {
          hidden_at?: string;
          hidden_by?: string | null;
          key?: string;
          name?: string;
        };
        Relationships: [];
      };
      daily_expenses: {
        Row: {
          amount: number;
          date: string;
          field: string;
          id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount?: number;
          date: string;
          field: string;
          id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          amount?: number;
          date?: string;
          field?: string;
          id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          active: boolean;
          created_at: string;
          id: string;
          name: string;
          phone: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          id: string;
          name: string;
          phone: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          id?: string;
          name?: string;
          phone?: string;
        };
        Relationships: [];
      };
      user_permissions: {
        Row: {
          can_create: boolean;
          can_delete: boolean;
          can_edit: boolean;
          can_view: boolean;
          id: string;
          module: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          can_create?: boolean;
          can_delete?: boolean;
          can_edit?: boolean;
          can_view?: boolean;
          id?: string;
          module: string;
          user_id: string;
        };
        Update: {
          can_create?: boolean;
          can_delete?: boolean;
          can_edit?: boolean;
          can_view?: boolean;
          id?: string;
          module?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_permissions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      assign_chalan_number: { Args: { _id: string }; Returns: number };
      advance_ledger: {
        Args: { _from: string; _to: string };
        Returns: {
          id: string;
          date: string;
          field: string;
          name: string;
          address: string;
          amount: number;
        }[];
      };
      advance_name_suggestions: {
        Args: { _date: string };
        Returns: { name: string; balance: number }[];
      };
      chalan_cash_total: { Args: { _date: string }; Returns: number };
      claim_bootstrap: { Args: Record<PropertyKey, never>; Returns: boolean };
      dag_entries: {
        Args: { _until: string };
        Returns: {
          buyer_id: string;
          charge: number;
          entry_date: string;
          paid: number;
        }[];
      };
      dag_lines: {
        Args: { _buyer: string; _from: string; _to: string };
        Returns: {
          chalan_id: string;
          date: string;
          exact: number;
          fish: string;
          number: number;
          rate: number;
          supplier_name: string;
          weight: number;
        }[];
      };
      get_chalan_cash: {
        Args: { _id: string };
        Returns: {
          amount: number;
          buyer_id: string;
          name: string;
          payment_date: string;
        }[];
      };
      has_module_permission: {
        Args: { _action: string; _module: string };
        Returns: boolean;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_active_user: { Args: { _user_id: string }; Returns: boolean };
      manager_cash_addition_total: { Args: { _date: string }; Returns: number };
      hide_buyer: {
        Args: { _id: string };
        Returns: undefined;
      };
      update_saved_supplier: {
        Args: { _old: string; _name: string; _address: string; _phone: string };
        Returns: boolean;
      };
      hide_supplier: {
        Args: { _name: string };
        Returns: undefined;
      };
      merge_buyers: {
        Args: { _drop: string; _keep: string };
        Returns: undefined;
      };
      next_chalan_number: { Args: Record<PropertyKey, never>; Returns: number };
      normalize_buyer_name: { Args: { _name: string }; Returns: string };
      owner_dashboard_advance_summary: {
        Args: Record<PropertyKey, never>;
        Returns: {
          advance_expenses: number;
          advance_income: number;
          today_advance_expenses: number;
          today_advance_income: number;
        }[];
      };
      owner_dashboard_summary: {
        Args: Record<PropertyKey, never>;
        Returns: {
          chalan_count: number;
          chalan_expenses: number;
          manual_expenses: number;
          today_chalan_expenses: number;
          today_income: number;
          today_manual_expenses: number;
          total_income: number;
          total_weight: number;
        }[];
      };
      rewrite_buyer_name: {
        Args: { _new: string; _old: string };
        Returns: undefined;
      };
      save_chalan_cash: {
        Args: { _amount: number; _buyer: string; _id: string };
        Returns: undefined;
      };
    };
    Enums: {
      app_role: "admin" | "staff";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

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
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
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
  public: {
    Enums: {
      app_role: ["admin", "staff"],
    },
  },
} as const;
