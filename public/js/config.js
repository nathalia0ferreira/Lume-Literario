/* ============================================================
   CONFIG — conexão com o Supabase e estado global compartilhado
   Camada: configuração. Não contém regra de negócio nem DOM.
   ============================================================ */
const SUPA_URL = 'https://znlsspbnxszcwteqpqlu.supabase.co';
// Chave anônima (pública por design). ATENÇÃO: só é segura com RLS restritivo.
// Ver Auditoria Técnica, Parte 3 — Segurança.
const SUPA_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpubHNzcGJueHN6Y3d0ZXFwcWx1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3MTE5ODksImV4cCI6MjEwNjI4Nzk4OX0.QihIA7wUO1Of2E2By2tmpX82Oa6j9cCZlPbgvDttS1M';

const sb = supabase.createClient(SUPA_URL, SUPA_KEY);

/* RBAC: papel do usuário logado (admin | bibliotecario | consulta).
   Default otimista: a fonte de verdade é a API (que bloqueia 'consulta').
   Aqui só controlamos a UX — escondemos controles quando confirmado 'consulta'. */
let papelAtual = 'consulta';
let usuarioEmail = '';
