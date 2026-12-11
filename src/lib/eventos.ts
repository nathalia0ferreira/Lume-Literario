import { useEffect } from 'react';

// Avisa a tela de Empréstimos que algo mudou fora dela (ex.: devolução feita pelo modal global).
const EMPRESTIMOS_MUDARAM = 'lume:emprestimos-mudaram';

export const avisarEmprestimosMudaram = () => window.dispatchEvent(new Event(EMPRESTIMOS_MUDARAM));

export function useEmprestimosMudaram(fn: () => void) {
  useEffect(() => {
    window.addEventListener(EMPRESTIMOS_MUDARAM, fn);
    return () => window.removeEventListener(EMPRESTIMOS_MUDARAM, fn);
  }, [fn]);
}
