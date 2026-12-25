import { useCallback, useEffect, useState } from 'react';
import { podeEscrever } from '../../lib/api';
import { useEvento } from '../../lib/eventos';
import { fmtData } from '../../lib/formato';
import { Modal } from '../../componentes/Modal';
import { ModalCarregando } from '../../componentes/ModalCarregando';
import { LinhaDoTempo, type EventoHistorico } from '../../componentes/LinhaDoTempo';
import { BADGE, STATUS_PT } from './Exemplares';

type Exemplar = {
  exemplar_id: string;
  codigo_patrimonial: string | null;
  status: string;
  livro_id: string | null;
  livro_titulo: string | null;
  livro_isbn: string | null;
  livro_categoria: string | null;
  livro_editora: string | null;
  livro_ano: number | null;
  created_at: string | null;
  updated_at: string | null;
  motivo_baixa: string | null;
  totalEmprestimos: number | null;
  ultimo_emprestimo_id: string | null;
  emprestimo_atual_id: string | null;
  usuario_nome: string | null;
  data_retirada: string | null;
  data_prevista: string | null;
  atrasado: boolean | null;
  dias_atraso: number | null;
  reservasAtivasLivro: { usuario_nome: string | null; data_reserva: string }[] | null;
  eventos: EventoHistorico[] | null;
};

const item = (rotulo: string, valor: React.ReactNode) => (
  <div className="detalhe-item">
    <span className="detalhe-label">{rotulo}</span>
    <span className="detalhe-valor">{valor}</span>
  </div>
);

