// @vitest-environment node
import {it,expect} from 'vitest';
import {PDFDocument} from 'pdf-lib';
import {buildCustomerReport} from './customer-report-pdf';
it('exports all customer orders and paginates long technical reports',async()=>{
 const orders=Array.from({length:5},(_,i)=>({id:String(i),numero_ordem:`MH-00${i}-26`,equipamento:'Hydraulic Cylinder',status:'finalizada',laudo_tecnico:'Long technical report findings. '.repeat(120)}));
 const bytes=await buildCustomerReport({nome:'MEC HYDRO'},'CY Fair Tire',orders);
 const pdf=await PDFDocument.load(bytes);expect(pdf.getPageCount()).toBeGreaterThan(5);expect(bytes.length).toBeGreaterThan(1000);
});
