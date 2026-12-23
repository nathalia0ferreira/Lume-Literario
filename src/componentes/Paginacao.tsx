import { PAGE_SIZE } from '../lib/api';

export function Paginacao({ total, pagina, irPara }: { total: number; pagina: number; irPara: (p: number) => void }) {
  const totalPaginas = Math.ceil(total / PAGE_SIZE);
  if (totalPaginas <= 1) return null;
  const de = (pagina - 1) * PAGE_SIZE + 1;
  const ate = Math.min(pagina * PAGE_SIZE, total);
  const numeros = [];
  for (let p = Math.max(1, pagina - 2); p <= Math.min(totalPaginas, pagina + 2); p++) numeros.push(p);
  return (
    <div className="pagination-wrap">
      <span>
        {de}&ndash;{ate} de {total}
      </span>
      {pagina > 1 && (
        <button className="btn-page" onClick={() => irPara(pagina - 1)} aria-label="Página anterior">
          &lsaquo;
        </button>
      )}
      {numeros.map((p) => (
        <button
          key={p}
          className={'btn-page' + (p === pagina ? ' active-page' : '')}
          onClick={() => irPara(p)}
          aria-current={p === pagina ? 'page' : undefined}
        >
          {p}
        </button>
      ))}
      {pagina < totalPaginas && (
        <button className="btn-page" onClick={() => irPara(pagina + 1)} aria-label="Próxima página">
          &rsaquo;
        </button>
      )}
    </div>
  );
}
