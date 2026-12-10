import { describe, expect, it } from 'vitest';
import { supplierEmails } from './supplier-emails';
describe('supplier email choices', () => {
  it('offers saved contacts without duplicates or invalid addresses', () => {
    expect(supplierEmails({ email:'Sales@vendor.com',email_cotacao:'sales@vendor.com',emails_adicionais:['orders@vendor.com','invalid'] })).toEqual(['sales@vendor.com','orders@vendor.com']);
  });
  it('does not invent an address for a supplier without contacts', () => expect(supplierEmails({})).toEqual([]));
});
