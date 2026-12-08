import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { OpenInvoice } from './open-invoices';
import type { ReportCompany } from './customer-report-pdf';

export async function generateOpenInvoicesReport(company: ReportCompany, customerName: string, invoices: OpenInvoice[], overdueOnly: boolean, currency: 'USD' | 'BRL') {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(.12,.12,.12), muted = rgb(.4,.4,.4), brand = rgb(.95,.3,.08), red = rgb(.75,.1,.1), line = rgb(.85,.85,.85);
  const money = (n: number) => n.toLocaleString(currency === 'USD' ? 'en-US' : 'pt-BR', { style: 'currency', currency });
  const date = (d: string) => { const [y,m,dd] = d.split('-'); return `${m}/${dd}/${y}`; };
  const clean = (t: string) => Array.from(t).map(c => { try { regular.encodeText(c); return c; } catch { return '?'; } }).join('');
  let logo: Awaited<ReturnType<typeof doc.embedPng>> | undefined;
  if (company.logo_url) try { const r = await fetch(company.logo_url); if (r.ok) { const b = await r.arrayBuffer(); logo = r.headers.get('content-type')?.includes('png') ? await doc.embedPng(b) : await doc.embedJpg(b); } } catch { /* name stays */ }
  const title = overdueOnly ? 'Overdue Invoices Statement' : 'Open Invoices Statement';
  const cols = [40, 135, 245, 400];
  let page = doc.addPage([595,842]); let y = 0;
  const fit = (t: string, w: number, f = regular, s = 9) => { let x = clean(t); while (x && f.widthOfTextAtSize(x, s) > w) x = x.slice(0, -1); return x; };
  const header = () => {
    page.drawRectangle({ x:40,y:785,width:515,height:3,color:brand });
    page.drawText(clean(company.nome),{x:40,y:802,size:18,font:bold,color:ink});
    if (logo) { const s = logo.scaleToFit(85,30); page.drawImage(logo,{x:555-s.width,y:798,width:s.width,height:s.height}); }
    page.drawText(title,{x:40,y:765,size:13,font:bold,color:ink});
    page.drawText(fit(customerName,515,regular,11),{x:40,y:745,size:11,font:regular,color:ink});
    y = 715;
    ['Item / Invoice #','Delivered','P.O. number','Status','Amount'].forEach((h,i)=>page.drawText(h,{x:i===4?555-bold.widthOfTextAtSize(h,9):cols[i],y,size:9,font:bold,color:muted}));
    y -= 8; page.drawLine({start:{x:40,y},end:{x:555,y},thickness:.6,color:line}); y -= 16;
  };
  header();
  for (const i of invoices) {
    if (y < 90) { page = doc.addPage([595,842]); header(); }
    const c = i.overdue ? red : ink;
    page.drawText(fit(i.numero,85),{x:cols[0],y,size:9,font:bold,color:ink});
    page.drawText(i.deliveryDate ? date(i.deliveryDate) : '—',{x:cols[1],y,size:9,font:regular,color:ink});
    page.drawText(fit(i.po || '—',145),{x:cols[2],y,size:9,font:regular,color:ink});
    page.drawText(i.overdue ? 'Overdue' : 'Not overdue',{x:cols[3],y,size:9,font:i.overdue?bold:regular,color:c});
    const amt = money(i.total); page.drawText(amt,{x:555-regular.widthOfTextAtSize(amt,9),y,size:9,font:regular,color:ink});
    y -= 22;
  }
  if (y < 110) { page = doc.addPage([595,842]); header(); }
  page.drawLine({start:{x:40,y:y+8},end:{x:555,y:y+8},thickness:.6,color:line});
  const total = invoices.reduce((s,i)=>s+i.total,0);
  const row = (label: string, v: string, color = ink) => { y -= 10; page.drawText(label,{x:330,y,size:10,font:bold,color}); page.drawText(v,{x:555-bold.widthOfTextAtSize(v,10),y,size:10,font:bold,color}); y -= 6; };
  row('Total', money(total));
  const pages = doc.getPages();
  const gen = `Generated ${date(new Date().toISOString().slice(0,10))}`;
  pages.forEach((p,n)=>{ p.drawText(clean([gen,company.email,company.telefone].filter(Boolean).join(' | ')),{x:40,y:28,size:8,font:regular,color:muted}); p.drawText(`${n+1} / ${pages.length}`,{x:510,y:28,size:8,font:regular,color:muted}); });
  return doc.save();
}

export async function downloadOpenInvoicesReport(company: ReportCompany, customerName: string, invoices: OpenInvoice[], overdueOnly: boolean, currency: 'USD' | 'BRL') {
  const bytes = await generateOpenInvoicesReport(company, customerName, invoices, overdueOnly, currency);
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}));
  const a = document.createElement('a'); a.href = url;
  a.download = `${overdueOnly?'Overdue':'Open'}_Invoices_${customerName.replace(/[^\w-]+/g,'_')}_${new Date().toISOString().slice(0,10)}.pdf`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),30000);
}
