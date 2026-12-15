import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Suppliers from './Suppliers';
const mocks=vi.hoisted(()=>({writes:[] as any[],filters:[] as any[],rows:[{id:'vendor1',nome:'Vendor One',email:'sales@vendor.com',emails_adicionais:['orders@vendor.com']}]}));
vi.mock('@/contexts/EmpresaContext',()=>({useEmpresa:()=>({empresaAtual:{id:'company'}})}));
vi.mock('@/contexts/LanguageContext',()=>({useOptionalLanguage:()=>({language:'en'}),useLanguage:()=>({language:'en'})}));
vi.mock('@/components/layout/AppLayout',()=>({AppLayout:({children}:any)=><div>{children}</div>}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{from:()=>{const c:any={};let writing=false;for(const method of ['select','eq','order','range','single'])c[method]=(...args:any[])=>{if(method==='eq')mocks.filters.push(args);return c;};for(const method of ['insert','update'])c[method]=(payload:any)=>{writing=true;mocks.writes.push({method,payload});return c;};c.then=(resolve:any)=>Promise.resolve({data:writing?{id:'vendor1'}:mocks.rows,error:null}).then(resolve);return c;}}}));
function show(path='/suppliers'){render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={[path]}><Routes><Route path="/suppliers" element={<Suppliers/>}/><Route path="/suppliers/:id" element={<Suppliers/>}/></Routes></MemoryRouter></QueryClientProvider>);}
describe('supplier directory writes',()=>{
 beforeEach(()=>{mocks.writes=[];mocks.filters=[];});
 it('creates a company-owned supplier with distinct saved contact emails',async()=>{
  show();await screen.findByText('Vendor One');fireEvent.click(screen.getByRole('button',{name:'New supplier'}));
  fireEvent.change(screen.getByLabelText('Name'),{target:{value:'New Vendor'}});fireEvent.change(screen.getByLabelText('Primary email'),{target:{value:'Sales@new.com'}});fireEvent.change(screen.getByLabelText('Additional emails (one per line)'),{target:{value:'orders@new.com\norders@new.com'}});fireEvent.click(screen.getByRole('button',{name:'Save supplier'}));
  await waitFor(()=>expect(mocks.writes).toHaveLength(1));expect(mocks.writes[0]).toMatchObject({method:'insert',payload:{empresa_id:'company',nome:'New Vendor',email:'sales@new.com',emails_adicionais:['orders@new.com']}});
 });
 it('edits only the selected supplier in the active company',async()=>{
  show('/suppliers/vendor1');fireEvent.click(await screen.findByRole('button',{name:'Edit supplier'}));fireEvent.change(screen.getByLabelText('Name'),{target:{value:'Updated Vendor'}});fireEvent.click(screen.getByRole('button',{name:'Save supplier'}));
  await waitFor(()=>expect(mocks.writes).toHaveLength(1));expect(mocks.writes[0]).toMatchObject({method:'update',payload:{nome:'Updated Vendor'}});expect(mocks.filters).toContainEqual(['id','vendor1']);expect(mocks.filters.filter(f=>f[0]==='empresa_id').every(f=>f[1]==='company')).toBe(true);
 });
});
