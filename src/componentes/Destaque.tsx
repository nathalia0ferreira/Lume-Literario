import { normalizar } from '../lib/formato';

// Marca o trecho do texto que casa com a busca, ignorando acento e caixa.
export function Destaque({ texto, termo }: { texto: string | null | undefined; termo: string }) {
  const bruto = texto ?? '';
  const t = normalizar(termo.trim());
  const i = t ? normalizar(bruto).indexOf(t) : -1;
  if (i === -1) return <>{bruto}</>;
  return (
    <>
      {bruto.slice(0, i)}
      <mark>{bruto.slice(i, i + t.length)}</mark>
      {bruto.slice(i + t.length)}
    </>
  );
}
