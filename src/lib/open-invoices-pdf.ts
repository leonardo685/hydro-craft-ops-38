import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { OpenInvoice } from './open-invoices';
import type { ReportCompany } from './customer-report-pdf';

export async function generateOpenInvoicesReport(company: ReportCompany, customerName: string, invoices: OpenInvoice[], overdueOnly: boolean, currency: 'USD' | 'BRL') {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(.12,.12,.12), muted = rgb(.4,.4,.4), red = rgb(.75,.1,.1), line = rgb(.85,.85,.85);
  const money = (n: number) => n.toLocaleString(currency === 'USD' ? 'en-US' : 'pt-BR', { style: 'currency', currency });
  const date = (d: string) => { const [y,m,dd] = d.split('-'); return `${m}/${dd}/${y}`; };
  const clean = (t: string) => Array.from(t).map(c => { try { regular.encodeText(c); return c; } catch { return '?'; } }).join('');
  const cols = [40, 135, 245, 400];
  let page = doc.addPage([595,842]); let y = 0;
  const fit = (t: string, w: number, f = regular, s = 9.5) => { let x = clean(t); while (x && f.widthOfTextAtSize(x, s) > w) x = x.slice(0, -1); return x; };
  const header = () => {
    y = 782;
    ['Item / Invoice #','Delivered','P.O. number','Status','Amount'].forEach((h,i)=>page.drawText(h,{x:i===4?555-bold.widthOfTextAtSize(h,9):cols[i],y,size:9,font:bold,color:muted}));
    y -= 8; page.drawLine({start:{x:40,y},end:{x:555,y},thickness:.6,color:line}); y -= 16;
  };
  const title = () => page.drawText(fit(customerName || '—',515,bold,14),{x:40,y:806,size:14,font:bold,color:ink});
  title();
  header();
  for (const i of invoices) {
    if (y < 90) { page = doc.addPage([595,842]); header(); }
    const c = i.overdue ? red : ink;
    page.drawText(fit(i.numero,85,bold),{x:cols[0],y,size:9.5,font:bold,color:ink});
    page.drawText(i.deliveryDate ? date(i.deliveryDate) : '—',{x:cols[1],y,size:9.5,font:regular,color:ink});
    page.drawText(fit(i.po || '—',145),{x:cols[2],y,size:9.5,font:regular,color:ink});
    page.drawText(i.overdue ? 'Overdue' : 'Not overdue',{x:cols[3],y,size:9.5,font:i.overdue?bold:regular,color:c});
    const amt = money(i.total); page.drawText(amt,{x:555-regular.widthOfTextAtSize(amt,9.5),y,size:9.5,font:regular,color:ink});
    y -= 18;
  }
  if (y < 60) { page = doc.addPage([595,842]); header(); }
  page.drawLine({start:{x:40,y:y+6},end:{x:555,y:y+6},thickness:.6,color:line});
  const total = invoices.reduce((s,i)=>s+i.total,0);
  const totalText = money(total);
  y -= 16;
  page.drawText('Total',{x:330,y,size:11,font:bold,color:ink});
  page.drawText(totalText,{x:555-bold.widthOfTextAtSize(totalText,11),y,size:11,font:bold,color:ink});
  return doc.save();
}

export async function downloadOpenInvoicesReport(company: ReportCompany, customerName: string, invoices: OpenInvoice[], overdueOnly: boolean, currency: 'USD' | 'BRL') {
  const bytes = await generateOpenInvoicesReport(company, customerName, invoices, overdueOnly, currency);
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}));
  const a = document.createElement('a'); a.href = url;
  a.download = `${overdueOnly?'Overdue':'Open'}_Invoices_${customerName.replace(/[^\w-]+/g,'_')}_${new Date().toISOString().slice(0,10)}.pdf`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),30000);
}
