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
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      acoes_reversiveis: {
        Row: {
          created_at: string
          descricao: string
          desfeita: boolean
          desfeita_em: string | null
          desfeita_por: string | null
          empresa_id: string | null
          entidade_principal_id: string | null
          entidade_principal_tipo: string | null
          estado_anterior: NonNullable<Json>
          estado_novo: NonNullable<Json>
          id: string
          tipo: string
          updated_at: string
          user_email: string | null
          user_id: string | null
          user_nome: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao: string
          desfeita?: boolean
          desfeita_em?: string | null
          desfeita_por?: string | null
          empresa_id?: string | null
          entidade_principal_id?: string | null
          entidade_principal_tipo?: string | null
          estado_anterior?: NonNullable<Json>
          estado_novo?: NonNullable<Json>
          id?: string
          tipo: string
          updated_at?: string
          user_email?: string | null
          user_id?: string | null
          user_nome?: string | null
        }
        Update: {
          created_at?: string
          descricao?: string
          desfeita?: boolean
          desfeita_em?: string | null
          desfeita_por?: string | null
          empresa_id?: string | null
          entidade_principal_id?: string | null
          entidade_principal_tipo?: string | null
          estado_anterior?: NonNullable<Json>
          estado_novo?: NonNullable<Json>
          id?: string
          tipo?: string
          updated_at?: string
          user_email?: string | null
          user_id?: string | null
          user_nome?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "acoes_reversiveis_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      aprovadores_fluxo: {
        Row: {
          ativo: boolean
          created_at: string
          empresa_id: string | null
          fluxo_permissao: string
          id: string
          nome: string
          telefone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          empresa_id?: string | null
          fluxo_permissao: string
          id?: string
          nome: string
          telefone: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          empresa_id?: string | null
          fluxo_permissao?: string
          id?: string
          nome?: string
          telefone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aprovadores_fluxo_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      atividades_sistema: {
        Row: {
          created_at: string
          descricao: string
          empresa_id: string | null
          entidade_id: string | null
          entidade_tipo: string | null
          id: string
          metadados: Json | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao: string
          empresa_id?: string | null
          entidade_id?: string | null
          entidade_tipo?: string | null
          id?: string
          metadados?: Json | null
          tipo: string
        }
        Update: {
          created_at?: string
          descricao?: string
          empresa_id?: string | null
          entidade_id?: string | null
          entidade_tipo?: string | null
          id?: string
          metadados?: Json | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "atividades_sistema_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      categorias_financeiras: {
        Row: {
          categoria_mae_id: string | null
          classificacao: string | null
          codigo: string
          cor: string | null
          created_at: string
          empresa_id: string | null
          id: string
          nome: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          categoria_mae_id?: string | null
          classificacao?: string | null
          codigo: string
          cor?: string | null
          created_at?: string
          empresa_id?: string | null
          id?: string
          nome: string
          tipo: string
          updated_at?: string
        }
        Update: {
          categoria_mae_id?: string | null
          classificacao?: string | null
          codigo?: string
          cor?: string | null
          created_at?: string
          empresa_id?: string | null
          id?: string
          nome?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categorias_financeiras_categoria_mae_id_fkey"
            columns: ["categoria_mae_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categorias_financeiras_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      clientes: {
        Row: {
          cep: string | null
          cidade: string | null
          cnpj_cpf: string | null
          condicoes_pagamento: string | null
          created_at: string
          email: string | null
          emails_adicionais: string[] | null
          empresa_id: string | null
          endereco: string | null
          estado: string | null
          id: string
          inscricao_estadual: string | null
          inscricao_municipal: string | null
          nome: string
          observacoes: string | null
          tax_exempt: boolean
          telefone: string | null
          tipo_identificacao: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cep?: string | null
          cidade?: string | null
          cnpj_cpf?: string | null
          condicoes_pagamento?: string | null
          created_at?: string
          email?: string | null
          emails_adicionais?: string[] | null
          empresa_id?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          nome: string
          observacoes?: string | null
          tax_exempt?: boolean
          telefone?: string | null
          tipo_identificacao?: string | null
          updated_at?: string
        }
        Update: {
          cep?: string | null
          cidade?: string | null
          cnpj_cpf?: string | null
          condicoes_pagamento?: string | null
          created_at?: string
          email?: string | null
          emails_adicionais?: string[] | null
          empresa_id?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          nome?: string
          observacoes?: string | null
          tax_exempt?: boolean
          telefone?: string | null
          tipo_identificacao?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clientes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      clientes_marketing: {
        Row: {
          created_at: string
          data_acesso: string
          empresa: string
          empresa_id: string | null
          id: string
          ip_acesso: string | null
          nome: string
          numero_ordem: string
          ordem_servico_id: string
          telefone: string
          updated_at: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_acesso?: string
          empresa: string
          empresa_id?: string | null
          id?: string
          ip_acesso?: string | null
          nome: string
          numero_ordem: string
          ordem_servico_id: string
          telefone: string
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          data_acesso?: string
          empresa?: string
          empresa_id?: string | null
          id?: string
          ip_acesso?: string | null
          nome?: string
          numero_ordem?: string
          ordem_servico_id?: string
          telefone?: string
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clientes_marketing_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clientes_marketing_ordem_servico_id_fkey"
            columns: ["ordem_servico_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      compras: {
        Row: {
          created_at: string
          data_compra: string | null
          data_cotacao: string | null
          empresa_id: string | null
          fornecedor: string | null
          id: string
          numero_pedido: string | null
          observacoes: string | null
          ordem_servico_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_compra?: string | null
          data_cotacao?: string | null
          empresa_id?: string | null
          fornecedor?: string | null
          id?: string
          numero_pedido?: string | null
          observacoes?: string | null
          ordem_servico_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data_compra?: string | null
          data_cotacao?: string | null
          empresa_id?: string | null
          fornecedor?: string | null
          id?: string
          numero_pedido?: string | null
          observacoes?: string | null
          ordem_servico_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "compras_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compras_ordem_servico_id_fkey"
            columns: ["ordem_servico_id"]
            isOneToOne: true
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      configuracoes_sistema: {
        Row: {
          chave: string
          created_at: string
          empresa_id: string | null
          id: string
          updated_at: string
          valor: string | null
        }
        ComputedFields: never
        Insert: {
          chave: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          updated_at?: string
          valor?: string | null
        }
        Update: {
          chave?: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          updated_at?: string
          valor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "configuracoes_sistema_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      contas_bancarias: {
        Row: {
          agencia: string | null
          ativo: boolean
          banco: string | null
          conta: string | null
          created_at: string
          empresa_id: string | null
          id: string
          nome: string
          saldo_inicial: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agencia?: string | null
          ativo?: boolean
          banco?: string | null
          conta?: string | null
          created_at?: string
          empresa_id?: string | null
          id?: string
          nome: string
          saldo_inicial?: number
          updated_at?: string
        }
        Update: {
          agencia?: string | null
          ativo?: boolean
          banco?: string | null
          conta?: string | null
          created_at?: string
          empresa_id?: string | null
          id?: string
          nome?: string
          saldo_inicial?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contas_bancarias_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      contas_receber: {
        Row: {
          cliente_nome: string
          created_at: string
          data_emissao: string
          data_pagamento: string | null
          data_vencimento: string
          empresa_id: string | null
          forma_pagamento: string
          id: string
          numero_nf: string
          observacoes: string | null
          orcamento_id: string | null
          status: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          cliente_nome: string
          created_at?: string
          data_emissao?: string
          data_pagamento?: string | null
          data_vencimento: string
          empresa_id?: string | null
          forma_pagamento: string
          id?: string
          numero_nf: string
          observacoes?: string | null
          orcamento_id?: string | null
          status?: string
          updated_at?: string
          valor: number
        }
        Update: {
          cliente_nome?: string
          created_at?: string
          data_emissao?: string
          data_pagamento?: string | null
          data_vencimento?: string
          empresa_id?: string | null
          forma_pagamento?: string
          id?: string
          numero_nf?: string
          observacoes?: string | null
          orcamento_id?: string | null
          status?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "contas_receber_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contas_receber_orcamento_id_fkey"
            columns: ["orcamento_id"]
            isOneToOne: false
            referencedRelation: "orcamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      convites_empresa: {
        Row: {
          created_at: string
          created_by: string
          email: string | null
          empresa_id: string
          expires_at: string
          id: string
          permissoes: Json | null
          role: Database["public"]["Enums"]["app_role"]
          token: string
          used: boolean
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          email?: string | null
          empresa_id: string
          expires_at?: string
          id?: string
          permissoes?: Json | null
          role?: Database["public"]["Enums"]["app_role"]
          token?: string
          used?: boolean
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          email?: string | null
          empresa_id?: string
          expires_at?: string
          id?: string
          permissoes?: Json | null
          role?: Database["public"]["Enums"]["app_role"]
          token?: string
          used?: boolean
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "convites_empresa_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      cotacao_fornecedores: {
        Row: {
          cotacao_id: string
          created_at: string
          enviado_em: string | null
          fornecedor_email: string | null
          fornecedor_id: string | null
          fornecedor_nome: string
          fornecedor_whatsapp: string | null
          id: string
          observacao_resposta: string | null
          prazo_pagamento_dias: number | null
          respondido_em: string | null
          token_publico: string
          valor_total_manual: number | null
        }
        ComputedFields: never
        Insert: {
          cotacao_id: string
          created_at?: string
          enviado_em?: string | null
          fornecedor_email?: string | null
          fornecedor_id?: string | null
          fornecedor_nome: string
          fornecedor_whatsapp?: string | null
          id?: string
          observacao_resposta?: string | null
          prazo_pagamento_dias?: number | null
          respondido_em?: string | null
          token_publico?: string
          valor_total_manual?: number | null
        }
        Update: {
          cotacao_id?: string
          created_at?: string
          enviado_em?: string | null
          fornecedor_email?: string | null
          fornecedor_id?: string | null
          fornecedor_nome?: string
          fornecedor_whatsapp?: string | null
          id?: string
          observacao_resposta?: string | null
          prazo_pagamento_dias?: number | null
          respondido_em?: string | null
          token_publico?: string
          valor_total_manual?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cotacao_fornecedores_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "cotacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotacao_fornecedores_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
        ]
      }
      cotacao_itens: {
        Row: {
          cotacao_id: string
          created_at: string
          descricao: string
          id: string
          observacao: string | null
          ordem_servico_id: string | null
          quantidade: number
          tipo: string
          unidade: string | null
        }
        ComputedFields: never
        Insert: {
          cotacao_id: string
          created_at?: string
          descricao: string
          id?: string
          observacao?: string | null
          ordem_servico_id?: string | null
          quantidade?: number
          tipo?: string
          unidade?: string | null
        }
        Update: {
          cotacao_id?: string
          created_at?: string
          descricao?: string
          id?: string
          observacao?: string | null
          ordem_servico_id?: string | null
          quantidade?: number
          tipo?: string
          unidade?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cotacao_itens_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "cotacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotacao_itens_ordem_servico_id_fkey"
            columns: ["ordem_servico_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      cotacao_propostas: {
        Row: {
          cotacao_fornecedor_id: string
          cotacao_item_id: string
          created_at: string
          descricao_alternativa: string | null
          id: string
          observacao: string | null
          prazo_entrega_dias: number | null
          preco_unitario: number | null
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cotacao_fornecedor_id: string
          cotacao_item_id: string
          created_at?: string
          descricao_alternativa?: string | null
          id?: string
          observacao?: string | null
          prazo_entrega_dias?: number | null
          preco_unitario?: number | null
          tipo?: string
          updated_at?: string
        }
        Update: {
          cotacao_fornecedor_id?: string
          cotacao_item_id?: string
          created_at?: string
          descricao_alternativa?: string | null
          id?: string
          observacao?: string | null
          prazo_entrega_dias?: number | null
          preco_unitario?: number | null
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cotacao_propostas_cotacao_fornecedor_id_fkey"
            columns: ["cotacao_fornecedor_id"]
            isOneToOne: false
            referencedRelation: "cotacao_fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotacao_propostas_cotacao_item_id_fkey"
            columns: ["cotacao_item_id"]
            isOneToOne: false
            referencedRelation: "cotacao_itens"
            referencedColumns: ["id"]
          },
        ]
      }
      cotacoes: {
        Row: {
          created_at: string
          criado_por: string | null
          empresa_id: string
          id: string
          numero: string
          observacoes: string | null
          prazo_resposta: string | null
          status: string
          updated_at: string
          vencedor_fornecedor_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado_por?: string | null
          empresa_id: string
          id?: string
          numero: string
          observacoes?: string | null
          prazo_resposta?: string | null
          status?: string
          updated_at?: string
          vencedor_fornecedor_id?: string | null
        }
        Update: {
          created_at?: string
          criado_por?: string | null
          empresa_id?: string
          id?: string
          numero?: string
          observacoes?: string | null
          prazo_resposta?: string | null
          status?: string
          updated_at?: string
          vencedor_fornecedor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cotacoes_vencedor_fornecedor_id_fkey"
            columns: ["vencedor_fornecedor_id"]
            isOneToOne: false
            referencedRelation: "cotacao_fornecedores"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_portal_access: {
        Row: {
          ativo: boolean
          cliente_id: string
          created_at: string
          email: string
          empresa_id: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          cliente_id: string
          created_at?: string
          email: string
          empresa_id: string
          id?: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cliente_id?: string
          created_at?: string
          email?: string
          empresa_id?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_portal_access_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_portal_access_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_portal_comments: {
        Row: {
          author_email: string
          body: string
          cliente_id: string
          created_at: string
          empresa_id: string
          from_staff: boolean
          id: string
          notified: boolean
          ordem_servico_id: string
        }
        ComputedFields: never
        Insert: {
          author_email: string
          body: string
          cliente_id: string
          created_at?: string
          empresa_id: string
          from_staff?: boolean
          id?: string
          notified?: boolean
          ordem_servico_id: string
        }
        Update: {
          author_email?: string
          body?: string
          cliente_id?: string
          created_at?: string
          empresa_id?: string
          from_staff?: boolean
          id?: string
          notified?: boolean
          ordem_servico_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_portal_comments_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_portal_comments_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_portal_comments_ordem_servico_id_fkey"
            columns: ["ordem_servico_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_portal_links: {
        Row: {
          cliente_id: string
          created_at: string
          created_by: string | null
          empresa_id: string
          id: string
          last_sent_at: string | null
          last_sent_to: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cliente_id: string
          created_at?: string
          created_by?: string | null
          empresa_id: string
          id?: string
          last_sent_at?: string | null
          last_sent_to?: string | null
          updated_at?: string
        }
        Update: {
          cliente_id?: string
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          id?: string
          last_sent_at?: string | null
          last_sent_to?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_portal_links_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_portal_links_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_portal_logins: {
        Row: {
          cliente_id: string
          created_at: string
          email: string
          empresa_id: string
          id: string
          notified: boolean
        }
        ComputedFields: never
        Insert: {
          cliente_id: string
          created_at?: string
          email: string
          empresa_id: string
          id?: string
          notified?: boolean
        }
        Update: {
          cliente_id?: string
          created_at?: string
          email?: string
          empresa_id?: string
          id?: string
          notified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "customer_portal_logins_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_portal_logins_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_portal_tokens: {
        Row: {
          consumed_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          kind: string
          token_hash: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          kind: string
          token_hash: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          kind?: string
          token_hash?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      delivery_signature_links: {
        Row: {
          consumed_at: string | null
          created_at: string
          created_by: string | null
          empresa_id: string
          expires_at: string
          id: string
          orcamento_id: string | null
          ordem_id: string | null
          recipient_email: string
          signer_name: string | null
          signer_phone: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id: string
          expires_at: string
          id?: string
          orcamento_id?: string | null
          ordem_id?: string | null
          recipient_email: string
          signer_name?: string | null
          signer_phone?: string | null
          token_hash: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          expires_at?: string
          id?: string
          orcamento_id?: string | null
          ordem_id?: string | null
          recipient_email?: string
          signer_name?: string | null
          signer_phone?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_signature_links_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_signature_links_orcamento_id_fkey"
            columns: ["orcamento_id"]
            isOneToOne: false
            referencedRelation: "orcamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_signature_links_ordem_id_fkey"
            columns: ["ordem_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      documentos_ordem: {
        Row: {
          arquivo_url: string
          created_at: string | null
          empresa_id: string | null
          id: string
          nome_arquivo: string
          ordem_servico_id: string | null
          tamanho_bytes: number | null
          tipo_arquivo: string
        }
        ComputedFields: never
        Insert: {
          arquivo_url: string
          created_at?: string | null
          empresa_id?: string | null
          id?: string
          nome_arquivo: string
          ordem_servico_id?: string | null
          tamanho_bytes?: number | null
          tipo_arquivo: string
        }
        Update: {
          arquivo_url?: string
          created_at?: string | null
          empresa_id?: string | null
          id?: string
          nome_arquivo?: string
          ordem_servico_id?: string | null
          tamanho_bytes?: number | null
          tipo_arquivo?: string
        }
        Relationships: [
          {
            foreignKeyName: "documentos_ordem_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_ordem_ordem_servico_id_fkey"
            columns: ["ordem_servico_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      empresas: {
        Row: {
          ativo: boolean | null
          cep: string | null
          cidade: string | null
          cnpj: string | null
          configuracoes: Json | null
          created_at: string | null
          email: string | null
          endereco: string | null
          estado: string | null
          id: string
          logo_url: string | null
          nome: string
          razao_social: string | null
          telefone: string | null
          tipo_identificacao: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          cep?: string | null
          cidade?: string | null
          cnpj?: string | null
          configuracoes?: Json | null
          created_at?: string | null
          email?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          logo_url?: string | null
          nome: string
          razao_social?: string | null
          telefone?: string | null
          tipo_identificacao?: string | null
          updated_at?: string | null
        }
        Update: {
          ativo?: boolean | null
          cep?: string | null
          cidade?: string | null
          cnpj?: string | null
          configuracoes?: Json | null
          created_at?: string | null
          email?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          logo_url?: string | null
          nome?: string
          razao_social?: string | null
          telefone?: string | null
          tipo_identificacao?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      empresas_nfe: {
        Row: {
          cnpj: string
          created_at: string
          empresa_id: string | null
          id: string
          razao_social: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cnpj: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          razao_social: string
          updated_at?: string
        }
        Update: {
          cnpj?: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          razao_social?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "empresas_nfe_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      extrato_transacoes: {
        Row: {
          categoria_id: string | null
          categoria_origem: string | null
          chave: string
          conciliado_em: string | null
          conciliado_por: string | null
          conta_bancaria: string
          created_at: string
          data: string
          descricao: string
          empresa_id: string
          fornecedor_cliente: string | null
          id: string
          lancamento_id: string | null
          origem: string
          status: string
          tipo: string
          transferencia: boolean
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria_id?: string | null
          categoria_origem?: string | null
          chave: string
          conciliado_em?: string | null
          conciliado_por?: string | null
          conta_bancaria: string
          created_at?: string
          data: string
          descricao: string
          empresa_id: string
          fornecedor_cliente?: string | null
          id?: string
          lancamento_id?: string | null
          origem: string
          status?: string
          tipo: string
          transferencia?: boolean
          updated_at?: string
          valor: number
        }
        Update: {
          categoria_id?: string | null
          categoria_origem?: string | null
          chave?: string
          conciliado_em?: string | null
          conciliado_por?: string | null
          conta_bancaria?: string
          created_at?: string
          data?: string
          descricao?: string
          empresa_id?: string
          fornecedor_cliente?: string | null
          id?: string
          lancamento_id?: string | null
          origem?: string
          status?: string
          tipo?: string
          transferencia?: boolean
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "extrato_transacoes_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_transacoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_transacoes_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "lancamentos_financeiros"
            referencedColumns: ["id"]
          },
        ]
      }
      follow_up_media: {
        Row: {
          created_at: string
          empresa_id: string
          id: string
          nome_arquivo: string | null
          storage_path: string
          tipo: string
          update_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          empresa_id: string
          id?: string
          nome_arquivo?: string | null
          storage_path: string
          tipo: string
          update_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          id?: string
          nome_arquivo?: string | null
          storage_path?: string
          tipo?: string
          update_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follow_up_media_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_up_media_update_id_fkey"
            columns: ["update_id"]
            isOneToOne: false
            referencedRelation: "follow_up_updates"
            referencedColumns: ["id"]
          },
        ]
      }
      follow_up_notifications: {
        Row: {
          created_at: string
          destinatarios: string[]
          empresa_id: string
          erro: string | null
          follow_up_id: string
          id: string
          sending_started_at: string | null
          sent_at: string | null
          status: string
          tentativas: number
          tipo: string
          update_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destinatarios?: string[]
          empresa_id: string
          erro?: string | null
          follow_up_id: string
          id?: string
          sending_started_at?: string | null
          sent_at?: string | null
          status?: string
          tentativas?: number
          tipo: string
          update_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          destinatarios?: string[]
          empresa_id?: string
          erro?: string | null
          follow_up_id?: string
          id?: string
          sending_started_at?: string | null
          sent_at?: string | null
          status?: string
          tentativas?: number
          tipo?: string
          update_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "follow_up_notifications_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_up_notifications_follow_up_id_fkey"
            columns: ["follow_up_id"]
            isOneToOne: false
            referencedRelation: "follow_ups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_up_notifications_update_id_fkey"
            columns: ["update_id"]
            isOneToOne: false
            referencedRelation: "follow_up_updates"
            referencedColumns: ["id"]
          },
        ]
      }
      follow_up_updates: {
        Row: {
          created_at: string
          created_by: string | null
          empresa_id: string
          follow_up_id: string
          id: string
          published_at: string | null
          published_by: string | null
          published_by_nome: string | null
          status: string
          texto: string
          titulo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          empresa_id: string
          follow_up_id: string
          id?: string
          published_at?: string | null
          published_by?: string | null
          published_by_nome?: string | null
          status?: string
          texto?: string
          titulo?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          follow_up_id?: string
          id?: string
          published_at?: string | null
          published_by?: string | null
          published_by_nome?: string | null
          status?: string
          texto?: string
          titulo?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "follow_up_updates_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_up_updates_follow_up_id_fkey"
            columns: ["follow_up_id"]
            isOneToOne: false
            referencedRelation: "follow_ups"
            referencedColumns: ["id"]
          },
        ]
      }
      follow_ups: {
        Row: {
          ativo: boolean
          cliente_id: string | null
          created_at: string
          created_by: string | null
          destinatarios: string[]
          empresa_id: string
          id: string
          ordem_servico_id: string | null
          recebimento_id: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          cliente_id?: string | null
          created_at?: string
          created_by?: string | null
          destinatarios?: string[]
          empresa_id: string
          id?: string
          ordem_servico_id?: string | null
          recebimento_id?: number | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cliente_id?: string | null
          created_at?: string
          created_by?: string | null
          destinatarios?: string[]
          empresa_id?: string
          id?: string
          ordem_servico_id?: string | null
          recebimento_id?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "follow_ups_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_ups_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_ups_ordem_servico_id_fkey"
            columns: ["ordem_servico_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_ups_recebimento_id_fkey"
            columns: ["recebimento_id"]
            isOneToOne: false
            referencedRelation: "recebimentos"
            referencedColumns: ["id"]
          },
        ]
      }
      fornecedores: {
        Row: {
          categorias: string[] | null
          cep: string | null
          cidade: string | null
          cnpj_cpf: string | null
          created_at: string
          email: string | null
          email_cotacao: string | null
          emails_adicionais: string[]
          empresa_id: string | null
          endereco: string | null
          estado: string | null
          id: string
          inscricao_estadual: string | null
          inscricao_municipal: string | null
          nome: string
          observacoes: string | null
          prazo_pagamento_padrao_dias: number | null
          rating: number | null
          telefone: string | null
          tipo_identificacao: string | null
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          categorias?: string[] | null
          cep?: string | null
          cidade?: string | null
          cnpj_cpf?: string | null
          created_at?: string
          email?: string | null
          email_cotacao?: string | null
          emails_adicionais?: string[]
          empresa_id?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          nome: string
          observacoes?: string | null
          prazo_pagamento_padrao_dias?: number | null
          rating?: number | null
          telefone?: string | null
          tipo_identificacao?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          categorias?: string[] | null
          cep?: string | null
          cidade?: string | null
          cnpj_cpf?: string | null
          created_at?: string
          email?: string | null
          email_cotacao?: string | null
          emails_adicionais?: string[]
          empresa_id?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          nome?: string
          observacoes?: string | null
          prazo_pagamento_padrao_dias?: number | null
          rating?: number | null
          telefone?: string | null
          tipo_identificacao?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fornecedores_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      fotos_equipamentos: {
        Row: {
          apresentar_orcamento: boolean | null
          arquivo_url: string
          created_at: string
          empresa_id: string | null
          id: string
          legenda: string | null
          nome_arquivo: string
          ordem_servico_id: string | null
          recebimento_id: number | null
        }
        ComputedFields: never
        Insert: {
          apresentar_orcamento?: boolean | null
          arquivo_url: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          legenda?: string | null
          nome_arquivo: string
          ordem_servico_id?: string | null
          recebimento_id?: number | null
        }
        Update: {
          apresentar_orcamento?: boolean | null
          arquivo_url?: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          legenda?: string | null
          nome_arquivo?: string
          ordem_servico_id?: string | null
          recebimento_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fotos_equipamentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fotos_equipamentos_ordem_servico_id_fkey"
            columns: ["ordem_servico_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fotos_equipamentos_recebimento_id_fkey"
            columns: ["recebimento_id"]
            isOneToOne: false
            referencedRelation: "recebimentos"
            referencedColumns: ["id"]
          },
        ]
      }
      fotos_orcamento: {
        Row: {
          apresentar_orcamento: boolean
          arquivo_url: string
          created_at: string
          empresa_id: string | null
          id: string
          legenda: string | null
          nome_arquivo: string
          orcamento_id: string
          tipo: string | null
        }
        ComputedFields: never
        Insert: {
          apresentar_orcamento?: boolean
          arquivo_url: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          legenda?: string | null
          nome_arquivo: string
          orcamento_id: string
          tipo?: string | null
        }
        Update: {
          apresentar_orcamento?: boolean
          arquivo_url?: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          legenda?: string | null
          nome_arquivo?: string
          orcamento_id?: string
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fotos_orcamento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fotos_orcamento_orcamento_id_fkey"
            columns: ["orcamento_id"]
            isOneToOne: false
            referencedRelation: "orcamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_itens_orcamento: {
        Row: {
          codigo: string | null
          created_at: string | null
          descricao: string
          detalhes: Json | null
          empresa_id: string | null
          historico_orcamento_id: string
          id: string
          quantidade: number
          tipo: string
          valor_total: number
          valor_unitario: number
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          created_at?: string | null
          descricao: string
          detalhes?: Json | null
          empresa_id?: string | null
          historico_orcamento_id: string
          id?: string
          quantidade?: number
          tipo: string
          valor_total?: number
          valor_unitario?: number
        }
        Update: {
          codigo?: string | null
          created_at?: string | null
          descricao?: string
          detalhes?: Json | null
          empresa_id?: string | null
          historico_orcamento_id?: string
          id?: string
          quantidade?: number
          tipo?: string
          valor_total?: number
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "historico_itens_orcamento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historico_itens_orcamento_historico_orcamento_id_fkey"
            columns: ["historico_orcamento_id"]
            isOneToOne: false
            referencedRelation: "historico_orcamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_lancamentos: {
        Row: {
          campo_alterado: string | null
          created_at: string
          empresa_id: string | null
          id: string
          lancamento_id: string
          metadados: Json | null
          tipo_acao: string
          usuario_id: string | null
          valor_anterior: string | null
          valor_novo: string | null
        }
        ComputedFields: never
        Insert: {
          campo_alterado?: string | null
          created_at?: string
          empresa_id?: string | null
          id?: string
          lancamento_id: string
          metadados?: Json | null
          tipo_acao: string
          usuario_id?: string | null
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Update: {
          campo_alterado?: string | null
          created_at?: string
          empresa_id?: string | null
          id?: string
          lancamento_id?: string
          metadados?: Json | null
          tipo_acao?: string
          usuario_id?: string | null
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "historico_lancamentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_orcamentos: {
        Row: {
          assunto_proposta: string | null
          cliente_id: string | null
          cliente_nome: string
          comissao_percentual: number | null
          comissao_valor: number | null
          condicao_pagamento: string | null
          created_at: string | null
          custos_variaveis: Json | null
          data_revisao: string | null
          desconto_percentual: number | null
          descricao: string | null
          empresa_id: string | null
          equipamento: string
          frete: string | null
          garantia: string | null
          id: string
          impostos_percentual: number | null
          impostos_valor: number | null
          margem_contribuicao: number | null
          numero: string
          numero_revisao: number
          observacoes: string | null
          observacoes_nota: string | null
          orcamento_id: string
          percentuais_customizados: Json | null
          percentual_margem: number | null
          prazo_entrega: string | null
          prazo_pagamento: number | null
          preco_desejado: number | null
          status: string
          tax_exempt: boolean
          total_custos_variaveis: number | null
          urgency_fee_enabled: boolean
          urgency_fee_percentual: number
          validade_proposta: string | null
          valor: number
        }
        ComputedFields: never
        Insert: {
          assunto_proposta?: string | null
          cliente_id?: string | null
          cliente_nome: string
          comissao_percentual?: number | null
          comissao_valor?: number | null
          condicao_pagamento?: string | null
          created_at?: string | null
          custos_variaveis?: Json | null
          data_revisao?: string | null
          desconto_percentual?: number | null
          descricao?: string | null
          empresa_id?: string | null
          equipamento: string
          frete?: string | null
          garantia?: string | null
          id?: string
          impostos_percentual?: number | null
          impostos_valor?: number | null
          margem_contribuicao?: number | null
          numero: string
          numero_revisao: number
          observacoes?: string | null
          observacoes_nota?: string | null
          orcamento_id: string
          percentuais_customizados?: Json | null
          percentual_margem?: number | null
          prazo_entrega?: string | null
          prazo_pagamento?: number | null
          preco_desejado?: number | null
          status: string
          tax_exempt?: boolean
          total_custos_variaveis?: number | null
          urgency_fee_enabled?: boolean
          urgency_fee_percentual?: number
          validade_proposta?: string | null
          valor?: number
        }
        Update: {
          assunto_proposta?: string | null
          cliente_id?: string | null
          cliente_nome?: string
          comissao_percentual?: number | null
          comissao_valor?: number | null
          condicao_pagamento?: string | null
          created_at?: string | null
          custos_variaveis?: Json | null
          data_revisao?: string | null
          desconto_percentual?: number | null
          descricao?: string | null
          empresa_id?: string | null
          equipamento?: string
          frete?: string | null
          garantia?: string | null
          id?: string
          impostos_percentual?: number | null
          impostos_valor?: number | null
          margem_contribuicao?: number | null
          numero?: string
          numero_revisao?: number
          observacoes?: string | null
          observacoes_nota?: string | null
          orcamento_id?: string
          percentuais_customizados?: Json | null
          percentual_margem?: number | null
          prazo_entrega?: string | null
          prazo_pagamento?: number | null
          preco_desejado?: number | null
          status?: string
          tax_exempt?: boolean
          total_custos_variaveis?: number | null
          urgency_fee_enabled?: boolean
          urgency_fee_percentual?: number
          validade_proposta?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "historico_orcamentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historico_orcamentos_orcamento_id_fkey"
            columns: ["orcamento_id"]
            isOneToOne: false
            referencedRelation: "orcamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_precificacao: {
        Row: {
          comissao_percentual: number | null
          comissao_valor: number | null
          created_at: string | null
          custos_cilindros: NonNullable<Json>
          custos_variaveis: Json | null
          desconto_percentual: number | null
          empresa_id: string | null
          id: string
          impostos_percentual: number | null
          impostos_valor: number | null
          margem_contribuicao: number | null
          numero_revisao: number
          orcamento_id: string
          percentuais_customizados: Json | null
          percentual_margem: number | null
          preco_desejado: number
          total_custos_cilindros: number
          total_custos_variaveis: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          comissao_percentual?: number | null
          comissao_valor?: number | null
          created_at?: string | null
          custos_cilindros?: NonNullable<Json>
          custos_variaveis?: Json | null
          desconto_percentual?: number | null
          empresa_id?: string | null
          id?: string
          impostos_percentual?: number | null
          impostos_valor?: number | null
          margem_contribuicao?: number | null
          numero_revisao: number
          orcamento_id: string
          percentuais_customizados?: Json | null
          percentual_margem?: number | null
          preco_desejado?: number
          total_custos_cilindros?: number
          total_custos_variaveis?: number | null
          updated_at?: string | null
        }
        Update: {
          comissao_percentual?: number | null
          comissao_valor?: number | null
          created_at?: string | null
          custos_cilindros?: NonNullable<Json>
          custos_variaveis?: Json | null
          desconto_percentual?: number | null
          empresa_id?: string | null
          id?: string
          impostos_percentual?: number | null
          impostos_valor?: number | null
          margem_contribuicao?: number | null
          numero_revisao?: number
          orcamento_id?: string
          percentuais_customizados?: Json | null
          percentual_margem?: number | null
          preco_desejado?: number
          total_custos_cilindros?: number
          total_custos_variaveis?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "historico_precificacao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historico_precificacao_orcamento_id_fkey"
            columns: ["orcamento_id"]
            isOneToOne: false
            referencedRelation: "orcamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      itens_nfe: {
        Row: {
          codigo: string
          created_at: string
          descricao: string
          empresa_id: string
          id: string
          ncm: string | null
          nota_fiscal_id: string | null
          quantidade: number
          valor_total: number
          valor_unitario: number
        }
        ComputedFields: never
        Insert: {
          codigo: string
          created_at?: string
          descricao: string
          empresa_id: string
          id?: string
          ncm?: string | null
          nota_fiscal_id?: string | null
          quantidade: number
          valor_total: number
          valor_unitario: number
        }
        Update: {
          codigo?: string
          created_at?: string
          descricao?: string
          empresa_id?: string
          id?: string
          ncm?: string | null
          nota_fiscal_id?: string | null
          quantidade?: number
          valor_total?: number
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "itens_nfe_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itens_nfe_nota_fiscal_id_fkey"
            columns: ["nota_fiscal_id"]
            isOneToOne: false
            referencedRelation: "notas_fiscais"
            referencedColumns: ["id"]
          },
        ]
      }
      itens_orcamento: {
        Row: {
          codigo: string | null
          created_at: string
          descricao: string
          detalhes: Json | null
          empresa_id: string | null
          id: string
          orcamento_id: string
          quantidade: number
          tipo: string
          valor_total: number
          valor_unitario: number
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          created_at?: string
          descricao: string
          detalhes?: Json | null
          empresa_id?: string | null
          id?: string
          orcamento_id: string
          quantidade?: number
          tipo: string
          valor_total?: number
          valor_unitario?: number
        }
        Update: {
          codigo?: string | null
          created_at?: string
          descricao?: string
          detalhes?: Json | null
          empresa_id?: string | null
          id?: string
          orcamento_id?: string
          quantidade?: number
          tipo?: string
          valor_total?: number
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "itens_orcamento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itens_orcamento_orcamento_id_fkey"
            columns: ["orcamento_id"]
            isOneToOne: false
            referencedRelation: "orcamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      lancamentos_financeiros: {
        Row: {
          categoria_id: string | null
          conta_bancaria: string
          conta_destino: string | null
          created_at: string
          data_emissao: string
          data_esperada: string
          data_realizada: string | null
          descricao: string
          empresa_id: string | null
          forma_pagamento: string | null
          fornecedor_cliente: string | null
          frequencia_repeticao: string | null
          id: string
          lancamento_pai_id: string | null
          meses_recorrencia: number | null
          numero_parcelas: number | null
          pago: boolean
          parcela_numero: number | null
          tipo: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria_id?: string | null
          conta_bancaria: string
          conta_destino?: string | null
          created_at?: string
          data_emissao?: string
          data_esperada: string
          data_realizada?: string | null
          descricao: string
          empresa_id?: string | null
          forma_pagamento?: string | null
          fornecedor_cliente?: string | null
          frequencia_repeticao?: string | null
          id?: string
          lancamento_pai_id?: string | null
          meses_recorrencia?: number | null
          numero_parcelas?: number | null
          pago?: boolean
          parcela_numero?: number | null
          tipo: string
          updated_at?: string
          valor: number
        }
        Update: {
          categoria_id?: string | null
          conta_bancaria?: string
          conta_destino?: string | null
          created_at?: string
          data_emissao?: string
          data_esperada?: string
          data_realizada?: string | null
          descricao?: string
          empresa_id?: string | null
          forma_pagamento?: string | null
          fornecedor_cliente?: string | null
          frequencia_repeticao?: string | null
          id?: string
          lancamento_pai_id?: string | null
          meses_recorrencia?: number | null
          numero_parcelas?: number | null
          pago?: boolean
          parcela_numero?: number | null
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "lancamentos_financeiros_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_lancamento_pai_id_fkey"
            columns: ["lancamento_pai_id"]
            isOneToOne: false
            referencedRelation: "lancamentos_financeiros"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_permissions: {
        Row: {
          can_access: boolean
          created_at: string
          id: string
          menu_item: string
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          can_access?: boolean
          created_at?: string
          id?: string
          menu_item: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          can_access?: boolean
          created_at?: string
          id?: string
          menu_item?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      metas_gastos: {
        Row: {
          categoria_id: string | null
          created_at: string
          data_fim: string
          data_inicio: string
          empresa_id: string | null
          escopo: string
          id: string
          modelo_gestao: string
          observacoes: string | null
          periodo: string
          updated_at: string
          valor_meta: number
        }
        ComputedFields: never
        Insert: {
          categoria_id?: string | null
          created_at?: string
          data_fim: string
          data_inicio: string
          empresa_id?: string | null
          escopo?: string
          id?: string
          modelo_gestao?: string
          observacoes?: string | null
          periodo: string
          updated_at?: string
          valor_meta: number
        }
        Update: {
          categoria_id?: string | null
          created_at?: string
          data_fim?: string
          data_inicio?: string
          empresa_id?: string | null
          escopo?: string
          id?: string
          modelo_gestao?: string
          observacoes?: string | null
          periodo?: string
          updated_at?: string
          valor_meta?: number
        }
        Relationships: [
          {
            foreignKeyName: "metas_gastos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "metas_gastos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      notas_fiscais: {
        Row: {
          chave_acesso: string
          cliente_cnpj: string | null
          cliente_nome: string
          cnpj_emitente: string
          created_at: string
          data_emissao: string
          empresa_id: string
          id: string
          modelo: string | null
          nome_emitente: string | null
          numero: string
          serie: string
          status: string | null
          updated_at: string
          valor_total: number | null
        }
        ComputedFields: never
        Insert: {
          chave_acesso: string
          cliente_cnpj?: string | null
          cliente_nome: string
          cnpj_emitente: string
          created_at?: string
          data_emissao: string
          empresa_id: string
          id?: string
          modelo?: string | null
          nome_emitente?: string | null
          numero: string
          serie: string
          status?: string | null
          updated_at?: string
          valor_total?: number | null
        }
        Update: {
          chave_acesso?: string
          cliente_cnpj?: string | null
          cliente_nome?: string
          cnpj_emitente?: string
          created_at?: string
          data_emissao?: string
          empresa_id?: string
          id?: string
          modelo?: string | null
          nome_emitente?: string | null
          numero?: string
          serie?: string
          status?: string | null
          updated_at?: string
          valor_total?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "notas_fiscais_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      orcamentos: {
        Row: {
          aprovado_por_gestor: boolean | null
          assinatura_entrega_path: string | null
          assunto_proposta: string | null
          cliente_id: string | null
          cliente_nome: string
          comissao_percentual: number | null
          comissao_valor: number | null
          condicao_pagamento: string | null
          created_at: string
          custos_cilindros: NonNullable<Json>
          custos_variaveis: Json | null
          data_aprovacao: string | null
          data_aprovacao_gestor: string | null
          data_assinatura_entrega: string | null
          data_criacao: string
          data_documento_entrega: string | null
          data_entrega: string | null
          data_negociacao: string | null
          data_pagamento: string | null
          data_vencimento: string | null
          desconto_percentual: number | null
          descricao: string | null
          documento_entrega_url: string | null
          email_invoice_enviado_em: string | null
          email_quote_enviado_em: string | null
          empresa_id: string | null
          equipamento: string
          forma_pagamento: string | null
          frete: string | null
          garantia: string | null
          id: string
          impostos_percentual: number | null
          impostos_valor: number | null
          link_pagamento: string | null
          margem_contribuicao: number | null
          mostrar_valores_pecas: boolean
          numero: string
          numero_nf: string | null
          numero_nota_entrada: string | null
          numero_pedido: string | null
          observacoes: string | null
          observacoes_nota: string | null
          ordem_referencia: string | null
          ordem_servico_id: string | null
          pdf_nota_fiscal: string | null
          percentuais_customizados: Json | null
          percentual_margem: number | null
          po_grupo_id: string | null
          prazo_entrega: string | null
          prazo_pagamento: number | null
          precificacao_lucro_real: NonNullable<Json>
          preco_desejado: number | null
          status: string
          status_negociacao: string | null
          tax_exempt: boolean
          tech_fee: number
          total_custos_cilindros: number
          total_custos_variaveis: number | null
          updated_at: string
          urgency_fee_enabled: boolean
          urgency_fee_percentual: number
          validade_proposta: string | null
          valor: number
        }
        ComputedFields: never
        Insert: {
          aprovado_por_gestor?: boolean | null
          assinatura_entrega_path?: string | null
          assunto_proposta?: string | null
          cliente_id?: string | null
          cliente_nome: string
          comissao_percentual?: number | null
          comissao_valor?: number | null
          condicao_pagamento?: string | null
          created_at?: string
          custos_cilindros?: NonNullable<Json>
          custos_variaveis?: Json | null
          data_aprovacao?: string | null
          data_aprovacao_gestor?: string | null
          data_assinatura_entrega?: string | null
          data_criacao?: string
          data_documento_entrega?: string | null
          data_entrega?: string | null
          data_negociacao?: string | null
          data_pagamento?: string | null
          data_vencimento?: string | null
          desconto_percentual?: number | null
          descricao?: string | null
          documento_entrega_url?: string | null
          email_invoice_enviado_em?: string | null
          email_quote_enviado_em?: string | null
          empresa_id?: string | null
          equipamento: string
          forma_pagamento?: string | null
          frete?: string | null
          garantia?: string | null
          id?: string
          impostos_percentual?: number | null
          impostos_valor?: number | null
          link_pagamento?: string | null
          margem_contribuicao?: number | null
          mostrar_valores_pecas?: boolean
          numero: string
          numero_nf?: string | null
          numero_nota_entrada?: string | null
          numero_pedido?: string | null
          observacoes?: string | null
          observacoes_nota?: string | null
          ordem_referencia?: string | null
          ordem_servico_id?: string | null
          pdf_nota_fiscal?: string | null
          percentuais_customizados?: Json | null
          percentual_margem?: number | null
          po_grupo_id?: string | null
          prazo_entrega?: string | null
          prazo_pagamento?: number | null
          precificacao_lucro_real?: NonNullable<Json>
          preco_desejado?: number | null
          status?: string
          status_negociacao?: string | null
          tax_exempt?: boolean
          tech_fee?: number
          total_custos_cilindros?: number
          total_custos_variaveis?: number | null
          updated_at?: string
          urgency_fee_enabled?: boolean
          urgency_fee_percentual?: number
          validade_proposta?: string | null
          valor?: number
        }
        Update: {
          aprovado_por_gestor?: boolean | null
          assinatura_entrega_path?: string | null
          assunto_proposta?: string | null
          cliente_id?: string | null
          cliente_nome?: string
          comissao_percentual?: number | null
          comissao_valor?: number | null
          condicao_pagamento?: string | null
          created_at?: string
          custos_cilindros?: NonNullable<Json>
          custos_variaveis?: Json | null
          data_aprovacao?: string | null
          data_aprovacao_gestor?: string | null
          data_assinatura_entrega?: string | null
          data_criacao?: string
          data_documento_entrega?: string | null
          data_entrega?: string | null
          data_negociacao?: string | null
          data_pagamento?: string | null
          data_vencimento?: string | null
          desconto_percentual?: number | null
          descricao?: string | null
          documento_entrega_url?: string | null
          email_invoice_enviado_em?: string | null
          email_quote_enviado_em?: string | null
          empresa_id?: string | null
          equipamento?: string
          forma_pagamento?: string | null
          frete?: string | null
          garantia?: string | null
          id?: string
          impostos_percentual?: number | null
          impostos_valor?: number | null
          link_pagamento?: string | null
          margem_contribuicao?: number | null
          mostrar_valores_pecas?: boolean
          numero?: string
          numero_nf?: string | null
          numero_nota_entrada?: string | null
          numero_pedido?: string | null
          observacoes?: string | null
          observacoes_nota?: string | null
          ordem_referencia?: string | null
          ordem_servico_id?: string | null
          pdf_nota_fiscal?: string | null
          percentuais_customizados?: Json | null
          percentual_margem?: number | null
          po_grupo_id?: string | null
          prazo_entrega?: string | null
          prazo_pagamento?: number | null
          precificacao_lucro_real?: NonNullable<Json>
          preco_desejado?: number | null
          status?: string
          status_negociacao?: string | null
          tax_exempt?: boolean
          tech_fee?: number
          total_custos_cilindros?: number
          total_custos_variaveis?: number | null
          updated_at?: string
          urgency_fee_enabled?: boolean
          urgency_fee_percentual?: number
          validade_proposta?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "orcamentos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orcamentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orcamentos_ordem_servico_id_fkey"
            columns: ["ordem_servico_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      ordens_servico: {
        Row: {
          ambiente_trabalho: string | null
          assinatura_entrega_path: string | null
          camisa: string | null
          categoria_equipamento: string | null
          cliente_id: string | null
          cliente_nome: string
          conexao_a: string | null
          conexao_b: string | null
          created_at: string
          curso: string | null
          data_analise: string | null
          data_assinatura_entrega: string | null
          data_documento_entrega: string | null
          data_entrada: string
          data_finalizacao: string | null
          delivery_method: string | null
          descricao_problema: string | null
          documento_entrega_url: string | null
          empresa_id: string | null
          equipamento: string
          fluido_trabalho: string | null
          haste_comprimento: string | null
          id: string
          laudo_tecnico: string | null
          laudo_tecnico_en: string | null
          local_instalacao: string | null
          motivo_falha: string | null
          numero_ordem: string
          numero_serie: string | null
          observacoes_tecnicas: string | null
          orcamento_id: string | null
          pdf_nota_fiscal: string | null
          pecas_necessarias: Json | null
          potencia: string | null
          pressao_trabalho: string | null
          prioridade: string
          recebimento_id: number | null
          servicos_necessarios: Json | null
          solucao_proposta: string | null
          status: string
          tecnico: string | null
          temperatura_trabalho: string | null
          tempo_estimado: string | null
          tipo_problema: string | null
          updated_at: string
          usinagem_necessaria: Json | null
          valor_estimado: number | null
          xml_nota_fiscal: string | null
        }
        ComputedFields: never
        Insert: {
          ambiente_trabalho?: string | null
          assinatura_entrega_path?: string | null
          camisa?: string | null
          categoria_equipamento?: string | null
          cliente_id?: string | null
          cliente_nome: string
          conexao_a?: string | null
          conexao_b?: string | null
          created_at?: string
          curso?: string | null
          data_analise?: string | null
          data_assinatura_entrega?: string | null
          data_documento_entrega?: string | null
          data_entrada: string
          data_finalizacao?: string | null
          delivery_method?: string | null
          descricao_problema?: string | null
          documento_entrega_url?: string | null
          empresa_id?: string | null
          equipamento: string
          fluido_trabalho?: string | null
          haste_comprimento?: string | null
          id?: string
          laudo_tecnico?: string | null
          laudo_tecnico_en?: string | null
          local_instalacao?: string | null
          motivo_falha?: string | null
          numero_ordem: string
          numero_serie?: string | null
          observacoes_tecnicas?: string | null
          orcamento_id?: string | null
          pdf_nota_fiscal?: string | null
          pecas_necessarias?: Json | null
          potencia?: string | null
          pressao_trabalho?: string | null
          prioridade?: string
          recebimento_id?: number | null
          servicos_necessarios?: Json | null
          solucao_proposta?: string | null
          status?: string
          tecnico?: string | null
          temperatura_trabalho?: string | null
          tempo_estimado?: string | null
          tipo_problema?: string | null
          updated_at?: string
          usinagem_necessaria?: Json | null
          valor_estimado?: number | null
          xml_nota_fiscal?: string | null
        }
        Update: {
          ambiente_trabalho?: string | null
          assinatura_entrega_path?: string | null
          camisa?: string | null
          categoria_equipamento?: string | null
          cliente_id?: string | null
          cliente_nome?: string
          conexao_a?: string | null
          conexao_b?: string | null
          created_at?: string
          curso?: string | null
          data_analise?: string | null
          data_assinatura_entrega?: string | null
          data_documento_entrega?: string | null
          data_entrada?: string
          data_finalizacao?: string | null
          delivery_method?: string | null
          descricao_problema?: string | null
          documento_entrega_url?: string | null
          empresa_id?: string | null
          equipamento?: string
          fluido_trabalho?: string | null
          haste_comprimento?: string | null
          id?: string
          laudo_tecnico?: string | null
          laudo_tecnico_en?: string | null
          local_instalacao?: string | null
          motivo_falha?: string | null
          numero_ordem?: string
          numero_serie?: string | null
          observacoes_tecnicas?: string | null
          orcamento_id?: string | null
          pdf_nota_fiscal?: string | null
          pecas_necessarias?: Json | null
          potencia?: string | null
          pressao_trabalho?: string | null
          prioridade?: string
          recebimento_id?: number | null
          servicos_necessarios?: Json | null
          solucao_proposta?: string | null
          status?: string
          tecnico?: string | null
          temperatura_trabalho?: string | null
          tempo_estimado?: string | null
          tipo_problema?: string | null
          updated_at?: string
          usinagem_necessaria?: Json | null
          valor_estimado?: number | null
          xml_nota_fiscal?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ordens_servico_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_orcamento_id_fkey"
            columns: ["orcamento_id"]
            isOneToOne: false
            referencedRelation: "orcamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_recebimento_id_fkey"
            columns: ["recebimento_id"]
            isOneToOne: false
            referencedRelation: "recebimentos"
            referencedColumns: ["id"]
          },
        ]
      }
      pagamentos_stripe: {
        Row: {
          checkout_url: string | null
          cliente_email: string | null
          created_at: string
          empresa_id: string
          id: string
          lancamento_id: string | null
          metodo: string | null
          moeda: string
          orcamento_id: string
          paid_at: string | null
          status: string
          stripe_payment_intent_id: string | null
          stripe_session_id: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          checkout_url?: string | null
          cliente_email?: string | null
          created_at?: string
          empresa_id: string
          id?: string
          lancamento_id?: string | null
          metodo?: string | null
          moeda?: string
          orcamento_id: string
          paid_at?: string | null
          status?: string
          stripe_payment_intent_id?: string | null
          stripe_session_id: string
          updated_at?: string
          valor: number
        }
        Update: {
          checkout_url?: string | null
          cliente_email?: string | null
          created_at?: string
          empresa_id?: string
          id?: string
          lancamento_id?: string | null
          metodo?: string | null
          moeda?: string
          orcamento_id?: string
          paid_at?: string | null
          status?: string
          stripe_payment_intent_id?: string | null
          stripe_session_id?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "pagamentos_stripe_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_stripe_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "lancamentos_financeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_stripe_orcamento_id_fkey"
            columns: ["orcamento_id"]
            isOneToOne: false
            referencedRelation: "orcamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      plaid_accounts: {
        Row: {
          available_balance: number | null
          balance_updated_at: string | null
          conta_bancaria_id: string | null
          created_at: string
          current_balance: number | null
          empresa_id: string
          id: string
          iso_currency: string | null
          item_id: string
          mask: string | null
          name: string
          official_name: string | null
          plaid_account_id: string
          subtype: string | null
          type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          available_balance?: number | null
          balance_updated_at?: string | null
          conta_bancaria_id?: string | null
          created_at?: string
          current_balance?: number | null
          empresa_id: string
          id?: string
          iso_currency?: string | null
          item_id: string
          mask?: string | null
          name: string
          official_name?: string | null
          plaid_account_id: string
          subtype?: string | null
          type?: string | null
          updated_at?: string
        }
        Update: {
          available_balance?: number | null
          balance_updated_at?: string | null
          conta_bancaria_id?: string | null
          created_at?: string
          current_balance?: number | null
          empresa_id?: string
          id?: string
          iso_currency?: string | null
          item_id?: string
          mask?: string | null
          name?: string
          official_name?: string | null
          plaid_account_id?: string
          subtype?: string | null
          type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plaid_accounts_conta_bancaria_id_fkey"
            columns: ["conta_bancaria_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plaid_accounts_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plaid_accounts_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "plaid_items"
            referencedColumns: ["id"]
          },
        ]
      }
      plaid_item_secrets: {
        Row: {
          access_token_enc: string
          item_id: string
          sync_cursor: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token_enc: string
          item_id: string
          sync_cursor?: string | null
          updated_at?: string
        }
        Update: {
          access_token_enc?: string
          item_id?: string
          sync_cursor?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plaid_item_secrets_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "plaid_items"
            referencedColumns: ["id"]
          },
        ]
      }
      plaid_items: {
        Row: {
          created_at: string
          created_by: string | null
          empresa_id: string
          error_code: string | null
          id: string
          institution_id: string | null
          institution_name: string | null
          last_synced_at: string | null
          plaid_item_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          empresa_id: string
          error_code?: string | null
          id?: string
          institution_id?: string | null
          institution_name?: string | null
          last_synced_at?: string | null
          plaid_item_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          error_code?: string | null
          id?: string
          institution_id?: string | null
          institution_name?: string | null
          last_synced_at?: string | null
          plaid_item_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plaid_items_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      plaid_transactions: {
        Row: {
          account_id: string
          approved_at: string | null
          approved_by: string | null
          categoria_id: string | null
          categoria_sugerida_id: string | null
          created_at: string
          data: string
          descricao: string
          empresa_id: string
          fornecedor: string | null
          fornecedor_sugerido: string | null
          id: string
          lancamento_id: string | null
          merchant_name: string | null
          pending: boolean
          plaid_categoria: string | null
          plaid_categoria_detalhe: string | null
          plaid_transaction_id: string
          removed_at: string | null
          status: string
          sugestao_origem: string | null
          tipo: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          account_id: string
          approved_at?: string | null
          approved_by?: string | null
          categoria_id?: string | null
          categoria_sugerida_id?: string | null
          created_at?: string
          data: string
          descricao: string
          empresa_id: string
          fornecedor?: string | null
          fornecedor_sugerido?: string | null
          id?: string
          lancamento_id?: string | null
          merchant_name?: string | null
          pending?: boolean
          plaid_categoria?: string | null
          plaid_categoria_detalhe?: string | null
          plaid_transaction_id: string
          removed_at?: string | null
          status?: string
          sugestao_origem?: string | null
          tipo: string
          updated_at?: string
          valor: number
        }
        Update: {
          account_id?: string
          approved_at?: string | null
          approved_by?: string | null
          categoria_id?: string | null
          categoria_sugerida_id?: string | null
          created_at?: string
          data?: string
          descricao?: string
          empresa_id?: string
          fornecedor?: string | null
          fornecedor_sugerido?: string | null
          id?: string
          lancamento_id?: string | null
          merchant_name?: string | null
          pending?: boolean
          plaid_categoria?: string | null
          plaid_categoria_detalhe?: string | null
          plaid_transaction_id?: string
          removed_at?: string | null
          status?: string
          sugestao_origem?: string | null
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "plaid_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "plaid_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plaid_transactions_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plaid_transactions_categoria_sugerida_id_fkey"
            columns: ["categoria_sugerida_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plaid_transactions_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plaid_transactions_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "lancamentos_financeiros"
            referencedColumns: ["id"]
          },
        ]
      }
      precificacoes: {
        Row: {
          cliente_nome: string
          comissao_percentual: number
          comissao_valor: number
          created_at: string
          custos_cilindros: NonNullable<Json>
          custos_variaveis: NonNullable<Json>
          desconto_percentual: number
          descricao: string | null
          empresa_id: string
          id: string
          impostos_percentual: number
          impostos_valor: number
          margem_contribuicao: number
          percentuais_customizados: NonNullable<Json>
          percentual_margem: number
          precificacao_lucro_real: NonNullable<Json>
          preco_desejado: number
          produto: string | null
          total_custos_cilindros: number
          total_custos_variaveis: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cliente_nome: string
          comissao_percentual?: number
          comissao_valor?: number
          created_at?: string
          custos_cilindros?: NonNullable<Json>
          custos_variaveis?: NonNullable<Json>
          desconto_percentual?: number
          descricao?: string | null
          empresa_id: string
          id?: string
          impostos_percentual?: number
          impostos_valor?: number
          margem_contribuicao?: number
          percentuais_customizados?: NonNullable<Json>
          percentual_margem?: number
          precificacao_lucro_real?: NonNullable<Json>
          preco_desejado?: number
          produto?: string | null
          total_custos_cilindros?: number
          total_custos_variaveis?: number
          updated_at?: string
        }
        Update: {
          cliente_nome?: string
          comissao_percentual?: number
          comissao_valor?: number
          created_at?: string
          custos_cilindros?: NonNullable<Json>
          custos_variaveis?: NonNullable<Json>
          desconto_percentual?: number
          descricao?: string | null
          empresa_id?: string
          id?: string
          impostos_percentual?: number
          impostos_valor?: number
          margem_contribuicao?: number
          percentuais_customizados?: NonNullable<Json>
          percentual_margem?: number
          precificacao_lucro_real?: NonNullable<Json>
          preco_desejado?: number
          produto?: string | null
          total_custos_cilindros?: number
          total_custos_variaveis?: number
          updated_at?: string
        }
        Relationships: []
      }
      produtos_nfe: {
        Row: {
          codigo: string
          created_at: string
          descricao: string
          empresa_id: string | null
          id: string
          ncm: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          created_at?: string
          descricao: string
          empresa_id?: string | null
          id?: string
          ncm?: string | null
          updated_at?: string
        }
        Update: {
          codigo?: string
          created_at?: string
          descricao?: string
          empresa_id?: string | null
          id?: string
          ncm?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "produtos_nfe_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id: string
          nome: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      quickbooks_conexoes: {
        Row: {
          conectado_por: string | null
          created_at: string
          empresa_id: string
          nome_empresa: string | null
          realm_id: string
          sincronizar_desde: string
          status: string
          ultima_sincronizacao: string | null
          ultimo_resumo: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conectado_por?: string | null
          created_at?: string
          empresa_id: string
          nome_empresa?: string | null
          realm_id: string
          sincronizar_desde: string
          status?: string
          ultima_sincronizacao?: string | null
          ultimo_resumo?: Json | null
          updated_at?: string
        }
        Update: {
          conectado_por?: string | null
          created_at?: string
          empresa_id?: string
          nome_empresa?: string | null
          realm_id?: string
          sincronizar_desde?: string
          status?: string
          ultima_sincronizacao?: string | null
          ultimo_resumo?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quickbooks_conexoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      quickbooks_segredos: {
        Row: {
          access_expira_em: string | null
          access_token_cifrado: string | null
          empresa_id: string
          refresh_token_cifrado: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_expira_em?: string | null
          access_token_cifrado?: string | null
          empresa_id: string
          refresh_token_cifrado: string
          updated_at?: string
        }
        Update: {
          access_expira_em?: string | null
          access_token_cifrado?: string | null
          empresa_id?: string
          refresh_token_cifrado?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quickbooks_segredos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "quickbooks_conexoes"
            referencedColumns: ["empresa_id"]
          },
        ]
      }
      recebimentos: {
        Row: {
          ambiente_trabalho: string | null
          camisa: string | null
          categoria_equipamento: string | null
          chave_acesso_nfe: string | null
          cliente_cnpj: string | null
          cliente_id: string | null
          cliente_nome: string
          conexao_a: string | null
          conexao_b: string | null
          created_at: string
          curso: string | null
          data_analise: string | null
          data_entrada: string
          data_nota_retorno: string | null
          descricao_nfe: string | null
          empresa_id: string | null
          fluido_trabalho: string | null
          haste_comprimento: string | null
          id: number
          local_instalacao: string | null
          na_empresa: boolean | null
          nota_fiscal: string | null
          nota_fiscal_id: string | null
          numero_nota_retorno: string | null
          numero_ordem: string
          numero_serie: string | null
          observacoes: string | null
          ordem_anterior: string | null
          pdf_nota_retorno: string | null
          potencia: string | null
          pressao_trabalho: string | null
          problemas_apresentados: string | null
          status: string | null
          temperatura_trabalho: string | null
          tipo_equipamento: string
          updated_at: string
          urgente: boolean | null
          xml_nota_retorno: string | null
        }
        ComputedFields: never
        Insert: {
          ambiente_trabalho?: string | null
          camisa?: string | null
          categoria_equipamento?: string | null
          chave_acesso_nfe?: string | null
          cliente_cnpj?: string | null
          cliente_id?: string | null
          cliente_nome: string
          conexao_a?: string | null
          conexao_b?: string | null
          created_at?: string
          curso?: string | null
          data_analise?: string | null
          data_entrada?: string
          data_nota_retorno?: string | null
          descricao_nfe?: string | null
          empresa_id?: string | null
          fluido_trabalho?: string | null
          haste_comprimento?: string | null
          id?: number
          local_instalacao?: string | null
          na_empresa?: boolean | null
          nota_fiscal?: string | null
          nota_fiscal_id?: string | null
          numero_nota_retorno?: string | null
          numero_ordem: string
          numero_serie?: string | null
          observacoes?: string | null
          ordem_anterior?: string | null
          pdf_nota_retorno?: string | null
          potencia?: string | null
          pressao_trabalho?: string | null
          problemas_apresentados?: string | null
          status?: string | null
          temperatura_trabalho?: string | null
          tipo_equipamento: string
          updated_at?: string
          urgente?: boolean | null
          xml_nota_retorno?: string | null
        }
        Update: {
          ambiente_trabalho?: string | null
          camisa?: string | null
          categoria_equipamento?: string | null
          chave_acesso_nfe?: string | null
          cliente_cnpj?: string | null
          cliente_id?: string | null
          cliente_nome?: string
          conexao_a?: string | null
          conexao_b?: string | null
          created_at?: string
          curso?: string | null
          data_analise?: string | null
          data_entrada?: string
          data_nota_retorno?: string | null
          descricao_nfe?: string | null
          empresa_id?: string | null
          fluido_trabalho?: string | null
          haste_comprimento?: string | null
          id?: number
          local_instalacao?: string | null
          na_empresa?: boolean | null
          nota_fiscal?: string | null
          nota_fiscal_id?: string | null
          numero_nota_retorno?: string | null
          numero_ordem?: string
          numero_serie?: string | null
          observacoes?: string | null
          ordem_anterior?: string | null
          pdf_nota_retorno?: string | null
          potencia?: string | null
          pressao_trabalho?: string | null
          problemas_apresentados?: string | null
          status?: string | null
          temperatura_trabalho?: string | null
          tipo_equipamento?: string
          updated_at?: string
          urgente?: boolean | null
          xml_nota_retorno?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recebimentos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recebimentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recebimentos_nota_fiscal_id_fkey"
            columns: ["nota_fiscal_id"]
            isOneToOne: false
            referencedRelation: "notas_fiscais"
            referencedColumns: ["id"]
          },
        ]
      }
      testes_equipamentos: {
        Row: {
          check_ok: boolean | null
          check_vazamento_haste: boolean | null
          check_vazamento_pistao: boolean | null
          check_vazamento_vedacoes_estaticas: boolean | null
          created_at: string
          curso: string | null
          data_hora_teste: string
          empresa_id: string | null
          espessura_camada: string | null
          id: string
          observacao: string | null
          observacoes_teste: string | null
          ordem_servico_id: string
          pressao_avanco: string | null
          pressao_maxima_trabalho: string | null
          pressao_retorno: string | null
          pressao_teste: string | null
          qtd_ciclos: string | null
          resultado_teste: string
          temperatura_operacao: string | null
          tempo_minutos: string | null
          teste_performance_pr004: string | null
          tipo_teste: string
          updated_at: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          check_ok?: boolean | null
          check_vazamento_haste?: boolean | null
          check_vazamento_pistao?: boolean | null
          check_vazamento_vedacoes_estaticas?: boolean | null
          created_at?: string
          curso?: string | null
          data_hora_teste: string
          empresa_id?: string | null
          espessura_camada?: string | null
          id?: string
          observacao?: string | null
          observacoes_teste?: string | null
          ordem_servico_id: string
          pressao_avanco?: string | null
          pressao_maxima_trabalho?: string | null
          pressao_retorno?: string | null
          pressao_teste?: string | null
          qtd_ciclos?: string | null
          resultado_teste: string
          temperatura_operacao?: string | null
          tempo_minutos?: string | null
          teste_performance_pr004?: string | null
          tipo_teste: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          check_ok?: boolean | null
          check_vazamento_haste?: boolean | null
          check_vazamento_pistao?: boolean | null
          check_vazamento_vedacoes_estaticas?: boolean | null
          created_at?: string
          curso?: string | null
          data_hora_teste?: string
          empresa_id?: string | null
          espessura_camada?: string | null
          id?: string
          observacao?: string | null
          observacoes_teste?: string | null
          ordem_servico_id?: string
          pressao_avanco?: string | null
          pressao_maxima_trabalho?: string | null
          pressao_retorno?: string | null
          pressao_teste?: string | null
          qtd_ciclos?: string | null
          resultado_teste?: string
          temperatura_operacao?: string | null
          tempo_minutos?: string | null
          teste_performance_pr004?: string | null
          tipo_teste?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "testes_equipamentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "testes_equipamentos_ordem_servico_id_fkey"
            columns: ["ordem_servico_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      user_empresas: {
        Row: {
          created_at: string | null
          empresa_id: string
          id: string
          is_owner: boolean | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          empresa_id: string
          id?: string
          is_owner?: boolean | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          empresa_id?: string
          id?: string
          is_owner?: boolean | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_empresas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      user_permissions: {
        Row: {
          can_access: boolean
          created_at: string
          empresa_id: string
          id: string
          menu_item: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_access: boolean
          created_at?: string
          empresa_id: string
          id?: string
          menu_item: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          can_access?: boolean
          created_at?: string
          empresa_id?: string
          id?: string
          menu_item?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_permissions_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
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
      aprovar_transacoes_plaid: {
        Args: { p_empresa_id: string; p_itens: Json }
        Returns: number
      }
      atualizar_status_nota_fiscal: {
        Args: { nota_id: string }
        Returns: undefined
      }
      buscar_cliente_marketing_por_telefone: {
        Args: { p_telefone: string }
        Returns: {
          id: string
          nome: string
        }[]
      }
      complete_delivery_signature: {
        Args: {
          p_signature_path: string
          p_signer_name: string
          p_signer_phone: string
          p_token_hash: string
        }
        Returns: {
          ordem_id: string
          signed_at: string
        }[]
      }
      conciliar_extrato: {
        Args: { p_empresa_id: string; p_itens: Json }
        Returns: number
      }
      corrigir_entrada_duplicada: {
        Args: { p_empresa_id: string; p_manter?: string; p_remover: string }
        Returns: undefined
      }
      cotacao_fornecedor_id_por_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      cotacao_id_por_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      cotacao_token_atual: { Args: Record<PropertyKey, never>; Returns: string }
      create_customer_portal_link: {
        Args: { p_email: string; p_token_hash: string }
        Returns: boolean
      }
      customer_portal_add_comment: {
        Args: { p_body: string; p_email: string; p_ordem_id: string }
        Returns: Json
      }
      customer_portal_approve_quote: {
        Args: { p_email: string; p_numero_pedido: string; p_ordem_id: string }
        Returns: Json
      }
      customer_portal_approve_saved_quote: {
        Args: { p_email: string; p_numero_pedido: string; p_quote_id: string }
        Returns: Json
      }
      customer_portal_auth_user: { Args: { p_email: string }; Returns: string }
      customer_portal_order_scope: {
        Args: { p_email: string; p_ordem_id: string }
        Returns: {
          cliente_id: string
          cliente_nome: string
          empresa_id: string
          empresa_nome: string
          equipamento: string
          orcamento_id: string
          quote_numero: string
          quote_status: string
        }[]
      }
      customer_portal_report: { Args: { p_email: string }; Returns: Json }
      customer_portal_report_for_customer: {
        Args: { p_cliente_id: string; p_empresa_id: string }
        Returns: Json
      }
      definir_permissoes_usuario: {
        Args: { p_empresa_id: string; p_permissoes: Json; p_user_id: string }
        Returns: number
      }
      empresa_sem_membros: { Args: { _empresa_id: string }; Returns: boolean }
      empresas_sem_precos: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      excluir_orcamento_rejeitado: {
        Args: { p_empresa_id: string; p_orcamento_id: string }
        Returns: string
      }
      excluir_orcamento_sem_financeiro: {
        Args: { p_empresa_id: string; p_orcamento_id: string }
        Returns: string
      }
      excluir_ordem_servico: {
        Args: { p_empresa_id: string; p_ordem_id: string }
        Returns: string
      }
      gerar_proximo_numero_cotacao: {
        Args: { p_empresa_id: string }
        Returns: string
      }
      gerar_proximo_numero_ordem: {
        Args: { p_empresa_id: string }
        Returns: string
      }
      get_convite_by_token: {
        Args: { p_token: string }
        Returns: {
          email: string
          empresa_id: string
          empresa_nome: string
          expires_at: string
          id: string
          role: string
        }[]
      }
      get_empresa_public_info: {
        Args: { p_empresa_id: string }
        Returns: {
          cnpj: string
          email: string
          logo_url: string
          nome: string
          razao_social: string
          telefone: string
          tipo_identificacao: string
        }[]
      }
      get_user_empresa_id: { Args: Record<PropertyKey, never>; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      ignorar_transacoes_plaid: {
        Args: { p_empresa_id: string; p_ids: string[]; p_ignorar: boolean }
        Returns: number
      }
      is_empresa_owner: { Args: { _empresa_id: string }; Returns: boolean }
      limpar_itens_duplicados: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ordem_publica_equipamento: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      ordem_publica_numero: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      permissoes_validas: { Args: { p: Json }; Returns: boolean }
      pode_gerenciar_usuario: { Args: { _user_id: string }; Returns: boolean }
      publicar_follow_up: {
        Args: { p_update_id: string; p_user_id: string }
        Returns: string
      }
      registrar_acesso_publico: {
        Args: {
          p_empresa?: string
          p_ip?: string
          p_nome?: string
          p_numero_ordem: string
          p_telefone: string
          p_user_agent?: string
        }
        Returns: string
      }
      registrar_atividade: {
        Args: {
          p_descricao: string
          p_entidade_id?: string
          p_entidade_tipo?: string
          p_metadados?: Json
          p_tipo: string
        }
        Returns: string
      }
      salvar_cotacao_compra: {
        Args: {
          p_empresa_id: string
          p_fornecedores: string[]
          p_id: string
          p_itens: Json
          p_observacoes: string
          p_prazo: string
        }
        Returns: string
      }
      user_belongs_to_empresa: {
        Args: { _empresa_id: string }
        Returns: boolean
      }
      vincular_conta_plaid: {
        Args: {
          p_account_id: string
          p_conta_bancaria_id: string
          p_empresa_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "gestor" | "operador"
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
      app_role: ["admin", "gestor", "operador"],
    },
  },
} as const
