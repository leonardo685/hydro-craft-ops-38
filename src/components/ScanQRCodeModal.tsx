import { CompanyText, companyUiText, companyUiFormat } from "@/components/CompanyText";
import { expectedPaymentDate, quoteServiceCategoryId } from '@/lib/delivery-billing';
import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Html5Qrcode } from "html5-qrcode";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Search, FileCheck2, FileText, Wrench, Camera, ArrowLeft, Activity } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useEmpresa } from "@/contexts/EmpresaContext";
import { completionStatus, hasFiscalBilling, supportsQuoteDelivery, usesShippingOrder } from "@/lib/company-features";
import { normalizeQuoteNumber, quoteDeliveryPhotoPath, quoteDeliveryTarget } from "@/lib/quote-delivery";
import { Label } from "@/components/ui/label";
import { quoteCardValues } from "@/lib/quote-card-values";
import { DeliverySignature } from '@/components/DeliverySignature';
import { EnviarAssinaturaEntregaModal } from '@/components/EnviarAssinaturaEntregaModal';
import { deliverySignatureURL, saveDeliverySignature, saveQuoteDeliverySignature } from '@/lib/delivery-signature';
import { PenLine, Download, Mail } from 'lucide-react';
import { loadDeliveryReceiptData, loadQuoteDeliveryReceiptData, gerarComprovanteEntregaPDF, deliveryReceiptFilename } from '@/lib/delivery-receipt-pdf';
import { STATUS_APROVADO_INVOICE } from '@/lib/quote-filename';
import { captureQRPhoto } from '@/lib/qr-photo-capture';
import { openPublicReport } from '@/lib/follow-up';

interface ScanQRCodeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type OrdemInfo = {
  numero: string;
  ordemId: string | null;
  cliente?: string;
  clienteId?: string | null;
  equipamento?: string;
  temLaudo: boolean;
  orcamentoId: string | null;
  /** Delivery recorded on the quote itself: it has no service order. */
  porOrcamento?: boolean;
  documentoEntrega?: string | null;
  assinatura?: string | null;
  assinaturaData?: string | null;
};

const SCANNER_ID = "qr-internal-scanner-region";
const PHOTO_SCANNER_ID = "qr-photo-scanner-region";

const normalizarNumero = (raw: string): string => {
  const t = raw.trim().toUpperCase();
  const m = t.match(/MH-?(\d+)-(\d{2})/i);
  if (m) return `MH-${m[1].replace(/^0+(?=\d{3})/, "").padStart(3, "0")}-${m[2]}`;
  const d = t.match(/^(\d+)$/);
  if (d) {
    const ano = String(new Date().getFullYear()).slice(-2);
    return `MH-${d[1].replace(/^0+(?=\d{3})/, "").padStart(3, "0")}-${ano}`;
  }
  return t;
};

