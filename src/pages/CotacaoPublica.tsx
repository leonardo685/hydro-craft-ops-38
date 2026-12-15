import { CompanyText, companyUiText, companyUiFormat } from "@/components/CompanyText";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { createCotacaoPublicaClient } from "@/integrations/supabase/cotacaoPublicaClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { CheckCircle2, Wrench, Package } from "lucide-react";

export default function CotacaoPublica() {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [forn, setForn] = useState<any>(null);
  const [cotacao, setCotacao] = useState<any>(null);
  const [itens, setItens] = useState<any[]>([]);
  const [propostas, setPropostas] = useState<
    Record<string, { preco: string; prazo: string; obs: string; tipo: "peca" | "usinagem"; descricao_alternativa: string }>
  >({});
  const [obsGeral, setObsGeral] = useState("");
  const [empresa, setEmpresa] = useState<any>(null);

  // Cliente que envia o token no header — necessário para as políticas de RLS
  const supabase = useMemo(() => createCotacaoPublicaClient(token || ""), [token]);

  useEffect(() => {
    if (!token) return;
    (async () => {
      setLoading(true);
      try {
        const { data: f } = await supabase
          .from("cotacao_fornecedores")
          .select("*")
          .eq("token_publico", token)
          .maybeSingle();
        if (!f) {
          setLoading(false);
          return;
        }
        setForn(f);
        setObsGeral(f.observacao_resposta || "");

        const [c, i, p] = await Promise.all([
          supabase.from("cotacoes").select("*").eq("id", f.cotacao_id).single(),
          supabase.from("cotacao_itens").select("*").eq("cotacao_id", f.cotacao_id).order("created_at"),
          supabase.from("cotacao_propostas").select("*").eq("cotacao_fornecedor_id", f.id),
        ]);
        setCotacao(c.data);
        setItens(i.data || []);

        // se cotacao tem empresa_id, buscar info pública
        if (c.data?.empresa_id) {
          const { data: emp } = await supabase.rpc("get_empresa_public_info", { p_empresa_id: c.data.empresa_id });
          setEmpresa(Array.isArray(emp) ? emp[0] : emp);
        }

        const map: Record<string, any> = {};
        (p.data || []).forEach((pr: any) => {
          map[pr.cotacao_item_id] = {
            preco: pr.preco_unitario != null ? String(pr.preco_unitario) : "",
            prazo: pr.prazo_entrega_dias != null ? String(pr.prazo_entrega_dias) : "",
            obs: pr.observacao || "",
            tipo: (pr.tipo as "peca" | "usinagem") || "peca",
            descricao_alternativa: pr.descricao_alternativa || "",
          };
        });
        setPropostas(map);
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const setProp = (
    itemId: string,
    k: "preco" | "prazo" | "obs" | "tipo" | "descricao_alternativa",
    v: string,
  ) => {
    setPropostas((prev) => ({
      ...prev,
      [itemId]: {
        preco: "",
        prazo: "",
        obs: "",
        tipo: "peca",
        descricao_alternativa: "",
        ...prev[itemId],
        [k]: v as any,
      },
    }));
  };

  const toggleUsinagem = (itemId: string) => {
    setPropostas((prev) => {
      const cur = prev[itemId] || { preco: "", prazo: "", obs: "", tipo: "peca", descricao_alternativa: "" };
      return {
        ...prev,
        [itemId]: { ...cur, tipo: cur.tipo === "usinagem" ? "peca" : "usinagem" },
      };
    });
  };

  const handleEnviar = async () => {
    if (!forn) return;
    setSaving(true);
    try {
      // upsert manual por (forn_id, item_id)
      const rows = itens
        .map((it) => {
          const p = propostas[it.id];
          if (!p || (!p.preco && !p.prazo && !p.obs && p.tipo !== "usinagem")) return null;
          return {
            cotacao_fornecedor_id: forn.id,
            cotacao_item_id: it.id,
            preco_unitario: p.preco ? Number(p.preco.replace(",", ".")) : null,
            prazo_entrega_dias: p.prazo ? parseInt(p.prazo) : null,
            observacao: p.obs || null,
            tipo: p.tipo || "peca",
            descricao_alternativa: p.tipo === "usinagem" ? (p.descricao_alternativa || null) : null,
          };
        })
        .filter(Boolean) as any[];

      if (rows.length === 0) {
        toast.error(companyUiText("Preencha pelo menos um item"));
        setSaving(false);
        return;
      }

      const { error } = await supabase
        .from("cotacao_propostas")
        .upsert(rows, { onConflict: "cotacao_fornecedor_id,cotacao_item_id" });
      if (error) throw error;

      await supabase
        .from("cotacao_fornecedores")
        .update({
          respondido_em: new Date().toISOString(),
          observacao_resposta: obsGeral || null,
        })
        .eq("id", forn.id);

      toast.success(companyUiText("Proposta enviada com sucesso!"));
      setForn({ ...forn, respondido_em: new Date().toISOString() });
    } catch (e: any) {
      toast.error("Erro ao enviar: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin h-10 w-10 border-b-2 border-primary rounded-full" />
      </div>
    );
  }

  if (!forn || !cotacao) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardContent className="text-center py-12">
            <p className="text-lg font-semibold mb-2"><CompanyText text={"Link inválido"} /></p>
            <p className="text-sm text-muted-foreground"><CompanyText text={"Esta cotação não existe ou expirou."} /></p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30 py-8 px-4">
      <div className="max-w-4xl mx-auto space-y-4">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle><CompanyText text={"Cotação"} /> {cotacao.numero}</CardTitle>
                <p className="text-sm text-muted-foreground mt-1">
                  {empresa?.razao_social || empresa?.nome || "Solicitação de cotação"}
                </p>
              </div>
              {forn.respondido_em && (
                <Badge variant="default" className="gap-1">
                  <CheckCircle2 className="h-3 w-3" />  <CompanyText text={"Já respondida"} />
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <span className="text-muted-foreground"><CompanyText text={"Fornecedor:"} /> </span>
              <span className="font-medium">{forn.fornecedor_nome}</span>
            </div>
            {cotacao.observacoes && (
              <div>
                <span className="text-muted-foreground"><CompanyText text={"Observações:"} /> </span>
                {cotacao.observacoes}
              </div>
            )}
            <div className="text-xs text-muted-foreground">
              
              <CompanyText text={"Condição de pagamento esperada:"} /> {forn.prazo_pagamento_dias || 28}  <CompanyText text={"dias"} />
              {cotacao.prazo_resposta && companyUiFormat(" · Responder até {{0}}", [new Date(cotacao.prazo_resposta).toLocaleDateString("pt-BR")])}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base"><CompanyText text={"Itens — informe seu preço"} /></CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead className="w-20 text-right"><CompanyText text={"Qtd"} /></TableHead>
                  <TableHead className="w-40"><CompanyText text={"Tipo"} /></TableHead>
                  <TableHead className="w-32"><CompanyText text={"Preço unitário"} /></TableHead>
                  <TableHead className="w-28"><CompanyText text={"Prazo (dias)"} /></TableHead>
                  <TableHead><CompanyText text={"Obs."} /></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itens.map((it) => {
                  const prop = propostas[it.id];
                  const isUsinagem = prop?.tipo === "usinagem";
                  return (
                  <TableRow key={it.id}>
                    <TableCell className="font-medium">
                      {it.descricao}
                      {isUsinagem && (
                        <div className="mt-2">
                          <Input
                            placeholder={companyUiText("Descreva a usinagem proposta (ex: torneamento + retífica, material X)")}
                            value={prop?.descricao_alternativa || ""}
                            onChange={(e) => setProp(it.id, "descricao_alternativa", e.target.value)}
                          />
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {Number(it.quantidade)} {it.unidade}
                    </TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        size="sm"
                        variant={isUsinagem ? "default" : "outline"}
                        className="w-full gap-1"
                        onClick={() => toggleUsinagem(it.id)}
                        title={companyUiText("Marque se você não tem a peça pronta e propõe usinar")}
                      >
                        {isUsinagem ? <Wrench className="h-3 w-3" /> : <Package className="h-3 w-3" />}
                        {isUsinagem ? companyUiText("Usinagem") : companyUiText("Peça pronta")}
                      </Button>
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="0,00"
                        value={propostas[it.id]?.preco || ""}
                        onChange={(e) => setProp(it.id, "preco", e.target.value)}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        placeholder="0"
                        value={propostas[it.id]?.prazo || ""}
                        onChange={(e) => setProp(it.id, "prazo", e.target.value)}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        placeholder={companyUiText("opcional")}
                        value={propostas[it.id]?.obs || ""}
                        onChange={(e) => setProp(it.id, "obs", e.target.value)}
                      />
                    </TableCell>
                  </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6 space-y-4">
            <div>
              <Label><CompanyText text={"Observações gerais (validade da proposta, frete, etc.)"} /></Label>
              <Textarea
                value={obsGeral}
                onChange={(e) => setObsGeral(e.target.value)}
                rows={3}
                placeholder={companyUiText("Ex: proposta válida por 15 dias, frete CIF, etc.")}
              />
            </div>
            <Button onClick={handleEnviar} disabled={saving} className="w-full" size="lg">
              {saving ? companyUiText("Enviando...") : forn.respondido_em ? companyUiText("Atualizar proposta") : companyUiText("Enviar proposta")}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}