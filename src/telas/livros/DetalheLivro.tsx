import { useCallback, useEffect, useState } from 'react';
import { podeEscrever } from '../../lib/api';
import { useEvento } from '../../lib/eventos';
import { fmtData } from '../../lib/formato';
import { Modal } from '../../componentes/Modal';
import { ModalCarregando } from '../../componentes/ModalCarregando';
import { LinhaDoTempo, tituloEvento } from '../../componentes/LinhaDoTempo';
import { BADGE, STATUS_PT } from '../exemplares/Exemplares';
import type { LivroDetalhe } from './tipos';

const MOVIMENTACAO = new Set(['emprestimo', 'devolucao', 'reserva', 'reserva_atendida', 'reserva_cancelada']);

function Disponibilidade({ disp, total }: { disp: number; total: number }) {
  const [classe, status] = !total
    ? ['neutro', 'Sem exemplares']
    : disp === 0
      ? ['danger', 'Indisponível']
      : disp === total
        ? ['success', 'Disponível']
        : ['warning', 'Parcialmente disponível'];
  return (
    <div className={`livro-disponibilidade-status livro-disponibilidade-status--${classe}`}>
      <span className="livro-disponibilidade-status-texto">{status}</span>
      <span className="livro-disponibilidade-status-detalhe">
        {total
          ? `${disp} de ${total} ${total === 1 ? 'exemplar disponível' : 'exemplares disponíveis'}`
          : 'Nenhum exemplar cadastrado'}
      </span>
    </div>
  );
}

