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
