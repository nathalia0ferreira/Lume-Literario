import { useCallback, useEffect, useState } from 'react';
import { escrever } from '../../lib/api';
import { avisar, useEvento } from '../../lib/eventos';
import { fmtData } from '../../lib/formato';
import { Modal } from '../../componentes/Modal';
import { Seletor } from '../../componentes/Seletor';
import { useAlerta } from '../../componentes/useAlerta';
import type { ExemplarDoLivro, LivroDetalhe } from '../livros/tipos';
import { BADGE, STATUS_PT } from './Exemplares';
import { MOTIVOS, STATUS } from './NovoExemplar';

// Os que ainda circulam primeiro.
const GRUPOS = [
  ['Disponivel', 'Disponíveis'],
  ['Emprestado', 'Emprestados'],
  ['Manutencao', 'Em manutenção'],
  ['Baixado', 'Baixados'],
] as const;
const BLOQUEADO = 'Registre a devolução antes de alterar o status ou excluir';

function Info({ ex }: { ex: ExemplarDoLivro }) {
  const item = (rotulo: string, valor: string) => (
    <div className="detalhe-item" key={rotulo}>
      <span className="detalhe-label">{rotulo}</span>
      <span className="detalhe-valor">{valor}</span>
    </div>
  );
  if (ex.status === 'Baixado')
    return (
      <>
        {ex.motivo_baixa && item('Motivo da baixa', ex.motivo_baixa)}
        {ex.updated_at && item('Baixado em', fmtData(ex.updated_at))}
      </>
    );
  if (ex.status === 'Manutencao') return ex.updated_at ? item('Em manutenção desde', fmtData(ex.updated_at)) : null;
  if (ex.status === 'Emprestado')
    return (
      <>
        {item('Emprestado para', ex.usuario_nome || 'Leitor')}
        {ex.atrasado && ex.dias_atraso
          ? item('Atraso', `${ex.dias_atraso} dia${ex.dias_atraso === 1 ? '' : 's'}`)
          : ex.data_prevista && item('Previsão', fmtData(ex.data_prevista))}
      </>
    );
  return <p className="exemplar-gerenciar-disponivel">Pronto para empréstimo.</p>;
}

