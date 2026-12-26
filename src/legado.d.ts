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
  let usuarioEmail: string;
  function showMeuPerfil(foco?: 'security'): void;
  function showSection(id: string, btn: HTMLElement | null, dados?: object): Promise<void>;
  // Modais globais, abertos por src/globais.tsx.
  function abrirDetalhesLivro(id: string): void;
  function abrirDetalhesLeitor(id: string): void;
  function abrirDetalheExemplar(id: string, livroOrigem?: string): void;
  function abrirAlterarStatusExemplar(id: string, codigo: string, statusAtual: string): void;
  function deleteExemplar(id: string): void;
  function abrirGerenciarExemplares(livroId: string): void;
  function abrirDetalhesEmprestimo(id: string): void;
  function abrirDevolucaoEmprestimo(id: string): void;
  interface Window {
    lumeReact: { montar(secao: string, dados?: object): boolean };
    abrirDetalhesEmprestimo: typeof abrirDetalhesEmprestimo;
    abrirDevolucaoEmprestimo: typeof abrirDevolucaoEmprestimo;
    abrirDetalhesLivro: typeof abrirDetalhesLivro;
    abrirDetalhesLeitor: typeof abrirDetalhesLeitor;
    abrirDetalheExemplar: typeof abrirDetalheExemplar;
    abrirAlterarStatusExemplar: typeof abrirAlterarStatusExemplar;
    deleteExemplar: typeof deleteExemplar;
    abrirGerenciarExemplares: typeof abrirGerenciarExemplares;
    openEditLivro(id: string): void;
    openEditUsuario(id: string): void;
  }
}
