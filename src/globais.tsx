import { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Detalhe } from './telas/emprestimos/Detalhe';
import { Devolucao } from './telas/emprestimos/Devolucao';
import { FormLivro } from './telas/livros/FormLivro';
import { FormLeitor } from './telas/leitores/FormLeitor';

// Modais que outras telas (inclusive as do front antigo) também abrem: ficam fora das <section>,
// que somem quando a tela não está ativa.
function ModaisGlobais() {
  const [detalhe, setDetalhe] = useState<string | null>(null);
  const [devolucao, setDevolucao] = useState<string | null>(null);
  const [edicaoLivro, setEdicaoLivro] = useState<string | null>(null);
  const [edicaoLeitor, setEdicaoLeitor] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ msg: string; ok: boolean } | null>(null);

  window.abrirDetalhesEmprestimo = setDetalhe;
  window.abrirDevolucaoEmprestimo = setDevolucao;
  // Botão Editar do Detalhe do Livro (front antigo).
  window.openEditLivro = setEdicaoLivro;
  // Botão Editar da Central do Leitor (front antigo).
  window.openEditUsuario = setEdicaoLeitor;

  const fecharDetalhe = useCallback(() => setDetalhe(null), []);
  const erroDetalhe = useCallback(() => {
    setDetalhe(null);
    setAviso({ msg: 'Erro ao carregar detalhes do empréstimo.', ok: false });
  }, []);
  const fimDevolucao = useCallback((msg: string, ok: boolean) => {
    setDevolucao(null);
    setAviso({ msg, ok });
    setTimeout(() => setAviso(null), 5000);
  }, []);

  return (
    <>
      {aviso && (
        <div className="aviso-global" aria-live="polite">
          <div className={`alert alert-${aviso.ok ? 'success' : 'error'}`} role="alert">
            {aviso.msg}
          </div>
        </div>
      )}
      {detalhe && (
        <Detalhe
          id={detalhe}
          aoFechar={fecharDetalhe}
          aoErro={erroDetalhe}
          devolver={setDevolucao}
          novoParaLeitor={(leitor) =>
            showSection('emprestimos', document.getElementById('nav-emprestimos'), { novo: { leitor } })
          }
        />
      )}
      {edicaoLivro && (
        <FormLivro
          id={edicaoLivro}
          aoFechar={() => setEdicaoLivro(null)}
          aoSalvar={(msg) => {
            setEdicaoLivro(null);
            fimDevolucao(msg, true);
          }}
        />
      )}
      {edicaoLeitor && (
        <FormLeitor
          id={edicaoLeitor}
          aoFechar={() => setEdicaoLeitor(null)}
          aoSalvar={(msg) => {
            setEdicaoLeitor(null);
            fimDevolucao(msg, true);
          }}
        />
      )}
      {devolucao && <Devolucao id={devolucao} aoFechar={() => setDevolucao(null)} aoTerminar={fimDevolucao} />}
    </>
  );
}

const el = document.createElement('div');
document.body.appendChild(el);
createRoot(el).render(<ModaisGlobais />);
