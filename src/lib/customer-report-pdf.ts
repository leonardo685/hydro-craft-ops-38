import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { customerOrderStatus, customerOrderTitle, customerScopeSections, customerStatusLabels, customerStatusLabelsPt, customerDate, type CustomerOrder } from './customer-orders';
export interface ReportCompany { nome: string; logo_url?: string | null; email?: string | null; telefone?: string | null }
export async function buildCustomerReport(company: ReportCompany, customerName: string, orders: CustomerOrder[], english = true): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(.12,.12,.12), muted = rgb(.4,.4,.4), brand = rgb(.95,.3,.08), lineColor = rgb(.85,.85,.85);
  let logo: Awaited<ReturnType<typeof doc.embedPng>> | undefined;
  if (company.logo_url) try {
    const response = await fetch(company.logo_url);
    if (response.ok) { const bytes = await response.arrayBuffer(); logo = response.headers.get('content-type')?.includes('png') ? await doc.embedPng(bytes) : await doc.embedJpg(bytes); }
  } catch { /* Company name remains present if logo is unavailable. */ }
  let page = doc.addPage([595,842]); let y = 748;
  const clean = (text: string) => Array.from(text).map(c => { try { regular.encodeText(c); return c; } catch { return '?'; } }).join('');
  const header = () => {
    page.drawRectangle({ x:40,y:785,width:515,height:3,color:brand });
    page.drawText(clean(company.nome),{x:40,y:802,size:18,font:bold,color:ink});
    if (logo) { const size=logo.scaleToFit(85,30); page.drawImage(logo,{x:555-size.width,y:798,width:size.width,height:size.height}); }
    page.drawText(clean(`${english ? 'Customer Order Report' : 'Relatório de Ordens'} | ${customerName}`),{x:40,y:765,size:11,font:bold,color:ink});
  };
  header();
  const ensure = (height: number) => { if (y-height<52) { page=doc.addPage([595,842]); y=748; header(); } };
  const text = (value: string, size=10, strong=false) => {
    const font = strong ? bold : regular;
    for (const paragraph of clean(value).split('\n')) {
      let row='';
      for (const word of paragraph.split(/\s+/)) {
        const next=row ? `${row} ${word}` : word;
        if (font.widthOfTextAtSize(next,size)>505) {
          if (row) { ensure(15); page.drawText(row,{x:40,y,size,font,color:ink}); y-=15; row=''; }
          if (font.widthOfTextAtSize(word,size)>505) {
            let chunk='';
            for (const ch of word) { if (font.widthOfTextAtSize(chunk+ch,size)>505) { ensure(15); page.drawText(chunk,{x:40,y,size,font,color:ink}); y-=15; chunk=''; } chunk+=ch; }
            row=chunk;
          } else row=word;
        } else row=next;
      }
      ensure(15); if(row) page.drawText(row,{x:40,y,size,font,color:ink}); y-=15;
    }
  };
  text(`${english ? 'Generated' : 'Gerado'}: ${customerDate(new Date().toISOString(),english)}   |   ${orders.length} ${english ? 'orders' : 'ordens'}`);
  y-=8;
  const labels = english ? customerStatusLabels : customerStatusLabelsPt;
  for (const o of orders) {
    ensure(125);
    page.drawLine({start:{x:40,y:y+5},end:{x:555,y:y+5},thickness:.6,color:lineColor});
    y-=14;
    text(`${customerOrderTitle(o,english)}  |  ${labels[customerOrderStatus(o)]}`,12,true);
    text(o.equipamento,11,true);
    text(`${english ? 'Serial / Tag' : 'Série / Tag'}: ${o.numero_serie || '—'}    P.O.: ${o.numero_pedido || '—'}`);
    text(`${english ? 'Received' : 'Recebida'}: ${customerDate(o.data_entrada,english)}    ${english ? 'Completed' : 'Concluída'}: ${customerDate(o.data_finalizacao,english)}    ${english ? 'Delivered' : 'Entregue'}: ${customerDate(o.data_documento_entrega,english)}`);
    if (o.tempo_estimado) text(`${english ? 'Expected completion' : 'Previsão'}: ${o.tempo_estimado}`);
    if(o.descricao_problema) { text(english ? 'Findings' : 'Problemas apresentados',10,true); text(o.descricao_problema); }
    if(o.solucao_proposta) { text(english ? 'Work performed / Proposed solution' : 'Solução proposta',10,true); text(o.solucao_proposta); }
    for(const section of customerScopeSections(o,english)) { text(section.title,10,true); for(const line of section.lines) text(`- ${line}`); }
    const report=(english ? o.laudo_tecnico_en : o.laudo_tecnico) || o.laudo_tecnico || o.laudo_tecnico_en;
    if(report) { text(english ? 'Technical Report' : 'Laudo técnico',10,true); text(report); }
    y-=15;
  }
  const pages=doc.getPages();
  pages.forEach((p,i) => { p.drawText(clean([company.email,company.telefone].filter(Boolean).join(' | ')),{x:40,y:28,size:8,font:regular,color:muted}); p.drawText(`${i+1} / ${pages.length}`,{x:510,y:28,size:8,font:regular,color:muted}); });
  return doc.save();
}
export async function downloadCustomerReport(company: ReportCompany, customerName: string, orders: CustomerOrder[], english=true) {
  const bytes=await buildCustomerReport(company,customerName,orders,english);
  const blob=new Blob([new Uint8Array(bytes)],{type:'application/pdf'});
  const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url;
  a.download=`Order_Report_${customerName.replace(/[^\w-]+/g,'_')}_${new Date().toISOString().slice(0,10)}.pdf`;
  a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}
