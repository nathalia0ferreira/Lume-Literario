import { type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import './globais';
import { Auditoria } from './telas/Auditoria';
import { Emprestimos } from './telas/emprestimos/Emprestimos';
import { Exemplares } from './telas/exemplares/Exemplares';
import { Livros } from './telas/livros/Livros';
import { Leitores } from './telas/leitores/Leitores';
import { Painel } from './telas/Painel';
import { MeuPerfil } from './telas/MeuPerfil';
import { Multas } from './telas/Multas';
import { Perfis } from './telas/Perfis';
import { Reservas } from './telas/Reservas';

// Telas já migradas: id da <section> no index.html -> componente. A navegação antiga
// (showSection em public/js/ui/base.js) chama montar() e só usa o código antigo se a tela não estiver aqui.
// any: cada tela define os próprios dados iniciais (ex.: ReservasProps).
const telas: Record<string, ComponentType<any>> = {
  multas: Multas,
  auditoria: Auditoria,
  perfis: Perfis,
  reservas: Reservas,
  emprestimos: Emprestimos,
  exemplares: Exemplares,
  livros: Livros,
  usuarios: Leitores,
  dashboard: Painel,
  meuPerfil: MeuPerfil,
};

const raizes = new Map<string, Root>();

window.lumeReact = {
  montar(secao, dados) {
    const Tela = telas[secao];
    const el = document.getElementById(secao);
    if (!Tela || !el) return false;
    let raiz = raizes.get(secao);
    if (!raiz) {
      raiz = createRoot(el);
      raizes.set(secao, raiz);
    }
    // key nova a cada entrada: a tela recarrega os dados como a versão antiga fazia.
    raiz.render(<Tela key={Date.now()} {...dados} />);
    return true;
  },
};
