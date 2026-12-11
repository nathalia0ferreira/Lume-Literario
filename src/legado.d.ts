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
  function showSection(id: string, btn: HTMLElement | null, dados?: object): Promise<void>;
  // Detalhes do front antigo, abertos a partir das telas React.
  function abrirDetalhesLivro(id: string): void;
  function abrirDetalhesLeitor(id: string): void;
  function abrirDetalheExemplar(id: string): void;
  function abrirAlterarStatusExemplar(id: string, codigo: string, statusAtual: string, aposSalvar: () => void): void;
  function deleteExemplar(id: string): void;
  function abrirGerenciarExemplares(livroId: string): void;
  function svgTimeline(tipo: string): string;
  // Abertos por src/globais.tsx.
  function abrirDetalhesEmprestimo(id: string): void;
  function abrirDevolucaoEmprestimo(id: string): void;
  interface Window {
    lumeReact: { montar(secao: string, dados?: object): boolean };
    abrirDetalhesEmprestimo(id: string): void;
    abrirDevolucaoEmprestimo(id: string): void;
    openEditLivro(id: string): void;
    openEditUsuario(id: string): void;
  }
}
