import { useEffect, useRef, useState } from 'react';
import { normalizar } from '../lib/formato';

export type Item = { id: string; nome: string };

// Campo pesquisável com "+ Criar": vários itens viram chips (autores); um só preenche o campo (categoria/editora).
export function BuscaSelecao({
  itens,
  selecionados,
  aoMudar,
  multiplo = false,
  rotulo,
  aoCriar,
}: {
  itens: Item[];
  selecionados: string[];
  aoMudar: (ids: string[]) => void;
  multiplo?: boolean;
  rotulo: string;
  aoCriar: (termo: string) => void;
}) {
  const unico = !multiplo ? itens.find((i) => i.id === selecionados[0]) : undefined;
  const [termo, setTermo] = useState(unico?.nome ?? '');
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  // Seleção vinda de fora (criação rápida, carga da edição) atualiza o texto do campo único.
  useEffect(() => {
    if (!multiplo) setTermo(unico?.nome ?? '');
  }, [multiplo, unico?.nome]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => !raiz.current?.contains(e.target as Node) && setAberto(false);
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  }, [aberto]);

  const busca = normalizar(termo.trim());
  const filtro = multiplo || !unico || unico.nome !== termo ? busca : '';
  const lista = itens.filter((i) => !filtro || normalizar(i.nome).includes(filtro)).slice(0, 30);
  const exato = itens.some((i) => normalizar(i.nome) === busca);

  function escolher(id: string) {
    if (multiplo) {
      aoMudar(selecionados.includes(id) ? selecionados.filter((s) => s !== id) : [...selecionados, id]);
      setTermo('');
    } else {
      aoMudar([id]);
      setAberto(false);
    }
  }

  const lista_ = aberto && (
    <div className="chip-select-dropdown" role="listbox" aria-label={rotulo} style={{ display: 'block' }}>
      {lista.length ? (
        lista.map((i) => {
          const sel = selecionados.includes(i.id);
          return (
            <div
              key={i.id}
              role="option"
              aria-selected={sel}
              className={'chip-option' + (sel ? ' selected' : '')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => escolher(i.id)}
            >
              <span className="chip-check">
                {sel && (
                  <svg viewBox="0 0 10 7" fill="none" className="chip-tick">
                    <polyline
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points="1,3.5 3.5,6 9,1"
                    />
                  </svg>
                )}
              </span>
              {i.nome}
            </div>
          );
        })
      ) : (
        <div className="chip-empty">Nenhum resultado.</div>
      )}
      {!exato && (
        <>
          <div className="chip-option-divider" />
          <div
            className="chip-option chip-option-criar"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setAberto(false);
              aoCriar(termo.trim());
            }}
          >
            {termo.trim() ? `+ Criar "${termo.trim()}"` : `+ Novo(a) ${rotulo.toLowerCase()}`}
          </div>
        </>
      )}
    </div>
  );

  const entrada = (
    <input
      type="text"
      className={multiplo ? 'chip-select-input' : 'combo-select-input'}
      placeholder={`Pesquisar ${rotulo.toLowerCase()}...`}
      autoComplete="off"
      aria-label={rotulo}
      value={termo}
      onFocus={() => setAberto(true)}
      onBlur={() => setAberto(false)}
      onChange={(e) => {
        setTermo(e.target.value);
        setAberto(true);
        if (!multiplo && selecionados.length) aoMudar([]);
      }}
      onKeyDown={(e) => e.key === 'Escape' && setAberto(false)}
    />
  );

  if (!multiplo)
    return (
      <div className="combo-select" ref={raiz}>
        {entrada}
        {lista_}
      </div>
    );
  return (
    <div className="chip-select" ref={raiz}>
      <div className="chip-select-inner">
        {selecionados.map((id) => {
          const nome = itens.find((i) => i.id === id)?.nome ?? '';
          return (
            <span key={id} className="chip-tag">
              {nome}
              <button
                type="button"
                className="chip-tag-remove"
                aria-label={`Remover ${nome}`}
                onClick={() => escolher(id)}
              >
                ×
              </button>
            </span>
          );
        })}
        {entrada}
      </div>
      {lista_}
    </div>
  );
}
