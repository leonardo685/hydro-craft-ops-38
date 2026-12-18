import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Download, Loader2, Phone, Printer, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import logo from '@/assets/mec-hydro-logo-novo.jpg';
import { invokeDeliverySignature } from '@/lib/delivery-signature-api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DeliverySignature } from '@/components/DeliverySignature';
import { deliveryReceiptFilename, deliveryReceiptReference, gerarComprovanteEntregaPDF, type DeliveryReceiptData } from '@/lib/delivery-receipt-pdf';
import { preparePDFPrint } from '@/lib/print-pdf';

type AccessResult = {
  success: true;
  recognized: boolean;
  signerName: string;
  signed: boolean;
  signedAt: string | null;
  signatureUrl: string | null;
  receipt: DeliveryReceiptData;
};

async function imageDataUrl(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load the saved signature');
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export default function AssinaturaEntrega() {
  const { token = '' } = useParams();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [needsName, setNeedsName] = useState(false);
  const [identified, setIdentified] = useState(false);
  const [signed, setSigned] = useState(false);
  const [signerName, setSignerName] = useState('');
  const [receipt, setReceipt] = useState<DeliveryReceiptData | null>(null);
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const access = async () => {
    if (!token || busy) return;
    setBusy(true);
    try {
      const data = await invokeDeliverySignature<any>({ action: 'access', token, phone: phone.trim(), name: name.trim() || undefined });
      if (data?.requiresName) {
        setNeedsName(true);
        toast.message('Phone not recognized. Enter your full name to continue.');
        return;
      }
      if (!data?.success) throw new Error(data?.error || 'Could not open this signing link');
      const result = data as AccessResult;
      const signature = result.signatureUrl ? await imageDataUrl(result.signatureUrl) : null;
      setReceipt({ ...result.receipt, assinaturaDataUrl: signature, dataEntrega: result.signedAt });
      setSignerName(result.signerName);
      setSigned(result.signed);
      setIdentified(true);
    } catch (error: any) {
      toast.error(error?.message || 'This signing link is invalid or expired');
    } finally {
      setBusy(false);
    }
  };

  const save = async (image: Blob) => {
    setBusy(true);
    try {
      const signatureBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(image);
      });
      const data = await invokeDeliverySignature<any>({ action: 'sign', token, phone: phone.trim(), name: name.trim() || undefined, signatureBase64 });
      if (!data?.success) throw new Error('Could not save the signature');
      setReceipt(current => current ? { ...current, assinaturaDataUrl: signatureBase64, dataEntrega: data.signedAt, assinaturaNome: data.signerName } : current);
      setSigned(true);
      toast.success('Delivery signed successfully');
    } catch (error: any) {
      toast.error(error?.message || 'Could not save the signature');
    } finally {
      setBusy(false);
    }
  };

  const buildPdf = async () => {
    if (!receipt) throw new Error('Delivery receipt unavailable');
    return await gerarComprovanteEntregaPDF(receipt);
  };
  const downloadPdf = async () => {
    if (!receipt) return;
    setPdfBusy(true);
    try { download(await buildPdf(), deliveryReceiptFilename(receipt)); }
    catch (error: any) { toast.error(error?.message || 'Could not create the PDF'); }
    finally { setPdfBusy(false); }
  };
  const printPdf = async () => {
    if (!receipt) return;
    const printer = preparePDFPrint();
    setPdfBusy(true);
    try { printer.show(await (await buildPdf()).arrayBuffer(), deliveryReceiptFilename(receipt)); }
    catch (error: any) { printer.close(); toast.error(error?.message || 'Could not print the PDF'); }
    finally { setPdfBusy(false); }
  };

  return <main className="min-h-screen bg-muted/30 px-4 py-6 sm:py-10">
    <div className="mx-auto w-full max-w-xl space-y-5">
      <div className="flex items-center justify-center gap-3">
        <img src={logo} alt="MEC HYDRO" className="h-14 w-auto rounded-md bg-card object-contain p-1" />
        <div><p className="text-lg font-bold">MEC HYDRO</p><p className="text-sm text-muted-foreground">Delivery confirmation</p></div>
      </div>
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">{signed ? <CheckCircle2 className="h-6 w-6 text-primary" /> : <ShieldCheck className="h-6 w-6 text-primary" />}{signed ? 'Delivery signed' : 'Delivery signature'}</CardTitle>
          <CardDescription>{identified && receipt ? `${deliveryReceiptReference(receipt)} • ${receipt.cliente}` : 'Use the secure link sent by MEC HYDRO and identify yourself to continue.'}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {!identified ? <form className="space-y-4" onSubmit={event => { event.preventDefault(); void access(); }}>
            <div className="space-y-2">
              <Label htmlFor="signature-phone">Phone number</Label>
              <div className="relative"><Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input id="signature-phone" className="pl-9" type="tel" inputMode="tel" autoComplete="tel" placeholder="(254) 555-0123" value={phone} onChange={event => setPhone(event.target.value)} disabled={busy} required /></div>
            </div>
            {needsName && <div className="space-y-2">
              <Label htmlFor="signature-name">Full name</Label>
              <Input id="signature-name" autoComplete="name" placeholder="First and last name" value={name} onChange={event => setName(event.target.value)} disabled={busy} required minLength={5} />
              <p className="text-xs text-muted-foreground">Your phone was not recognized. Enter your full name so we can identify who signed.</p>
            </div>}
            <Button type="submit" className="w-full" disabled={busy || phone.replace(/\D/g, '').length < 10}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Continue</Button>
          </form> : receipt && <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 rounded-lg border bg-muted/20 p-4 text-sm sm:grid-cols-2">
              <div><p className="text-muted-foreground">Equipment</p><p className="font-medium">{receipt.equipamento}</p></div>
              <div><p className="text-muted-foreground">Customer</p><p className="font-medium">{receipt.cliente}</p></div>
              <div><p className="text-muted-foreground">P.O.</p><p className="font-medium">{receipt.po || '-'}</p></div>
              <div><p className="text-muted-foreground">Equipment tag</p><p className="font-medium">{receipt.tag || '-'}</p></div>
            </div>
            {signed ? <div className="space-y-3">
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm"><p className="font-medium">Thank you, {signerName}.</p><p className="text-muted-foreground">Your signature was saved to {deliveryReceiptReference(receipt)}.</p>{receipt.dataEntrega && <p className="mt-1 text-muted-foreground">{new Date(receipt.dataEntrega).toLocaleString('en-US')}</p>}</div>
              {receipt.assinaturaDataUrl && <img src={receipt.assinaturaDataUrl} alt="Saved customer signature" className="aspect-[5/2] w-full rounded-md border bg-[hsl(var(--signature-paper))] object-contain" />}
            </div> : <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Sign below with your finger or mouse. Your signature and the current date will be added to the delivery receipt and the corresponding invoice.</p>
              <DeliverySignature busy={busy} onSave={save} />
            </div>}
            <div className="space-y-2 border-t pt-4">
              <p className="text-sm font-medium">{signed ? 'Download or print your signed receipt' : 'Prefer to sign on paper or in a PDF reader?'}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" disabled={pdfBusy} onClick={() => void downloadPdf()} title="Download delivery receipt PDF"><Download className="mr-2 h-4 w-4" />Download PDF</Button>
                <Button variant="outline" disabled={pdfBusy} onClick={() => void printPdf()} title="Print delivery receipt PDF"><Printer className="mr-2 h-4 w-4" />Print</Button>
              </div>
            </div>
          </div>}
        </CardContent>
      </Card>
      <p className="text-center text-xs text-muted-foreground">Secure MEC HYDRO delivery signing • The link expires 7 days after it is sent.</p>
    </div>
  </main>;
}
