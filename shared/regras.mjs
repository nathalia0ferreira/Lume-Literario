// ============================================================
//  Lume Literário — regras puras compartilhadas (sem dependências)
//
//  Objetivo: dar aos testes (Node/ESM) uma fonte única e importável
//  para a lógica de validação de CPF e paginação/busca, em vez de
//  cada teste manter sua própria cópia colada do algoritmo.
//
//  Onde a fronteira de runtime NÃO permite importar este módulo
//  diretamente, a lógica continua replicada por necessidade real
//  (documentado em cada cópia):
//    - js/util.js:validarCPF        → browser, scripts clássicos
//      sem bundler em dev (`<script src="js/util.js">`, sem
//      `type="module"`); não pode fazer `import` deste arquivo.
//    - supabase/functions/api/index.ts:validarCPF/intArg/limparBusca
//      → Deno, roda isolado como Edge Function; import relativo para
//      fora de supabase/functions/ não é garantido no bundle do deploy.
//  Ambas as cópias devem continuar espelhando o algoritmo abaixo.
// ============================================================

/** Validação de CPF com dígitos verificadores (módulo 11). */
export function validarCPF(cpf) {
  cpf = (cpf || '').replace(/\D/g, '');
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;
  let s = 0;
  for (let i = 0; i < 9; i++) s += parseInt(cpf[i]) * (10 - i);
  let r = (s * 10) % 11;
  if (r >= 10) r = 0;
  if (r !== parseInt(cpf[9])) return false;
  s = 0;
  for (let i = 0; i < 10; i++) s += parseInt(cpf[i]) * (11 - i);
  r = (s * 10) % 11;
  if (r >= 10) r = 0;
  return r === parseInt(cpf[10]);
}

/** ISBN-10 ou 13 sem hífens e espaços, ou null se o dígito verificador não bate. */
export function normalizarISBN(isbn) {
  const s = String(isbn ?? '')
    .replace(/[\s-]/g, '')
    .toUpperCase();
  let soma = 0;
  if (/^97[89]\d{10}$/.test(s)) {
    for (let i = 0; i < 13; i++) soma += Number(s[i]) * (i % 2 ? 3 : 1);
    return soma % 10 === 0 ? s : null;
  }
  if (/^\d{9}[\dX]$/.test(s)) {
    for (let i = 0; i < 10; i++) soma += (s[i] === 'X' ? 10 : Number(s[i])) * (10 - i);
    return soma % 11 === 0 ? s : null;
  }
  return null;
}

/** Normaliza um argumento numérico de paginação (page/pageSize). */
export function intArg(v, def, max = Number.MAX_SAFE_INTEGER) {
  const n = parseInt(v);
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : def;
}

/** Remove curingas do LIKE/ILIKE (evita busca imprevisível/injeção de padrão). */
export function limparBusca(s) {
  return String(s ?? '')
    .trim()
    .replace(/[%_\\]/g, ' ');
}

/** Valor da multa hoje: em aberto e não paga, corre por dia; depois, vale o gravado (null = sem multa). */
export function valorMultaAtual(multa, devolvido, diasAtraso, valorDia) {
  if (devolvido || multa?.pago) return multa ? Number(multa.valor_total) : null;
  if (diasAtraso <= 0) return null;
  return Math.round(diasAtraso * Number(multa?.valor_dia ?? valorDia) * 100) / 100;
}