export function DetalheLivro({
  id,
  aoFechar,
  aoErro,
}: {
  id: string;
  aoFechar: () => void;
  aoErro: (msg: string) => void;
}) {
  const [livro, setLivro] = useState<LivroDetalhe | null>(null);
  const carregar = useCallback(() => {
    apiQuery<LivroDetalhe>('livroDetalhe', { id }).then(({ data, error }) =>
      error || !data ? aoErro('Erro ao carregar detalhes.') : setLivro(data),
    );
  }, [id, aoErro]);
  useEffect(carregar, [carregar]);
  useEvento('lume:livros-mudaram', carregar);

  if (!livro) return <ModalCarregando titulo="Detalhes do Livro" aoFechar={aoFechar} />;
  const exemplares = livro.exemplares ?? [];
  const reservas = livro.reservas ?? [];
  // eventos vem do mais recente para o mais antigo.
  const eventos = livro.eventos ?? [];
  const est = livro.estatisticas;
  const emprestimos = eventos.filter((e) => e.tipo === 'emprestimo');
  const devolucoes = eventos.filter((e) => e.tipo === 'devolucao');
  const ultimaMov = eventos.find((e) => MOVIMENTACAO.has(e.tipo));
  const ultima = (tipo: string, vazio: string) => {
    const ev = eventos.find((e) => e.tipo === tipo);
    return ev ? fmtData(ev.quando) : vazio;
  };
  // Último empréstimo e total por exemplar, tirados do histórico já carregado.
  const usoPorCodigo: Record<string, { ultimo: string; total: number }> = {};
  for (const ev of emprestimos) {
    if (!ev.exemplar) continue;
    usoPorCodigo[ev.exemplar] ??= { ultimo: ev.quando, total: 0 };
    usoPorCodigo[ev.exemplar].total++;
  }
  const escreve = podeEscrever();
  const ir = (abrir: () => void) => () => {
    aoFechar();
    abrir();
  };
  const chip = (valor: number, rotulo: string) => (
    <div className="leitor-resumo-chip">
      <span className="leitor-resumo-valor">{valor}</span>
      <span className="leitor-resumo-label">{rotulo}</span>
    </div>
  );
  const item = (rotulo: string, valor: React.ReactNode) => (
    <div className="detalhe-item">
      <span className="detalhe-label">{rotulo}</span>
      <span className="detalhe-valor">{valor}</span>
    </div>
  );

  return (
    <Modal titulo="Detalhes do Livro" tituloOculto aoFechar={aoFechar} classe="modal-box-leitor">
      <div className="detalhe-cabecalho livro-detalhe-cabecalho">
        <div className="livro-detalhe-titulo-bloco">
          <p className="detalhe-titulo-livro">{livro.titulo || '—'}</p>
          <p className="detalhe-autores-livro">{livro.autores || '—'}</p>
          <p className="livro-categoria-linha">{livro.categoria_nome || '—'}</p>
        </div>
        <div className="livro-disponibilidade-badge">
          <Disponibilidade disp={est?.disponiveis ?? 0} total={est?.totalExemplares ?? 0} />
        </div>
      </div>

      <h4 className="livro-secao-titulo">Informações bibliográficas</h4>
      <div className="detalhe-grid">
        {item('ISBN', livro.isbn || '—')}
        {item('Ano', livro.ano_publicacao || '—')}
        {item('Editora', livro.editora_nome || '—')}
        {item('Categoria', livro.categoria_nome || '—')}
      </div>

      <h5 className="livro-detalhe-subtitulo livro-detalhe-subtitulo--tight">Acervo</h5>
      <div className="livro-estatisticas livro-estatisticas--3">
        {chip(est?.totalExemplares ?? 0, 'Exemplares')}
        {chip(est?.disponiveis ?? 0, 'Disponíveis')}
        {chip(exemplares.filter((e) => e.status === 'Baixado').length, 'Baixados')}
      </div>
      <h5 className="livro-detalhe-subtitulo livro-detalhe-subtitulo--tight">Circulação</h5>
      <div className="livro-estatisticas livro-estatisticas--3">
        {chip(emprestimos.length, 'Empréstimos')}
        {chip(est?.reservasAtivas ?? 0, 'Reservas')}
        {chip(devolucoes.filter((e) => (e.dias_atraso ?? 0) > 0).length, 'Devoluções com atraso')}
      </div>
      <div className="livro-circulacao-info">
        <span>
          Última movimentação:{' '}
          <strong>
            {ultimaMov ? `${tituloEvento(ultimaMov)} — ${fmtData(ultimaMov.quando)}` : 'Nenhuma registrada'}
          </strong>
        </span>
        <span>
          Último empréstimo: <strong>{ultima('emprestimo', 'Nenhum registrado')}</strong>
        </span>
        <span>
          Última devolução: <strong>{ultima('devolucao', 'Nenhuma registrada')}</strong>
        </span>
        <span>
          Última reserva: <strong>{ultima('reserva', 'Nenhuma registrada')}</strong>
        </span>
      </div>

      <div className="livro-exemplares-reservas-grid">
        <div>
          <h5 className="livro-detalhe-subtitulo livro-detalhe-subtitulo--tight">Exemplares</h5>
          <div className="livro-exemplares-cards">
            {!exemplares.length ? (
              <p className="livro-lista-vazia">Nenhum exemplar cadastrado.</p>
            ) : (
              exemplares.map((ex) => {
                const uso = usoPorCodigo[ex.codigo_patrimonial];
                return (
                  <button
                    key={ex.exemplar_id}
                    type="button"
                    className="exemplar-card"
                    onClick={ir(() => abrirDetalheExemplar(ex.exemplar_id, id))}
                  >
                    <span className="exemplar-card-codigo codigo-patrimonial">{ex.codigo_patrimonial}</span>
                    <span className={`badge badge-${BADGE[ex.status] || 'info'}`}>
                      {STATUS_PT[ex.status as keyof typeof STATUS_PT] || ex.status}
                    </span>
                    {ex.status !== 'Emprestado' && uso && (
                      <span className="exemplar-card-info">
                        Último empréstimo {fmtData(uso.ultimo)}
                        <br />
                        Total de empréstimos: {uso.total}
                      </span>
                    )}
                    <span className="exemplar-card-acao">Ver detalhes</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
        <div>
          <h5 className="livro-detalhe-subtitulo livro-detalhe-subtitulo--tight">
            {reservas.length ? `Reservas (${reservas.length})` : 'Reservas'}
          </h5>
          <div className="livro-reservas-lista">
            {!reservas.length ? (
              <p className="livro-lista-vazia">Nenhuma reserva ativa para este livro.</p>
            ) : (
              reservas.map((r, i) => (
                <div key={i} className="livro-reserva-item">
                  <span className="livro-reserva-nome">{r.usuario_nome || '—'}</span>
                  <span className="livro-reserva-fila">{r.fila}ª posição</span>
                  <span className="livro-reserva-data">desde {fmtData(r.data_reserva)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <h4 className="livro-secao-titulo">Histórico de circulação</h4>
      <div className="dashboard-block leitor-timeline-bloco">
        <div className="leitor-timeline">
          <LinhaDoTempo
            eventos={eventos}
            vazio="Este livro ainda não possui histórico de movimentações."
            contexto="livro"
            limite={10}
          />
        </div>
      </div>

      <div className="modal-actions livro-detalhe-acoes">
        <button className="btn btn-danger btn-sm" onClick={aoFechar}>
          Fechar
        </button>
        {escreve && (
          <>
            <button className="btn btn-ghost btn-sm" onClick={ir(() => window.openEditLivro(id))}>
              Editar
            </button>
            <button className="btn btn-outline btn-sm" onClick={ir(() => abrirGerenciarExemplares(id))}>
              Controle de Exemplares
            </button>
            <button
              className="btn btn-outline btn-sm"
              onClick={ir(() => showSection('reservas', document.getElementById('nav-reservas'), { livroId: id }))}
            >
              Nova Reserva
            </button>
            <button
              className="btn btn-primary btn-sm"
              onClick={ir(() =>
                showSection('emprestimos', document.getElementById('nav-emprestimos'), { novo: { livroId: id } }),
              )}
            >
              Novo Empréstimo
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
