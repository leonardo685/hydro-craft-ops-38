import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { LanguageProvider, useLanguage } from './LanguageContext';

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <LanguageProvider>{children}</LanguageProvider>
);

describe('company-locked language', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('forces English for MEC HYDRO even when Portuguese was previously saved', () => {
    localStorage.setItem('empresa_atual_nome', 'MEC HYDRO');
    localStorage.setItem('app_language', 'pt-BR');

    const { result } = renderHook(() => useLanguage(), { wrapper });

    expect(result.current.language).toBe('en');
    expect(result.current.t('settings.language')).toBe('Language');
  });

  it('forces Portuguese for Brazil even when English was previously saved', () => {
    localStorage.setItem('empresa_atual_nome', 'MEC HIDRO');
    localStorage.setItem('app_language', 'en');

    const { result } = renderHook(() => useLanguage(), { wrapper });

    expect(result.current.language).toBe('pt-BR');
    expect(result.current.t('settings.language')).toBe('Idioma');
  });

  it('updates public pages from the company loaded through the QR link', () => {
    const { result } = renderHook(() => useLanguage(), { wrapper });

    act(() => result.current.setCompanyLanguage('MEC HYDRO'));
    expect(result.current.language).toBe('en');
    expect(localStorage.getItem('app_language')).toBe('en');

    act(() => result.current.setCompanyLanguage('MEC HIDRO'));
    expect(result.current.language).toBe('pt-BR');
    expect(localStorage.getItem('app_language')).toBe('pt-BR');
  });
});
