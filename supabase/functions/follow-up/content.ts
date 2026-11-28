export const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));

const STATUS: Record<string, string> = {
  recebido: 'Received', pendente: 'Under Analysis', em_analise: 'Under Analysis', aguardando_orcamento: 'Awaiting Quote',
  aguardando_aprovacao: 'Awaiting Approval', aprovada: 'Approved – In Progress', aprovado: 'Approved – In Progress',
  em_producao: 'In Production', em_teste: 'Testing', aguardando_retorno: 'Completed', finalizada: 'Completed',
  faturado: 'Completed', reprovada: 'Not Approved', entregue: 'Delivered',
};
export const statusLabel = (s?: string | null) => (s && STATUS[s]) || 'Received';

export const isUsCompany = (nome?: string | null) => !!nome?.toUpperCase().includes('MEC HYDRO');

export interface ServiceInfo {
  numero: string; cliente: string; equipamento: string; serie?: string | null;
  recebido?: string | null; status: string; link: string;
}

const fmtDate = (d?: string | null) => d ? new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : '-';

const row = (k: string, v: string) => `<tr><td style="padding:4px 12px 4px 0;color:#666">${esc(k)}</td><td style="padding:4px 0;font-weight:bold">${esc(v)}</td></tr>`;
const button = (href: string, label: string) => `<p style="margin:20px 0"><a href="${esc(href)}" style="background:#d92b2b;color:#fff;padding:12px 22px;border-radius:6px;text-decoration:none;font-weight:bold">${esc(label)}</a></p>`;

export function initialEmail(s: ServiceInfo, signature: string) {
  const subject = `Equipment Received – Service Follow Up | WO #${s.numero}`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#222;max-width:600px">
<p>Dear ${esc(s.cliente)},</p>
<p>Your equipment has been received at our MEC-HYDRO facility and registered under the following work order:</p>
<table style="border-collapse:collapse">${row('Equipment', s.equipamento)}${s.serie ? row('Serial / ID', s.serie) : ''}${row('Work Order', s.numero)}${row('Received Date', fmtDate(s.recebido))}${row('Current Status', s.status)}</table>
<p>You can now follow the progress of your equipment throughout the service process using the QR Code or the link below.</p>
<p>Our team will provide updates, including technical information, pictures, and videos, allowing you to stay informed throughout the entire service process.</p>
<p><img src="cid:followupqr" alt="QR Code" width="180" height="180" style="display:block;border:1px solid #ddd;padding:6px"/></p>
${button(s.link, 'Track Your Equipment')}
<p>Best regards,</p>${signature}</div>`;
  return { subject, html };
}

export function updateEmail(s: ServiceInfo, texto: string, publishedAt: string, hasMedia: boolean, signature: string) {
  const subject = `Service Update – ${s.equipamento} | WO #${s.numero}`;
  const body = esc(texto).split('\n').map((l) => l.trim() ? `<p style="margin:0 0 6px">${l}</p>` : '').join('');
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#222;max-width:600px">
<p>Dear ${esc(s.cliente)},</p>
<p>A new update regarding your equipment has been published.</p>
<table style="border-collapse:collapse">${row('Equipment', s.equipamento)}${s.serie ? row('Serial / ID', s.serie) : ''}${row('Work Order', s.numero)}${row('Update Date', fmtDate(publishedAt))}${row('Current Status', s.status)}</table>
<p style="margin:16px 0 6px;font-weight:bold">Latest Update:</p>
<div style="border-left:3px solid #d92b2b;padding:6px 12px;background:#f7f7f7">${body}</div>
${hasMedia ? '<p>New pictures and/or videos are available on the tracking page.</p>' : ''}
<p>You can access the complete service history, including available pictures and videos, by clicking the link below.</p>
${button(s.link, 'View Service Updates')}
<p>Best regards,</p>${signature}</div>`;
  return { subject, html };
}

export const SIGNATURE = `<table cellpadding="0" cellspacing="0" style="margin-top:12px;border-collapse:collapse;font-family:Arial,sans-serif;color:#1a1a1a"><tr>` +
  `<td style="padding-right:16px;border-right:2px solid #d92b2b;vertical-align:middle"><img src="cid:mechydrologo" alt="MEC HYDRO" width="120" style="display:block;border:0" /></td>` +
  `<td style="padding-left:16px;vertical-align:middle;font-size:13px;line-height:1.7">` +
  `<div style="font-size:17px;font-weight:bold">MEC-HYDRO Hydraulics</div>` +
  `<div><a href="tel:+12547332028" style="color:#1a1a1a;text-decoration:none">+1 (254) 733-2028</a></div>` +
  `<div><a href="https://www.mechydro.com" style="color:#1155cc">www.mechydro.com</a></div>` +
  `</td></tr></table>`;
