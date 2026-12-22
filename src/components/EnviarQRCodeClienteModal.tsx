import { CompanyText, companyUiText, companyUiFormat } from "@/components/CompanyText";
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { Copy, Check, Download, Mail, Plus, Send, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useClientes } from "@/hooks/use-clientes";
import { useEmpresa } from "@/contexts/EmpresaContext";
import { supabase } from "@/integrations/supabase/client";
import { followUpKey, publicOrderQuery } from "@/lib/follow-up";
import { supportsFollowUp } from "@/lib/company-features";

interface EnviarQRCodeClienteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  numeroOrdem: string;
  clienteNome: string;
}

export function EnviarQRCodeClienteModal({
  open,
  onOpenChange,
  numeroOrdem,
  clienteNome,
}: EnviarQRCodeClienteModalProps) {
  const { toast } = useToast();
  const { clientes, adicionarEmail } = useClientes();
  const { empresaAtual } = useEmpresa();

  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [emailsSelecionados, setEmailsSelecionados] = useState<string[]>([]);
  const [novoEmail, setNovoEmail] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [copiado, setCopiado] = useState(false);

  // MEC HYDRO: o link também leva a chave que libera o acompanhamento (Service Updates) para o cliente
  const [followKey, setFollowKey] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setFollowKey(null);
    if (open && empresaAtual?.id && supportsFollowUp(empresaAtual.nome)) {
      followUpKey(empresaAtual.id, numeroOrdem).then((key) => { if (active) setFollowKey(key); });
    }
    return () => { active = false; };
  }, [open, empresaAtual?.id, empresaAtual?.nome, numeroOrdem]);
  const link =
    `${window.location.origin}/ordem/${encodeURIComponent(numeroOrdem)}` +
    publicOrderQuery(empresaAtual?.id, followKey);

  const clienteEncontrado = useMemo(
    () => clientes.find((c) => c.nome === clienteNome) || null,
    [clientes, clienteNome]
  );

  const emailsDisponiveis = useMemo(() => {
    const emails: string[] = [];
    if (clienteEncontrado?.email) emails.push(clienteEncontrado.email);
    if (clienteEncontrado?.emails_adicionais) {
      emails.push(...(clienteEncontrado.emails_adicionais as string[]));
    }
    return [...new Set(emails.filter(Boolean))];
  }, [clienteEncontrado]);

  useEffect(() => {
    if (!open) {
      setNovoEmail("");
      setEnviando(false);
      setCopiado(false);
      return;
    }
    setEmailsSelecionados(emailsDisponiveis);
    QRCode.toDataURL(link, { width: 600, margin: 2, errorCorrectionLevel: "M" })
      .then(setQrDataUrl)
      .catch((err) => console.error("Erro ao gerar QR Code:", err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, link, emailsDisponiveis.join(",")]);

  const toggleEmail = (email: string) => {
    setEmailsSelecionados((prev) =>
      prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email]
    );
  };

  const handleAdicionarEmail = async () => {
    const email = novoEmail.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast({ title: companyUiText("E-mail inválido"), description: companyUiText("Informe um e-mail válido"), variant: "destructive" });
      return;
    }
    if (emailsSelecionados.includes(email)) {
      setNovoEmail("");
      return;
    }
    // Salva no cadastro do cliente quando possível
    if (clienteEncontrado && !emailsDisponiveis.includes(email)) {
      try {
        await adicionarEmail(clienteEncontrado.id, email);
      } catch {
        // hook já exibe o toast de erro
      }
    }
    setEmailsSelecionados((prev) => [...prev, email]);
    setNovoEmail("");
  };

  const handleCopiarLink = async () => {
    await navigator.clipboard.writeText(link);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `qrcode-${numeroOrdem}.png`;
    a.click();
  };

  const handleEnviar = async () => {
    if (emailsSelecionados.length === 0) {
      toast({
        title: companyUiText("Selecione um e-mail"),
        description: companyUiText("Escolha ao menos um destinatário"),
        variant: "destructive",
      });
      return;
    }
    setEnviando(true);
    try {
      const { data, error } = await supabase.functions.invoke("enviar-qrcode-cliente", {
        body: {
          empresaId: empresaAtual?.id,
          numeroOrdem,
          emails: emailsSelecionados,
          origin: window.location.origin,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({
        title: companyUiText("QR Code enviado"),
        description: companyUiFormat("Enviado para {{0}} destinatário(s)", [emailsSelecionados.length]),
      });
      onOpenChange(false);
    } catch (err: any) {
      console.error("Erro ao enviar QR Code:", err);
      toast({
        title: companyUiText("Erro ao enviar"),
        description: err?.message || "Não foi possível enviar o e-mail",
        variant: "destructive",
      });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle><CompanyText text={"Enviar QR Code ao cliente"} /></DialogTitle>
          <DialogDescription>
            
            <CompanyText text={"O cliente acompanha o andamento do serviço da ordem"} /> {numeroOrdem}  <CompanyText text={"e, ao finalizar, acessa o laudo técnico pelo mesmo QR Code."} />
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-col items-center gap-3">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt={`QR Code ${numeroOrdem}`} className="w-44 h-44 rounded-lg border bg-white p-2" />
            ) : (
              <div className="w-44 h-44 rounded-lg border bg-muted flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            )}
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={handleDownload} disabled={!qrDataUrl}>
                <Download className="w-4 h-4 mr-2" />
                
                <CompanyText text={"Baixar PNG"} />
              </Button>
              <Button variant="outline" size="sm" onClick={handleCopiarLink}>
                {copiado ? <Check className="w-4 h-4 mr-2" /> : <Copy className="w-4 h-4 mr-2" />}
                
                <CompanyText text={"Copiar link"} />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground break-all text-center">{link}</p>
          </div>

          <Separator />

          <div className="space-y-3">
            <Label className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-muted-foreground" />
              
              <CompanyText text={"Destinatários"} />
            </Label>

            {emailsSelecionados.length === 0 && emailsDisponiveis.length === 0 && (
              <p className="text-sm text-muted-foreground">
                
                <CompanyText text={"Nenhum e-mail cadastrado para este cliente. Adicione um abaixo."} />
              </p>
            )}

            <div className="space-y-2">
              {[...new Set([...emailsDisponiveis, ...emailsSelecionados])].map((email) => (
                <div key={email} className="flex items-center gap-2">
                  <Checkbox
                    id={`qr-email-${email}`}
                    checked={emailsSelecionados.includes(email)}
                    onCheckedChange={() => toggleEmail(email)}
                  />
                  <label htmlFor={`qr-email-${email}`} className="text-sm cursor-pointer">
                    {email}
                  </label>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <Input
                placeholder="novo@email.com"
                value={novoEmail}
                onChange={(e) => setNovoEmail(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAdicionarEmail();
                  }
                }}
              />
              <Button variant="outline" size="icon" onClick={handleAdicionarEmail}>
                <Plus className="w-4 h-4" />
              </Button>
            </div>
          </div>

          <Button className="w-full" onClick={handleEnviar} disabled={enviando}>
            {enviando ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                
                <CompanyText text={"Enviando..."} />
              </>
            ) : (
              <>
                <Send className="w-4 h-4 mr-2" />
                
                <CompanyText text={"Enviar por e-mail"} />
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
