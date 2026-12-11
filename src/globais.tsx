import { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { avisar } from './lib/eventos';
import { Detalhe } from './telas/emprestimos/Detalhe';
import { Devolucao } from './telas/emprestimos/Devolucao';
import { AlterarStatus, type AlvoStatus } from './telas/exemplares/AlterarStatus';
import { ControleExemplares } from './telas/exemplares/ControleExemplares';
import { DetalheExemplar } from './telas/exemplares/DetalheExemplar';
import { ExcluirExemplar } from './telas/exemplares/ExcluirExemplar';
import { DetalheLeitor } from './telas/leitores/DetalheLeitor';
import { FormLeitor } from './telas/leitores/FormLeitor';
import { DetalheLivro } from './telas/livros/DetalheLivro';
import { FormLivro } from './telas/livros/FormLivro';

// Um detalhe por vez: abrir outro (pelos links entre eles) troca o atual.
type Aberto =
  { tipo: 'emprestimo' | 'livro' | 'leitor'; id: string } | { tipo: 'exemplar'; id: string; livroOrigem?: string };

// Modais que várias telas abrem: ficam fora das <section>, que somem quando a tela não está ativa.
function ModaisGlobais() {
  const [detalhe, setDetalhe] = useState<Aberto | null>(null);
  const [controle, setControle] = useState<string | null>(null);
  const [status, setStatus] = useState<AlvoStatus | null>(null);
  const [exclusao, setExclusao] = useState<string | null>(null);
  const [devolucao, setDevolucao] = useState<string | null>(null);
  const [edicaoLivro, setEdicaoLivro] = useState<string | null>(null);
  const [edicaoLeitor, setEdicaoLeitor] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ msg: string; ok: boolean } | null>(null);

  window.abrirDetalhesEmprestimo = (id) => setDetalhe({ tipo: 'emprestimo', id });
  window.abrirDetalhesLivro = (id) => setDetalhe({ tipo: 'livro', id });
  window.abrirDetalhesLeitor = (id) => setDetalhe({ tipo: 'leitor', id });
  window.abrirDetalheExemplar = (id, livroOrigem) => setDetalhe({ tipo: 'exemplar', id, livroOrigem });
  window.abrirGerenciarExemplares = setControle;
  window.abrirAlterarStatusExemplar = (id, codigo, status) => setStatus({ id, codigo, status });
  window.deleteExemplar = setExclusao;
  window.abrirDevolucaoEmprestimo = setDevolucao;
  window.openEditLivro = setEdicaoLivro;
  window.openEditUsuario = setEdicaoLeitor;

  const mostrar = useCallback((msg: string, ok: boolean) => {
    setAviso({ msg, ok });
    setTimeout(() => setAviso(null), 5000);
  }, []);
  const fechar = useCallback(() => setDetalhe(null), []);
  const erro = useCallback(
    (msg: string) => {
      setDetalhe(null);
      mostrar(msg, false);
    },
    [mostrar],
  );
  const erroEmprestimo = useCallback(() => erro('Erro ao carregar detalhes do empréstimo.'), [erro]);
  // Mudança num exemplar mexe na lista de exemplares e na disponibilidade do livro.
  const exemplaresMudaram = (msg: string, ok = true) => {
    mostrar(msg, ok);
    if (!ok) return;
    avisar('lume:exemplares-mudaram');
    avisar('lume:livros-mudaram');
  };

  return (
    <>
      {aviso && (
        <div className="aviso-global" aria-live="polite">
          <div className={`alert alert-${aviso.ok ? 'success' : 'error'}`} role="alert">
            {aviso.msg}
          </div>
        </div>
      )}
      {controle && <ControleExemplares livroId={controle} aoFechar={() => setControle(null)} />}
      {detalhe?.tipo === 'emprestimo' && (
        <Detalhe
          id={detalhe.id}
          aoFechar={fechar}
          aoErro={erroEmprestimo}
          devolver={setDevolucao}
          novoParaLeitor={(leitor) =>
            showSection('emprestimos', document.getElementById('nav-emprestimos'), { novo: { leitor } })
          }
        />
      )}
      {detalhe?.tipo === 'livro' && <DetalheLivro key={detalhe.id} id={detalhe.id} aoFechar={fechar} aoErro={erro} />}
      {detalhe?.tipo === 'leitor' && <DetalheLeitor key={detalhe.id} id={detalhe.id} aoFechar={fechar} aoErro={erro} />}
      {detalhe?.tipo === 'exemplar' && (
        <DetalheExemplar
          key={detalhe.id}
          id={detalhe.id}
          livroOrigem={detalhe.livroOrigem}
          aoFechar={fechar}
          aoErro={erro}
        />
      )}
      {status && (
        <AlterarStatus
          alvo={status}
          aoFechar={() => setStatus(null)}
          aoSalvar={(msg) => {
            setStatus(null);
            exemplaresMudaram(msg);
          }}
        />
      )}
      {exclusao && (
        <ExcluirExemplar
          id={exclusao}
          aoFechar={() => setExclusao(null)}
          aoExcluir={(msg, ok) => {
            setExclusao(null);
            // O detalhe do exemplar excluído não tem mais o que mostrar.
            if (ok) setDetalhe((d) => (d?.tipo === 'exemplar' && d.id === exclusao ? null : d));
            exemplaresMudaram(msg, ok);
          }}
        />
      )}
      {edicaoLivro && (
        <FormLivro
          id={edicaoLivro}
          aoFechar={() => setEdicaoLivro(null)}
          aoSalvar={(msg) => {
            setEdicaoLivro(null);
            mostrar(msg, true);
          }}
        />
      )}
      {edicaoLeitor && (
        <FormLeitor
          id={edicaoLeitor}
          aoFechar={() => setEdicaoLeitor(null)}
          aoSalvar={(msg) => {
            setEdicaoLeitor(null);
            mostrar(msg, true);
          }}
        />
      )}
      {devolucao && (
        <Devolucao
          id={devolucao}
          aoFechar={() => setDevolucao(null)}
          aoTerminar={(msg, ok) => {
            setDevolucao(null);
            mostrar(msg, ok);
          }}
        />
      )}
    </>
  );
}

const el = document.createElement('div');
document.body.appendChild(el);
createRoot(el).render(<ModaisGlobais />);
