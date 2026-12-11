export const fmtMoeda = (val: number | string | null | undefined) =>
  'R$ ' + Number(val || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const MESES = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];

// "2026-07-18..." -> "18 jul. 2026"
export function fmtData(iso: string | null | undefined) {
  if (!iso) return '—';
  const [a, m, d] = iso.split('T')[0].split('-');
  if (!d) return iso;
  return `${parseInt(d)} ${MESES[parseInt(m) - 1]} ${a}`;
}

export function fmtHora(iso: string) {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export const hojeStr = () => new Date().toISOString().split('T')[0];

const digitos = (v: string | null | undefined, max = 99) =>
  String(v ?? '')
    .replace(/\D/g, '')
    .slice(0, max);

export function fmtCPF(cpf: string | null | undefined) {
  const c = digitos(cpf);
  return c.length === 11 ? `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}` : cpf || '';
}

export function fmtTelefone(v: string | null | undefined) {
  const t = digitos(v);
  if (t.length === 11) return `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}`;
  if (t.length === 10) return `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}`;
  return v || '—';
}

// Máscaras de digitação (aceitam o número parcial).
export function mascaraCPF(v: string) {
  const c = digitos(v, 11);
  return c
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
}

export function mascaraTelefone(v: string) {
  const t = digitos(v, 11);
  if (t.length > 10) return t.replace(/^(\d{2})(\d{5})(\d{0,4})$/, '($1) $2-$3');
  if (t.length > 6) return t.replace(/^(\d{2})(\d{4})(\d+)$/, '($1) $2-$3');
  if (t.length > 2) return t.replace(/^(\d{2})(\d+)$/, '($1) $2');
  return t;
}
