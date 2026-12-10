import { type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Auditoria } from './telas/Auditoria';
import { Multas } from './telas/Multas';
import { Perfis } from './telas/Perfis';

// Telas já migradas: id da <section> no index.html -> componente. A navegação antiga
// (showSection em public/js/ui/base.js) chama montar() e só usa o código antigo se a tela não estiver aqui.
const telas: Record<string, ComponentType> = { multas: Multas, auditoria: Auditoria, perfis: Perfis };

const raizes = new Map<string, Root>();

window.lumeReact = {
  montar(secao) {
    const Tela = telas[secao];
    const el = document.getElementById(secao);
    if (!Tela || !el) return false;
    let raiz = raizes.get(secao);
    if (!raiz) {
      raiz = createRoot(el);
      raizes.set(secao, raiz);
    }
    // key nova a cada entrada: a tela recarrega os dados como a versão antiga fazia.
    raiz.render(<Tela key={Date.now()} />);
    return true;
  },
};
