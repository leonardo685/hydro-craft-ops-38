import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DeliverySignature } from './DeliverySignature';

vi.mock('signature_pad', () => ({
  default: class {
    addEventListener() {}
    off() {}
    clear() {}
    isEmpty() { return true; }
    toData() { return []; }
    fromData() {}
  },
}));
global.ResizeObserver = class { observe() {} disconnect() {} } as any;

describe('DeliverySignature actions', () => {
  it('uses an icon-only save button and places the email link action beside it', () => {
    const onEmail = vi.fn();
    render(<DeliverySignature busy={false} onSave={vi.fn()} onEmail={onEmail} />);
    const save = screen.getByRole('button', { name: 'Save signature' });
    const email = screen.getByRole('button', { name: 'Email signature link' });
    expect(save).not.toHaveTextContent('Save signature');
    expect(email.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    fireEvent.click(email);
    expect(onEmail).toHaveBeenCalledOnce();
  });
});