// livroOrigem: aberto pelo Detalhe do Livro, então mostra "Voltar ao Livro".
export function DetalheExemplar({
  id,
  livroOrigem,
  aoFechar,
  aoErro,
}: {
  id: string;
  livroOrigem?: string;
  aoFechar: () => void;
  aoErro: (msg: string) => void;
}) {
  const [ex, setEx] = useState<Exemplar | null>(null);
  const carregar = useCallback(() => {
    apiQuery<Exemplar>('exemplarDetalhe', { id }).then(({ data, error }) =>
      error || !data ? aoErro('Erro ao carregar detalhes do exemplar.') : setEx(data),
    );
  }, [id, aoErro]);
  useEffect(carregar, [carregar]);
  useEvento('lume:exemplares-mudaram', carregar);

  if (!ex) return <ModalCarregando titulo="Detalhes do Exemplar" aoFechar={aoFechar} />;
  const eventos = ex.eventos ?? [];
  const status = STATUS_PT[ex.status as keyof typeof STATUS_PT] || ex.status;
  // eventos vem do mais recente para o mais antigo.
  const ultimoEmprestimo = eventos.find((e) => e.tipo === 'emprestimo');
  const ultimaBaixa = eventos.find((e) => e.tipo === 'status_alterado' && e.para === 'Baixado');
  const reservas = ex.reservasAtivasLivro ?? [];
  const escreve = podeEscrever();
  const total = ex.totalEmprestimos || 0;
  const bloqueio =
    ex.status === 'Emprestado'
      ? 'Registre a devolução antes de excluir.'
      : total > 0
        ? 'Exemplar com histórico de circulação — utilize o status Baixado.'
        : '';
  const ir = (abrir: () => void) => () => {
    aoFechar();
    abrir();
  };

  return (
    <Modal titulo="Detalhes do Exemplar" tituloOculto aoFechar={aoFechar} classe="modal-box-leitor">
      <div className="detalhe-cabecalho livro-detalhe-cabecalho">
        <div>
          <p className="detalhe-titulo-livro">
            {ex.livro_id ? (
              <button
                type="button"
                className="detalhe-titulo-livro-link"
                onClick={ir(() => abrirDetalhesLivro(ex.livro_id!))}
              >
                {ex.livro_titulo || '—'}
              </button>
            ) : (
              ex.livro_titulo || '—'
            )}
          </p>
          <p className="codigo-patrimonial">{ex.codigo_patrimonial || '—'}</p>
        </div>
        <div>
          <span className={`badge badge-${BADGE[ex.status] || 'info'}`}>{status}</span>
        </div>
      </div>

      <div className="dashboard-block">
        <h4 className="livro-secao-titulo">Informações</h4>
        <div className="detalhe-grid">
          {item('ISBN', ex.livro_isbn || '—')}
          {item('Categoria', ex.livro_categoria || '—')}
          {item('Editora', ex.livro_editora || '—')}
          {item('Ano', ex.livro_ano || '—')}
          {item('Status', status)}
          {item('Data de cadastro', fmtData(ex.created_at))}
          {ex.status === 'Baixado' && ex.motivo_baixa && (
            <>
              {item('Motivo', ex.motivo_baixa)}
              {/* updated_at = última troca de status, o único UPDATE feito em exemplar. */}
              {ex.updated_at && item('Data da baixa', fmtData(ex.updated_at))}
              {ultimaBaixa?.responsavel && item('Responsável', ultimaBaixa.responsavel.split('@')[0])}
            </>
          )}
        </div>
      </div>

      <div className="dashboard-block">
        <h4 className="livro-secao-titulo">Estatísticas</h4>
        <div className="detalhe-grid">
          {item('Total de empréstimos', total)}
          {item(
            'Último uso',
            ex.ultimo_emprestimo_id ? (
              <button
                type="button"
                className="btn-link detalhe-valor"
                onClick={ir(() => window.abrirDetalhesEmprestimo(ex.ultimo_emprestimo_id!))}
              >
                {ultimoEmprestimo ? fmtData(ultimoEmprestimo.quando) : 'Nunca emprestado'}
              </button>
            ) : (
              'Nunca emprestado'
            ),
          )}
        </div>
      </div>

      {ex.status === 'Emprestado' && (
        <div className="dashboard-block">
          <h4 className="livro-secao-titulo">Empréstimo atual</h4>
          <div className="detalhe-grid">
            {item('Leitor', ex.usuario_nome || '—')}
            {item('Retirada', fmtData(ex.data_retirada))}
            {item('Prazo', fmtData(ex.data_prevista))}
            {ex.atrasado &&
              !!ex.dias_atraso &&
              item('Atraso', `${ex.dias_atraso} dia${ex.dias_atraso === 1 ? '' : 's'}`)}
            {ex.emprestimo_atual_id &&
              item(
                'Empréstimo',
                <button
                  type="button"
                  className="btn-link detalhe-valor"
                  onClick={ir(() => window.abrirDetalhesEmprestimo(ex.emprestimo_atual_id!))}
                >
                  Ver detalhes
                </button>,
              )}
          </div>
        </div>
      )}

      {reservas.length > 0 && (
        <div className="dashboard-block">
          <h4 className="livro-secao-titulo">Reservas deste livro ({reservas.length})</h4>
          <div className="livro-exemplares-lista">
            {reservas.map((r, i) => (
              <div key={i} className="livro-exemplar-item">
                <span className="livro-exemplar-codigo">{r.usuario_nome || '—'}</span>
                <span className="livro-exemplar-info">
                  {i + 1}ª posição · desde {fmtData(r.data_reserva)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="dashboard-block leitor-timeline-bloco">
        <h4 className="livro-secao-titulo">Histórico deste exemplar</h4>
        <div className="leitor-timeline">
          {/* Histórico de uma cópia só costuma ser curto: já abre expandido. */}
          <LinhaDoTempo
            eventos={eventos}
            vazio="Este exemplar ainda não possui movimentações."
            contexto="livro"
            expandido
          />
        </div>
      </div>

      <div className="modal-actions livro-detalhe-acoes">
        <button className="btn btn-danger btn-sm" onClick={aoFechar}>
          Fechar
        </button>
        {escreve && (
          <button
            className="btn btn-ghost btn-sm"
            disabled={!!bloqueio}
            title={bloqueio}
            onClick={() => deleteExemplar(ex.exemplar_id)}
          >
            Excluir
          </button>
        )}
        {livroOrigem && (
          <button className="btn btn-ghost btn-sm" onClick={ir(() => abrirDetalhesLivro(livroOrigem))}>
            Voltar ao Livro
          </button>
        )}
        {escreve && ex.status !== 'Emprestado' && (
          <button
            className="btn btn-primary btn-sm"
            onClick={() => abrirAlterarStatusExemplar(ex.exemplar_id, ex.codigo_patrimonial || '', ex.status)}
          >
            Alterar Status
          </button>
        )}
      </div>
    </Modal>
  );
}
