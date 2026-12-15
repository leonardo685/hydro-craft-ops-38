import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import CustomerPortal from './CustomerPortal';

const TOKEN='11111111-1111-4111-8111-111111111111.signature-signature-signature';
const mocks=vi.hoisted(()=>({calls:[] as any[],user:null as any,listener:null as any,signIn:vi.fn()}));
vi.mock('@/lib/customer-portal-link',async(original)=>({...(await original() as object),portalCall:vi.fn(async(body:any)=>{
  mocks.calls.push(body);
  if(body.action==='invite')return {data:{customer:{nome:'Optimus Steel'},company:{nome:'Mec Hydro Hydraulics'}}};
  if(body.action==='register')return {data:{status:'confirm'}};
  if(body.action==='claim')return {data:{success:true}};
  return {data:{accounts:[{customer:{id:'c1',nome:'Optimus Steel'},company:{id:'e1',nome:'Mec Hydro Hydraulics'},orders:[]}]}};
})}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{
  getUser:async()=>({data:{user:mocks.user},error:null}),
  onAuthStateChange:(fn:any)=>{mocks.listener=fn;return {data:{subscription:{unsubscribe:()=>{}}}};},
  signInWithPassword:(...args:any[])=>mocks.signIn(...args),signOut:async()=>({}),signInWithOtp:async()=>({error:null}),
}}}));
const show=(path:string)=>render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/customer-portal" element={<CustomerPortal/>}/><Route path="/customer-portal/:token" element={<CustomerPortal/>}/></Routes></MemoryRouter>);
beforeEach(()=>{mocks.calls=[];mocks.user=null;mocks.signIn.mockReset();});
afterEach(cleanup);

it('lets a customer register an email and password through their personal link',async()=>{
  show(`/customer-portal/${TOKEN}`);
  await screen.findByText('Optimus Steel');
  fireEvent.change(screen.getByLabelText('Email'),{target:{value:'mario@customer.com'}});
  fireEvent.change(screen.getByLabelText('Create a password'),{target:{value:'secret-123'}});
  fireEvent.change(screen.getByLabelText('Repeat the password'),{target:{value:'different'}});
  fireEvent.click(screen.getByRole('button',{name:'Create Account'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('The passwords do not match.');
  expect(mocks.calls.some(c=>c.action==='register')).toBe(false);
  fireEvent.change(screen.getByLabelText('Repeat the password'),{target:{value:'secret-123'}});
  fireEvent.click(screen.getByRole('button',{name:'Create Account'}));
  await waitFor(()=>expect(mocks.calls).toContainEqual(expect.objectContaining({action:'register',token:TOKEN,email:'mario@customer.com',password:'secret-123'})));
  expect(await screen.findByRole('status')).toHaveTextContent('We sent a confirmation link to mario@customer.com');
});

it('reports a login once when the customer signs in with a password, then claims the linked dashboard',async()=>{
  mocks.signIn.mockImplementation(async()=>{mocks.user={id:'u1',email:'mario@customer.com'};mocks.listener('SIGNED_IN');return {error:null};});
  show(`/customer-portal/${TOKEN}`);
  fireEvent.click(await screen.findByRole('button',{name:'I already have a password'}));
  fireEvent.change(screen.getByLabelText('Email'),{target:{value:'mario@customer.com'}});
  fireEvent.change(screen.getByLabelText('Password'),{target:{value:'secret-123'}});
  fireEvent.click(screen.getByRole('button',{name:'Sign In'}));
  await screen.findByRole('heading',{name:'Optimus Steel'});
  expect(mocks.calls).toContainEqual({action:'claim',token:TOKEN});
  expect(mocks.calls.filter(c=>c.login===true)).toHaveLength(1);
  fireEvent.click(screen.getByRole('button',{name:'Refresh orders'}));
  await waitFor(()=>expect(mocks.calls.filter(c=>!c.action).length).toBe(2));
  expect(mocks.calls.filter(c=>c.login===true)).toHaveLength(1);
});
