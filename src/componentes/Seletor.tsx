import { useEffect, useRef, useState } from 'react';

export type Opcao = { valor: string; rotulo: string };

// Lista com o visual do tema (classes .csel-*), no lugar da lista nativa do sistema.
export function Seletor({
  opcoes,
  valor,
  aoMudar,
  rotulo,
  desabilitado = false,
}: {
  opcoes: Opcao[];
  valor: string;
  aoMudar: (v: string) => void;
  rotulo: string;
  desabilitado?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const raiz = useRef<HTMLDivElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const indice = Math.max(
    0,
    opcoes.findIndex((o) => o.valor === valor),
  );

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => !raiz.current?.contains(e.target as Node) && setAberto(false);
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  }, [aberto]);

  useEffect(() => {
    if (aberto) painel.current?.children[ativo]?.scrollIntoView({ block: 'nearest' });
  }, [aberto, ativo]);

  function escolher(i: number) {
    setAberto(false);
    if (opcoes[i] && opcoes[i].valor !== valor) aoMudar(opcoes[i].valor);
  }

  function teclado(e: React.KeyboardEvent) {
    const ultimo = opcoes.length - 1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const passo = e.key === 'ArrowDown' ? 1 : -1;
      if (aberto) setAtivo((a) => Math.min(ultimo, Math.max(0, a + passo)));
      else escolher(Math.min(ultimo, Math.max(0, indice + passo)));
    } else if ((e.key === 'Enter' || e.key === ' ') && aberto) {
      e.preventDefault();
      escolher(ativo);
    } else if (e.key === 'Escape' && aberto) {
      e.preventDefault();
      e.stopPropagation();
      setAberto(false);
    } else if (e.key === 'Tab') setAberto(false);
  }

  return (
    <div ref={raiz} className={'csel-wrap' + (aberto ? ' csel-open' : '')}>
      <button
        type="button"
        className="csel-trigger"
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-label={rotulo}
        disabled={desabilitado}
        onClick={() => {
          setAtivo(indice);
          setAberto(!aberto);
        }}
        onKeyDown={teclado}
      >
        <span className="csel-label">{opcoes[indice]?.rotulo}</span>
        <svg
          className="csel-arrow"
          viewBox="0 0 12 8"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="1,1 6,7 11,1" />
        </svg>
      </button>
      {aberto && (
        <div className="csel-panel" role="listbox" ref={painel} style={{ display: 'block' }}>
          {opcoes.map((o, i) => (
            <div
              key={o.valor}
              role="option"
              aria-selected={i === indice}
              className={'csel-option' + (i === indice ? ' csel-selected' : '') + (i === ativo ? ' csel-ativo' : '')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => escolher(i)}
            >
              {o.rotulo}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