export function ScanQRCodeModal({ open, onOpenChange }: ScanQRCodeModalProps) {
  const navigate = useNavigate();
  const { empresaAtual } = useEmpresa();
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handlingRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [capturingPhoto, setCapturingPhoto] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [manual, setManual] = useState("");
  const [quoteNumber, setQuoteNumber] = useState("");
  const [orderChoices, setOrderChoices] = useState<{ quote: string; numeros: string[] } | null>(null);
  const [info, setInfo] = useState<OrdemInfo | null>(null);
  const [signing, setSigning] = useState(false);
  const [savingSignature, setSavingSignature] = useState(false);
  const [signaturePreview, setSignaturePreview] = useState<string | null>(null);
  const [signatureEmailOpen, setSignatureEmailOpen] = useState(false);

  useEffect(() => { setSigning(false); setSignaturePreview(null); setSignatureEmailOpen(false); }, [info?.ordemId, info?.orcamentoId, open]);
  useEffect(() => {
    let active = true;
    if (info?.assinatura) deliverySignatureURL(info.assinatura).then(url => { if (active) setSignaturePreview(url); }).catch(() => toast.error('Could not load signature'));
    return () => { active = false; };
  }, [info?.assinatura]);

  /** What the photo and signature are saved on: the service order, or the quote when it has none. */
  const deliveryTarget = info?.porOrcamento ? info.orcamentoId : info?.ordemId;
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [receiptEmail, setReceiptEmail] = useState('');
  const buildReceipt = async () => {
    const data = info!.porOrcamento
      ? await loadQuoteDeliveryReceiptData(empresaAtual as any, info!.orcamentoId!)
      : await loadDeliveryReceiptData(empresaAtual as any, info!.ordemId!);
    return { data, blob: await gerarComprovanteEntregaPDF(data) };
  };
  const downloadReceipt = async () => {
    if (!deliveryTarget || !empresaAtual) return;
    setReceiptBusy(true);
    try {
      const { data, blob } = await buildReceipt();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = deliveryReceiptFilename(data);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e: any) { toast.error(e?.message || 'Could not create delivery receipt'); }
    finally { setReceiptBusy(false); }
  };
  const emailReceipt = async () => {
    const emails = receiptEmail.split(/[,;\s]+/).map(e => e.trim()).filter(e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
    if (!emails.length) return toast.error('Enter a valid email');
    if (!info || !deliveryTarget || !empresaAtual) return;
    setReceiptBusy(true);
    try {
      const { data, blob } = await buildReceipt();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      const { error } = await supabase.functions.invoke('enviar-documento-orcamento', { body: {
        empresaId: empresaAtual.id, orcamentoIds: [], ...(info.porOrcamento ? { orcamentoEntregaId: info.orcamentoId } : { ordemId: info.ordemId }), tipo: 'delivery', numero: data.numeroOrdem || `Quote ${data.quoteNumero}`,
        clienteNome: data.cliente || '', empresaNome: empresaAtual.nome, assinatura: true, emails, mensagem: '', assunto: [usesShippingOrder(empresaAtual.nome) && data.shippingOrder ? `Shipping Order ${data.shippingOrder}` : '', info.equipamento || ''].filter(Boolean).join(' - '),
        nomeArquivo: deliveryReceiptFilename(data), pdfBase64: btoa(bin),
      } });
      if (error) throw error;
      toast.success('Delivery receipt sent');
      setReceiptEmail('');
    } catch (e: any) { toast.error(e?.message || 'Could not send email'); }
    finally { setReceiptBusy(false); }
  };

  const saveSignature = async (image: Blob) => {
    if (!info || !deliveryTarget || !empresaAtual?.id) return;
    setSavingSignature(true);
    try {
      const result = info.porOrcamento
        ? await saveQuoteDeliverySignature(empresaAtual.id, info.orcamentoId!, image)
        : await saveDeliverySignature(empresaAtual.id, info.ordemId!, image);
      setInfo(current => current ? { ...current, assinatura: result.path, assinaturaData: result.date } : current);
      setSigning(false);
      toast.success('Customer signature saved');
    } catch (error: any) { toast.error(error?.message || 'Could not save signature'); }
    finally { setSavingSignature(false); }
  };

  useEffect(() => {
    if (!open) {
      setInfo(null);
      setManual("");
      setQuoteNumber("");
      setOrderChoices(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open || info) return;
    let cancelled = false;
    const start = async () => {
      try {
        await new Promise((r) => setTimeout(r, 50));
        if (cancelled) return;
        const instance = new Html5Qrcode(SCANNER_ID);
        scannerRef.current = instance;
        await instance.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 250, height: 250 } },
          async (decoded) => {
            if (handlingRef.current) return;
            handlingRef.current = true;
            await buscar(decoded);
            handlingRef.current = false;
          },
          () => {}
        );
        if (cancelled) await instance.stop().catch(() => {});
      } catch (err) {
        console.error("Erro ao iniciar câmera:", err);
        toast.error(companyUiText("Não foi possível acessar a câmera. Use a busca manual."));
      }
    };
    start();
    return () => {
      cancelled = true;
      const inst = scannerRef.current;
      if (inst) {
        inst.stop().catch(() => {}).finally(() => {
          try { inst.clear(); } catch { /* noop */ }
          scannerRef.current = null;
        });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, info]);

  const buscarOrcamento = async (raw: string) => {
    const numero = normalizeQuoteNumber(raw);
    if (!numero || !empresaAtual?.id || !supportsQuoteDelivery(empresaAtual.nome)) return;
    setLoading(true);
    setOrderChoices(null);
    try {
      const { data: quotes, error } = await (supabase as any)
        .from("orcamentos")
        .select("id, numero, cliente_id, cliente_nome, equipamento, assunto_proposta, ordem_servico_id, documento_entrega_url, assinatura_entrega_path, data_assinatura_entrega")
        .eq("empresa_id", empresaAtual.id)
        .eq("numero", numero)
        .limit(2);
      if (error) throw error;
      if (!quotes?.length) return void toast.error(`Quote ${numero} not found`);
      if (quotes.length > 1) return void toast.error(`More than one quote is numbered ${numero}. Open it from Commercial.`);
      const quote = quotes[0];
      const { data: linked, error: linkedError } = await supabase
        .from("ordens_servico")
        .select("id, numero_ordem")
        .eq("empresa_id", empresaAtual.id)
        .or([`orcamento_id.eq.${quote.id}`, quote.ordem_servico_id ? `id.eq.${quote.ordem_servico_id}` : ""].filter(Boolean).join(","));
      if (linkedError) throw linkedError;
      const target = quoteDeliveryTarget(linked || []);
      if (target.kind === "choose") return void setOrderChoices({ quote: quote.numero, numeros: target.numeros });
      if (target.kind === "order") return void (await buscar(target.numero));
      setInfo({
        numero: quote.numero,
        ordemId: null,
        cliente: quote.cliente_nome,
        clienteId: quote.cliente_id,
        equipamento: quote.assunto_proposta || quote.equipamento,
        temLaudo: false,
        orcamentoId: quote.id,
        porOrcamento: true,
        documentoEntrega: quote.documento_entrega_url,
        assinatura: quote.assinatura_entrega_path,
        assinaturaData: quote.data_assinatura_entrega,
      });
    } catch (err) {
      console.error(err);
      toast.error("Could not search for this quote");
    } finally {
      setLoading(false);
    }
  };

  const buscar = async (raw: string) => {
    const numero = normalizarNumero(raw);
    if (!numero || !empresaAtual?.id) return;
    setLoading(true);
    setOrderChoices(null);
    try {
      const { data: ordens } = await supabase
        .from("ordens_servico")
        .select("id, cliente_id, cliente_nome, equipamento, orcamento_id, documento_entrega_url, assinatura_entrega_path, data_assinatura_entrega")
        .eq("empresa_id", empresaAtual.id)
        .eq("numero_ordem", numero)
        .limit(1);
      const ordem: any = ordens?.[0];

      let temLaudo = false;
      if (ordem) {
        const { data: testes } = await supabase
          .from("testes_equipamentos")
          .select("id")
          .eq("empresa_id", empresaAtual.id)
          .eq("ordem_servico_id", ordem.id)
          .limit(1);
        temLaudo = !!testes?.length;
      }

      let orcamentoId: string | null = ordem?.orcamento_id || null;
      if (!orcamentoId) {
        const { data: orcs } = await supabase
          .from("orcamentos")
          .select("id")
          .eq("empresa_id", empresaAtual.id)
          .eq("ordem_referencia", numero)
          .order("created_at", { ascending: false })
          .limit(1);
        orcamentoId = orcs?.[0]?.id || null;
      }

      if (!ordem && !orcamentoId) {
        toast.error(companyUiFormat("Ordem {{0}} não encontrada", [numero]));
        return;
      }

      setInfo({
        numero,
        ordemId: ordem?.id || null,
        cliente: ordem?.cliente_nome,
        clienteId: ordem?.cliente_id,
        equipamento: ordem?.equipamento,
        temLaudo,
        orcamentoId,
        documentoEntrega: ordem?.documento_entrega_url,
        assinatura: ordem?.assinatura_entrega_path,
        assinaturaData: ordem?.data_assinatura_entrega,
      });
    } catch (err) {
      console.error(err);
      toast.error(companyUiText("Erro ao buscar ordem"));
    } finally {
      setLoading(false);
    }
  };

  const capturarELerFoto = async () => {
    if (capturingPhoto || loading || handlingRef.current) return;
    setCapturingPhoto(true);
    handlingRef.current = true;
    const photoScanner = new Html5Qrcode(PHOTO_SCANNER_ID, false);
    try {
      const photo = await captureQRPhoto(SCANNER_ID);
      let decoded: string;
      try {
        decoded = await photoScanner.scanFile(photo, false);
      } finally {
        try { photoScanner.clear(); } catch { /* noop */ }
      }
      await buscar(decoded);
    } catch (error) {
      console.error("Erro ao ler foto do QR Code:", error);
      const message = error instanceof Error && error.message.startsWith("A câmera")
        ? error.message
        : "Não foi possível identificar o QR Code na foto. Aproxime a câmera, evite reflexos e tente novamente.";
      toast.error(message);
    } finally {
      handlingRef.current = false;
      setCapturingPhoto(false);
    }
  };

  const ir = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  const abrirLaudo = async () => {
    if (!info?.temLaudo) return toast.error(companyUiText("Laudo indisponível"));
    try { await openPublicReport(empresaAtual, info.numero, info.ordemId); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Unable to open the report.'); }
  };
  const abrirOrcamento = () => {
    if (!info?.orcamentoId) return toast.error(companyUiText("Orçamento indisponível"));
    ir(`/orcamentos/novo?editId=${info.orcamentoId}`);
  };
  const abrirOS = () => {
    if (!info?.ordemId) return toast.error(companyUiText("Ordem de serviço indisponível"));
    ir(`/visualizar-ordem-servico/${info.ordemId}`);
  };

  const enviarDocumento = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !info || !deliveryTarget || !empresaAtual?.id) return;
    if (!file.type.startsWith("image/")) return toast.error(companyUiText("Envie apenas uma foto do serviço entregue"));
    if (file.size > 20 * 1024 * 1024) return toast.error(companyUiText("Arquivo muito grande (máx. 20MB)"));
    setUploading(true);
    try {
      const empresaId = empresaAtual.id;
      const agora = new Date().toISOString();
      const ext = file.name.split(".").pop() || "jpg";
      const path = info.porOrcamento ? quoteDeliveryPhotoPath(info.numero, ext) : `entregas/${info.numero}_${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("equipamentos").upload(path, file, { contentType: file.type });
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from("equipamentos").getPublicUrl(path);
      const url = urlData.publicUrl;

      const finalizar = !hasFiscalBilling(empresaAtual.nome);
      if (info.porOrcamento) {
        // No service order: the photo and its date belong to the company's own quote.
        const { data: saved, error } = await (supabase as any)
          .from("orcamentos")
          .update({ documento_entrega_url: url, data_documento_entrega: agora })
          .eq("id", info.orcamentoId)
          .eq("empresa_id", empresaId)
          .select("id");
        if (error) throw error;
        if (!saved?.length) throw new Error("Quote not found in this company");
      } else {
        const { error } = await supabase
          .from("ordens_servico")
          .update({
            documento_entrega_url: url,
            data_documento_entrega: agora,
            ...(finalizar ? { status: completionStatus(empresaAtual.nome, null, info.orcamentoId), data_finalizacao: agora } : {}),
          } as any)
          .eq("id", info.ordemId)
          .eq("empresa_id", empresaId);
        if (error) throw error;

        const { data: ordemRow } = await supabase
          .from("ordens_servico").select("recebimento_id").eq("id", info.ordemId).eq("empresa_id", empresaId).maybeSingle();
        await supabase.from("fotos_equipamentos").insert({
          ordem_servico_id: info.ordemId,
          recebimento_id: ordemRow?.recebimento_id ?? null,
          arquivo_url: url,
          nome_arquivo: `Serviço entregue - ${info.numero}.${ext}`,
          legenda: "Serviço entregue",
          apresentar_orcamento: false,
          empresa_id: empresaId,
        });
      }

      let msg = "Foto da entrega salva";
      if (finalizar && info.orcamentoId) {
        const { data: orc } = await supabase
          .from("orcamentos").select("*").eq("id", info.orcamentoId).eq("empresa_id", empresaId).maybeSingle();
        if (orc && STATUS_APROVADO_INVOICE.includes(orc.status)) {
          const { error: oErr } = await supabase
            .from("orcamentos").update({ status: "finalizado", data_entrega: agora.slice(0, 10) }).eq("id", orc.id).eq("empresa_id", empresaId);
          if (oErr) throw oErr;
        }
        if (orc && STATUS_APROVADO_INVOICE.includes(orc.status) && orc.status !== "finalizado") {
          const { value, salesTax } = quoteCardValues(orc as any, empresaAtual.nome);
          const { data: contas } = await supabase
            .from("contas_bancarias").select("nome").eq("empresa_id", empresaId).eq("ativo", true).order("nome").limit(1);
          const { error: lErr } = await supabase.from("lancamentos_financeiros").insert({
            tipo: "entrada",
            descricao: `Invoice ${String(orc.numero).replace("/", "-")} - ${orc.cliente_nome}${info.porOrcamento ? "" : ` (${info.numero})`}`,
            valor: Math.round((value + salesTax) * 100) / 100,
            conta_bancaria: contas?.[0]?.nome || "A definir",
            fornecedor_cliente: orc.cliente_nome,
            data_emissao: agora,
            data_esperada: `${expectedPaymentDate(agora, orc.condicao_pagamento)}T12:00:00`,
            categoria_id: quoteServiceCategoryId(orc.observacoes),
            data_realizada: null,
            pago: false,
            forma_pagamento: "a_vista",
            empresa_id: empresaId,
          });
          if (lErr) throw lErr;
          msg = "Entrega registrada: orçamento finalizado e lançamento financeiro criado";
        } else if (orc) {
          msg = "Foto salva (orçamento já estava finalizado)";
        }
      }
      setInfo({ ...info, documentoEntrega: url });
      toast.success(msg);
    } catch (err: any) {
      console.error(err);
      toast.error("Erro ao salvar entrega: " + (err?.message || ""));
    } finally {
      setUploading(false);
    }
  };

  const Opcao = ({ icon: Icon, titulo, sub, onClick, disponivel = true }: any) => (
    <Button variant="outline"
      type="button"
      onClick={onClick}
      title={titulo}
      disabled={!disponivel}
      className="flex items-center justify-start gap-3 w-full h-auto p-4 text-left whitespace-normal"
    >
      <Icon className="w-6 h-6 text-primary shrink-0" />
      <div className="min-w-0">
        <p className="font-medium text-foreground">{titulo}</p>
        <p className="text-xs text-muted-foreground">{sub}</p>
      </div>
    </Button>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{info ? (info.porOrcamento ? `Quote ${info.numero}` : companyUiFormat("Ordem {{0}}", [info.numero])) : companyUiText("Ler QR Code do equipamento")}</DialogTitle>
          <DialogDescription>
            {info
              ? [info.cliente, info.equipamento].filter(Boolean).join(" • ") || "Escolha o que deseja abrir"
              : companyUiText("Enquadre a etiqueta, tire uma foto para ler o QR Code ou digite o número da ordem.")}
          </DialogDescription>
        </DialogHeader>

        {info ? (
          <div className="space-y-3">
            {!info.porOrcamento && <Opcao icon={FileCheck2} titulo="Laudo de teste" sub={info.temLaudo ? "Abrir laudo" : "Laudo indisponível"} disponivel={info.temLaudo} onClick={abrirLaudo} />}
            <Opcao icon={FileText} titulo="Orçamento" sub={info.orcamentoId ? "Abrir orçamento" : "Orçamento indisponível"} disponivel={!!info.orcamentoId} onClick={abrirOrcamento} />
            {!info.porOrcamento && <Opcao icon={Wrench} titulo="Ordem de serviço" sub={info.ordemId ? "Abrir ordem de serviço" : "Ordem de serviço indisponível"} disponivel={!!info.ordemId} onClick={abrirOS} />}
            <Opcao
              icon={uploading ? Loader2 : Camera}
              titulo="Foto do serviço entregue"
              sub={uploading ? "Enviando..." : info.documentoEntrega ? "Já enviado — toque para substituir" : "Anexar foto (da galeria ou tirar agora) e finalizar a entrega"}
              disponivel={!!deliveryTarget}
              onClick={() => {
                if (!deliveryTarget) return toast.error(companyUiText("Ordem de serviço indisponível"));
                if (!uploading) fileRef.current?.click();
              }}
            />
            {info.documentoEntrega && (
              <a href={info.documentoEntrega} target="_blank" rel="noreferrer" className="block text-center text-sm text-primary underline">
                
                <CompanyText text={"Ver foto da entrega"} />
              </a>
            )}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={enviarDocumento} />
            {!hasFiscalBilling(empresaAtual?.nome) && deliveryTarget && <>
              <Opcao icon={PenLine} titulo="Customer signature" sub={info.assinatura ? 'Signed' : info.numero} onClick={() => setSigning(value => !value)} />
              {signing && <DeliverySignature busy={savingSignature} onSave={saveSignature} onEmail={!info.assinatura ? () => setSignatureEmailOpen(true) : undefined} />}
              <EnviarAssinaturaEntregaModal
                open={signatureEmailOpen}
                onOpenChange={setSignatureEmailOpen}
                ordemId={info.ordemId}
                orcamentoId={info.porOrcamento ? info.orcamentoId : null}
                numeroOrdem={info.numero}
                clienteId={info.clienteId}
                clienteNome={info.cliente}
              />
              {signaturePreview && <img src={signaturePreview} alt="Customer signature" className="w-full aspect-[5/2] object-contain border rounded-md bg-[hsl(var(--signature-paper))]" />}
              {info.assinaturaData && <p className="text-sm text-muted-foreground">{new Date(info.assinaturaData).toLocaleString()}</p>}
              {info.assinatura && <div className="space-y-2 rounded-md border p-3">
                <p className="text-sm font-medium">Delivery receipt</p>
                <Button className="w-full" variant="outline" disabled={receiptBusy} title="Download delivery receipt PDF" onClick={downloadReceipt}>
                  {receiptBusy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}Download PDF
                </Button>
                <div className="flex gap-2">
                  <Input type="email" placeholder="customer@email.com" value={receiptEmail} onChange={e => setReceiptEmail(e.target.value)} disabled={receiptBusy} />
                  <Button disabled={receiptBusy || !receiptEmail.trim()} title="Email delivery receipt" onClick={emailReceipt}><Mail className="h-4 w-4" /></Button>
                </div>
              </div>}
            </>}
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setInfo(null)}>
                <ArrowLeft className="w-4 h-4 mr-1" />  <CompanyText text={"Ler outro"} />
              </Button>
              {!info.porOrcamento && <Button variant="ghost" className="flex-1" onClick={() => ir(`/processo-interno/${info.numero}`)}>
                <Activity className="w-4 h-4 mr-1" />  <CompanyText text={"Histórico"} />
              </Button>}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div id={SCANNER_ID} className="w-full overflow-hidden rounded-lg border bg-muted aspect-square" />
            <div id={PHOTO_SCANNER_ID} className="hidden" aria-hidden="true" />
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={capturarELerFoto}
              disabled={capturingPhoto || loading}
              title={companyUiText("Tirar foto da etiqueta e tentar ler o QR Code")}
              aria-label={companyUiText("Tirar foto e ler QR Code")}
            >
              {capturingPhoto ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Camera className="w-4 h-4 mr-2" />}
              {capturingPhoto ? companyUiText("Lendo foto...") : companyUiText("Tirar foto e ler QR Code")}
            </Button>
            {loading && (
              <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />  <CompanyText text={"Buscando..."} />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="scan-order-number"><CompanyText text={"Ordem de serviço"} /></Label>
              <form onSubmit={(e) => { e.preventDefault(); if (manual.trim()) buscar(manual); }} className="flex gap-2">
                <Input id="scan-order-number" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Ex: MH-001-25" disabled={loading} />
                <Button type="submit" size="icon" disabled={loading || !manual.trim()} aria-label="Search service order" title="Search service order">
                  <Search className="w-4 h-4" />
                </Button>
              </form>
            </div>
            {supportsQuoteDelivery(empresaAtual?.nome) && <div className="space-y-1.5">
              <Label htmlFor="scan-quote-number">Quote number</Label>
              <form onSubmit={(e) => { e.preventDefault(); if (quoteNumber.trim()) buscarOrcamento(quoteNumber); }} className="flex gap-2">
                <Input id="scan-quote-number" value={quoteNumber} onChange={(e) => setQuoteNumber(e.target.value)} placeholder="Ex: 0071/26" inputMode="numeric" disabled={loading} />
                <Button type="submit" size="icon" disabled={loading || !quoteNumber.trim()} aria-label="Search quote" title="Search quote">
                  <Search className="w-4 h-4" />
                </Button>
              </form>
              <p className="text-xs text-muted-foreground">For deliveries without a service order, such as a fabrication or a product sale.</p>
              {orderChoices && <div className="space-y-2 rounded-md border p-3">
                <p className="text-sm">Quote {orderChoices.quote} has more than one service order. Choose the one being delivered:</p>
                <div className="flex flex-wrap gap-2">
                  {orderChoices.numeros.map(numero => <Button key={numero} type="button" variant="outline" size="sm" disabled={loading} onClick={() => buscar(numero)}>{numero}</Button>)}
                </div>
              </div>}
            </div>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
