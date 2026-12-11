import { useEffect, useId, useRef, type ReactNode } from 'react';

// Mesmo visual dos modais antigos (.modal-overlay.active); fecha com Esc ou clique fora.
export function Modal({
  titulo,
  aoFechar,
  children,
  classe = '',
  tituloOculto = false,
}: {
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
  classe?: string;
  tituloOculto?: boolean;
}) {
  const idTitulo = useId();
  const caixa = useRef<HTMLDivElement>(null);
  // Guardado em ref: a função muda a cada render do pai e não deve refazer o efeito (nem roubar o foco).
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    caixa.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && fechar.current();
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('keydown', tecla);
      anterior?.focus();
    };
  }, []);
  return (
    <div
      className="modal-overlay active"
      role="dialog"
      aria-modal="true"
      aria-labelledby={idTitulo}
      onClick={(e) => e.target === e.currentTarget && aoFechar()}
    >
      <div className={`modal-box ${classe}`} ref={caixa} tabIndex={-1}>
        <h3 id={idTitulo} className={tituloOculto ? 'sr-only' : undefined}>
          {titulo}
        </h3>
        {children}
      </div>
    </div>
  );
}
