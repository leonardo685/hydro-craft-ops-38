import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { customerOrderStatus, customerOrderTitle, customerScopeSections, customerStatusLabels, customerStatusLabelsPt, customerDate, type CustomerOrder } from './customer-orders';
export interface ReportCompany { nome: string; logo_url?: string | null; email?: string | null; telefone?: string | null }
async function buildLegacyCustomerReport(company: ReportCompany, customerName: string, orders: CustomerOrder[], english = true): Promise<Uint8Array> {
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
/** Branded customer report; Brazilian presentation remains unchanged. */
export async function buildCustomerReport(company: ReportCompany, customerName: string, orders: CustomerOrder[], english = true): Promise<Uint8Array> {
  if (!english) return buildLegacyCustomerReport(company, customerName, orders, false);
  const doc = await PDFDocument.create();
  doc.setTitle(`Customer Service Report - ${customerName}`);
  doc.setAuthor(company.nome);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const colors = { ink: rgb(.09,.14,.21), muted: rgb(.36,.41,.47), red: rgb(.78,.04,.09), pale: rgb(.95,.96,.97), line: rgb(.84,.87,.90), white: rgb(1,1,1) };
  const clean = (value: string) => Array.from(value.replace(/\t/g,' ').replace(/[“”]/g,'"').replace(/[‘’]/g,"'")).map(c => { try { regular.encodeText(c); return c; } catch { return '?'; } }).join('');
  const wrap = (value:string, size:number, strong=false, width=499):string[] => {
    const font=strong?bold:regular;
    const result:string[]=[];
    for(const paragraph of clean(value).split('\n')) {
      let line='';
      for(const word of paragraph.split(/\s+/).filter(Boolean)) {
        const next=line?`${line} ${word}`:word;
        if(font.widthOfTextAtSize(next,size)<=width) { line=next; continue; }
        if(line) { result.push(line); line=''; }
        let chunk='';
        for(const c of word) {
          if(chunk && font.widthOfTextAtSize(chunk+c,size)>width) { result.push(chunk); chunk=''; }
          chunk+=c;
        }
        line=chunk;
      }
      result.push(line);
    }
    return result;
  };
  let logo: Awaited<ReturnType<typeof doc.embedJpg>> | undefined;
  for(const url of [...new Set([company.logo_url, '/mec-hydro-logo.jpg'].filter(Boolean))]) {
    try {
      const response=await fetch(url!);
      if(!response.ok) continue;
      const bytes=new Uint8Array(await response.arrayBuffer());
      logo=bytes[0]===137 && bytes[1]===80 ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      break;
    } catch { /* Try the bundled MEC HYDRO logo before retaining the company name. */ }
  }
  let page=doc.addPage([595,842]);
  let y=0;
  let activeTitle='';
  const drawHeader=() => {
    page.drawRectangle({x:0,y:834,width:595,height:8,color:colors.red});
    if(logo) { const size=logo.scaleToFit(142,86); page.drawImage(logo,{x:42,y:738+(86-size.height)/2,width:size.width,height:size.height}); }
    else page.drawText(clean(company.nome),{x:42,y:779,size:18,font:bold,color:colors.ink});
    page.drawText('CUSTOMER SERVICE REPORT',{x:220,y:788,size:17,font:bold,color:colors.ink});
    page.drawText('Equipment care. Clear progress.',{x:220,y:767,size:11,font:regular,color:colors.muted});
    const contact=wrap([company.email,company.telefone].filter(Boolean).join(' | '),9,false,333);
    contact.slice(0,2).forEach((line,i)=>page.drawText(line,{x:220,y:747-i*12,size:9,font:regular,color:colors.muted}));
    page.drawLine({start:{x:42,y:722},end:{x:553,y:722},thickness:1,color:colors.line});
    y=699;
    wrap(customerName,17,true).forEach(line=>{page.drawText(line,{x:42,y,size:17,font:bold,color:colors.ink});y-=22;});
    page.drawText(`Generated ${customerDate(new Date().toISOString())}  |  ${orders.length} service ${orders.length===1?'record':'records'}`,{x:42,y:y-3,size:10,font:regular,color:colors.muted});
    y-=30;
    if(activeTitle) { for(const line of wrap(`${activeTitle} - continued`,11,true)) { page.drawText(line,{x:42,y,size:11,font:bold,color:colors.red});y-=17; } y-=6; }
  };
  drawHeader();
  const ensure=(height:number) => { if(y-height<65) {page=doc.addPage([595,842]);drawHeader();} };
  const text=(value:string,size=11,strong=false,indent=0) => {
    for(const line of wrap(value,size,strong,499-indent)) {
      ensure(size+6);
      if(line)page.drawText(line,{x:48+indent,y,size,font:strong?bold:regular,color:colors.ink});
      y-=size+5;
    }
  };
  const section=(title:string,lines:string[],bullets=false) => {
    if(!lines.length)return;
    ensure(64);
    y-=8;
    page.drawRectangle({x:42,y:y-7,width:511,height:25,color:colors.pale});
    page.drawRectangle({x:42,y:y-7,width:3,height:25,color:colors.red});
    page.drawText(clean(title),{x:52,y,size:12,font:bold,color:colors.ink});
    y-=29;
    for(const line of lines) { text(bullets?`• ${line}`:line,11,false,bullets?5:0); y-=3; }
  };
  const labels=customerStatusLabels;
  if(!orders.length)text('No service records in this report.');
  for(const order of orders) {
    activeTitle='';
    ensure(170);
    activeTitle=customerOrderTitle(order,true);
    const status=labels[customerOrderStatus(order)];
    const titleLines=wrap(activeTitle,16,true,475);
    const bannerHeight=titleLines.length*21+29;
    page.drawRectangle({x:42,y:y-bannerHeight+12,width:511,height:bannerHeight,color:colors.ink});
    titleLines.forEach((line,i)=>page.drawText(line,{x:54,y:y-10-i*21,size:16,font:bold,color:colors.white}));
    const statusWidth=bold.widthOfTextAtSize(status,10);
    page.drawText(status,{x:541-statusWidth,y:y-bannerHeight+22,size:10,font:bold,color:colors.white});
    y-=bannerHeight+10;
    text(order.equipamento||'Equipment',14,true);
    y-=3;
    text(`Serial / Tag: ${order.numero_serie || '—'}    |    P.O.: ${order.numero_pedido || '—'}`,10);
    text(`Received: ${customerDate(order.data_entrada)}    |    Completed: ${customerDate(order.data_finalizacao)}`,10);
    text(`Delivered: ${customerDate(order.data_documento_entrega)}`,10);
    if(order.tempo_estimado)text(`Expected completion: ${order.tempo_estimado}`,10);
    if(order.descricao_problema)section('Findings',[order.descricao_problema]);
    if(order.solucao_proposta)section('Work performed / Proposed solution',[order.solucao_proposta]);
    for(const scope of customerScopeSections(order,true))section(scope.title,scope.lines,scope.title!=='Specifications'&&scope.title!=='Technical Notes');
    const report=order.laudo_tecnico_en||order.laudo_tecnico;
    if(report)section('Technical Report',[report]);
    y-=25;
  }
  const pages=doc.getPages();
  pages.forEach((p,i)=>{
    p.drawLine({start:{x:42,y:49},end:{x:553,y:49},thickness:.7,color:colors.line});
    p.drawText('CUSTOMER SERVICE REPORT',{x:42,y:32,size:8,font:bold,color:colors.muted});
    const counter=`Page ${i+1} of ${pages.length}`;
    p.drawText(counter,{x:553-regular.widthOfTextAtSize(counter,9),y:32,size:9,font:regular,color:colors.muted});
  });
  return doc.save();
}
export async function downloadCustomerReport(company: ReportCompany, customerName: string, orders: CustomerOrder[], english=true) {
  const bytes=await buildCustomerReport(company,customerName,orders,english);
  const blob=new Blob([new Uint8Array(bytes)],{type:'application/pdf'});
  const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url;
  a.download=`Order_Report_${customerName.replace(/[^\w-]+/g,'_')}_${new Date().toISOString().slice(0,10)}.pdf`;
  a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}
