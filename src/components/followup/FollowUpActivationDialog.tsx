import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { RecipientPicker } from "./RecipientPicker";
import { callFollowUp } from "@/lib/follow-up";

interface Props {
  open: boolean;
  empresaId: string;
  ordemId?: string;
  recebimentoId?: number;
  clienteId?: string | null;
  clienteNome?: string | null;
  numeroOrdem?: string;
  onDone: (enabled: boolean) => void;
}

/** Shown after a new US service is saved: "Would you like to enable follow-up for this service?" */
export function FollowUpActivationDialog({ open, empresaId, ordemId, recebimentoId, clienteId, clienteNome, numeroOrdem, onDone }: Props) {
  const [emails, setEmails] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (open) setEmails([]); }, [open]);

  const confirm = async () => {
    if (!emails.length) return toast.error("Select at least one recipient");
    setSaving(true);
    try {
      const r = await callFollowUp<{ initial: { status: string; error?: string } }>({ action: "activate", empresaId, ordemId, recebimentoId, emails });
      if (r.initial?.status === "sent") toast.success("Follow Up enabled and welcome email sent");
      else toast.warning("Follow Up enabled, but the email could not be sent. You can resend it from Follow Up.");
      onDone(true);
    } catch (e) {
      toast.error((e as Error).message || "Could not enable Follow Up");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !saving) onDone(false); }}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Would you like to enable follow-up for this service?</DialogTitle>
          <DialogDescription>
            {numeroOrdem ? `Work Order ${numeroOrdem}. ` : ""}Selected recipients will receive the QR Code and every published update.
          </DialogDescription>
        </DialogHeader>
        <RecipientPicker clienteId={clienteId} clienteNome={clienteNome} selected={emails} onChange={setEmails} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onDone(false)} disabled={saving}>Cancel</Button>
          <Button onClick={confirm} disabled={saving || !emails.length}>
            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Confirm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
