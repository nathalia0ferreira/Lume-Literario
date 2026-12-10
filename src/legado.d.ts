// Globais dos scripts clássicos em public/js/, usados pelas telas React enquanto a migração
// não termina. Sai quando public/js/ for removido.
import type { SupabaseClient } from '@supabase/supabase-js';

declare global {
  const sb: SupabaseClient;
  function apiQuery<T = unknown>(
    action: string,
    payload?: object,
  ): Promise<{ data: T | null; count?: number | null; error: { message: string } | null }>;
  function apiWrite(action: string, payload?: object): Promise<{ ok: boolean; message: string }>;
  let papelAtual: 'admin' | 'bibliotecario' | 'consulta';
  interface Window {
    lumeReact: { montar(secao: string, dados?: object): boolean };
  }
}
