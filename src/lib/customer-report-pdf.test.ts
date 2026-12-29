import {it,expect,vi,afterEach} from 'vitest';
import {PDFDocument,PDFName} from 'pdf-lib';
import {buildCustomerReport} from './customer-report-pdf';
afterEach(()=>vi.unstubAllGlobals());
it('exports all customer orders and paginates long technical reports',async()=>{
 const orders=Array.from({length:5},(_,i)=>({id:String(i),numero_ordem:`MH-00${i}-26`,equipamento:'Hydraulic Cylinder',status:'finalizada',laudo_tecnico:'Long technical report findings. '.repeat(400)}));
 const bytes=await buildCustomerReport({nome:'MEC HYDRO'},'CY Fair Tire',orders);
 const pdf=await PDFDocument.load(bytes);expect(pdf.getPageCount()).toBeGreaterThan(5);expect(bytes.length).toBeGreaterThan(1000);
});
it('uses the bundled MEC HYDRO logo when a saved logo cannot be loaded',async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(new Response('',{status:404})).mockResolvedValueOnce(new Response(Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8ioAAAAASUVORK5CYII='),c=>c.charCodeAt(0))));
 vi.stubGlobal('fetch',fetcher);
 const bytes=await buildCustomerReport({nome:'MEC HYDRO',logo_url:'https://example.com/missing.png'},'Customer',[]);
 const pdf=await PDFDocument.load(bytes);
 expect(fetcher.mock.calls.map(c=>c[0])).toEqual(['https://example.com/missing.png','/mec-hydro-logo.jpg']);
 expect(pdf.getPages()[0].node.Resources()?.get(PDFName.of('XObject'))).toBeDefined();
});
