import { useEffect } from 'react';

// Avisa uma tela React que algo mudou fora dela (modal global ou front antigo).
type Evento = 'lume:emprestimos-mudaram' | 'lume:exemplares-mudaram' | 'lume:livros-mudaram' | 'lume:leitores-mudaram';

export const avisar = (nome: Evento) => window.dispatchEvent(new Event(nome));

export function useEvento(nome: Evento, fn: () => void) {
  useEffect(() => {
    window.addEventListener(nome, fn);
    return () => window.removeEventListener(nome, fn);
  }, [nome, fn]);
}