export function ControleExemplares({ livroId, aoFechar }: { livroId: string; aoFechar: () => void }) {
  const [livro, setLivro] = useState<LivroDetalhe | null>(null);
  const [status, setStatus] = useState('Disponivel');
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [alerta, mostrarAlerta] = useAlerta();

  const carregar = useCallback(() => {
    apiQuery<LivroDetalhe>('livroDetalhe', { id: livroId }).then(({ data, error }) =>
      error || !data ? mostrarAlerta('Erro ao carregar exemplares.', false) : setLivro(data),
    );
  }, [livroId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(carregar, [carregar]);
  useEvento('lume:exemplares-mudaram', carregar);

  useEffect(() => {
    if (!menu) return;
    const fora = (e: MouseEvent) => !(e.target as Element).closest('.action-menu-wrap') && setMenu(null);
    document.addEventListener('click', fora);
    return () => document.removeEventListener('click', fora);
  }, [menu]);
  const acao = (fn: () => void) => () => {
    setMenu(null);
    fn();
  };

  async function adicionar() {
    if (ocupado) return;
    if (status === 'Baixado' && !motivo) return mostrarAlerta('Informe o motivo da baixa.', false);
    setOcupado(true);
    const res = await escrever('exemplarCriar', {
      livro_id: livroId,
      status,
      motivo: status === 'Baixado' ? motivo : null,
    });
    setOcupado(false);
    mostrarAlerta(res.message, res.ok);
    if (!res.ok) return;
    setStatus('Disponivel');
    setMotivo('');
    avisar('lume:exemplares-mudaram');
    avisar('lume:livros-mudaram');
  }

  const exemplares = livro?.exemplares ?? [];
  const reservas = livro?.reservas?.length ?? 0;
  const porStatus = (s: string) => exemplares.filter((e) => e.status === s);
  const chip = (valor: number, rotulo: string) => (
    <div className="leitor-resumo-chip" key={rotulo}>
      <span className="leitor-resumo-valor">{valor}</span>
      <span className="leitor-resumo-label">{rotulo}</span>
    </div>
  );

  return (
    <Modal titulo="Controle de Exemplares" aoFechar={aoFechar}>
      <div className="livro-gerenciar-resumo">
        <p className="livro-gerenciar-titulo">{livro?.titulo}</p>
        <p className="livro-gerenciar-autor">{livro?.autores}</p>
        <div className="livro-gerenciar-stats">
          {livro && (
            <>
              {chip(exemplares.length, exemplares.length === 1 ? 'Exemplar' : 'Exemplares')}
              {chip(porStatus('Disponivel').length, 'Disponíveis')}
              {/* Os demais só quando existem, para não poluir com "0 emprestados". */}
              {GRUPOS.slice(1).map(([s, rotulo]) => porStatus(s).length > 0 && chip(porStatus(s).length, rotulo))}
            </>
          )}
        </div>
      </div>
      {reservas > 0 && (
        <div className="livro-gerenciar-reservas-aviso">
          Este livro possui {reservas} reserva{reservas === 1 ? '' : 's'} ativa{reservas === 1 ? '' : 's'}.
        </div>
      )}
      {alerta}
      <div className="livro-exemplares-lista livro-exemplares-lista--cards">
        {!livro ? (
          <p className="loading">Carregando...</p>
        ) : !exemplares.length ? (
          <p className="livro-lista-vazia">Nenhum exemplar cadastrado.</p>
        ) : (
          GRUPOS.map(([s, rotulo]) => {
            const itens = porStatus(s);
            if (!itens.length) return null;
            return (
              <div key={s} className="exemplar-gerenciar-grupo">
                <p className="exemplar-gerenciar-grupo-titulo">
                  {rotulo} ({itens.length})
                </p>
                <div className="exemplar-gerenciar-grupo-cards">
                  {itens.map((ex) => (
                    <div key={ex.exemplar_id} className="exemplar-gerenciar-card">
                      <div className="exemplar-gerenciar-card-topo">
                        <span className="codigo-patrimonial">{ex.codigo_patrimonial}</span>
                        <span className={`badge badge-${BADGE[ex.status] || 'info'}`}>
                          {STATUS_PT[ex.status as keyof typeof STATUS_PT] || ex.status}
                        </span>
                        <div className="action-menu-wrap">
                          <button
                            className="btn-icon"
                            title="Ações"
                            aria-haspopup="true"
                            aria-expanded={menu === ex.exemplar_id}
                            aria-label={`Ações do exemplar ${ex.codigo_patrimonial}`}
                            onClick={() => setMenu(menu === ex.exemplar_id ? null : ex.exemplar_id)}
                          >
                            <svg
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              aria-hidden="true"
                            >
                              <circle cx="12" cy="5" r="1" />
                              <circle cx="12" cy="12" r="1" />
                              <circle cx="12" cy="19" r="1" />
                            </svg>
                          </button>
                          <div className={'action-menu' + (menu === ex.exemplar_id ? ' open' : '')} role="menu">
                            <button role="menuitem" onClick={acao(() => abrirDetalheExemplar(ex.exemplar_id, livroId))}>
                              Ver detalhes
                            </button>
                            <div className="action-menu-divider" />
                            <button
                              role="menuitem"
                              disabled={ex.status === 'Emprestado'}
                              title={ex.status === 'Emprestado' ? BLOQUEADO : undefined}
                              onClick={acao(() =>
                                abrirAlterarStatusExemplar(ex.exemplar_id, ex.codigo_patrimonial, ex.status),
                              )}
                            >
                              Alterar status
                            </button>
                            <div className="action-menu-divider" />
                            <button
                              role="menuitem"
                              className="action-menu-item--danger"
                              disabled={ex.status === 'Emprestado'}
                              title={ex.status === 'Emprestado' ? BLOQUEADO : undefined}
                              onClick={acao(() => deleteExemplar(ex.exemplar_id))}
                            >
                              Excluir
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="exemplar-gerenciar-card-info">
                        <Info ex={ex} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
      <h4 className="livro-gerenciar-secao-titulo">Adicionar exemplar</h4>
      <div className="livro-add-exemplar-row">
        <div className="form-group">
          <label>Status inicial</label>
          <Seletor opcoes={STATUS} valor={status} aoMudar={setStatus} rotulo="Status inicial" />
        </div>
        {status === 'Baixado' && (
          <div className="form-group">
            <label>Motivo da baixa</label>
            <Seletor opcoes={MOTIVOS} valor={motivo} aoMudar={setMotivo} rotulo="Motivo da baixa" />
          </div>
        )}
        <button className="btn btn-primary btn-sm" onClick={adicionar} disabled={ocupado}>
          Adicionar Exemplar
        </button>
      </div>
      <div className="modal-actions">
        <button className="btn btn-danger btn-sm" onClick={aoFechar}>
          Fechar
        </button>
      </div>
    </Modal>
  );
}
