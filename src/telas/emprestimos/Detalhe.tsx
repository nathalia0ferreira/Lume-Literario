import { useEffect, useState } from 'react';
import { EventoRecolhivel } from '../../componentes/LinhaDoTempo';
import { podeEscrever } from '../../lib/api';
import { fmtData, fmtHora, fmtMoeda } from '../../lib/formato';
import { Modal } from '../../componentes/Modal';
import { ModalCarregando } from '../../componentes/ModalCarregando';
import type { DetalheEmprestimo, EventoEmprestimo } from './tipos';

type Linha = { rotulo: string; valor: string; meta?: boolean };

// Detalhe de cada evento da linha do tempo. Leitor e exemplar já estão no cabeçalho;
// só o registro do empréstimo os repete, por ser "o que foi combinado no início".
function linhasDoEvento(ev: EventoEmprestimo, emp: DetalheEmprestimo): Linha[] {
  const L = (rotulo: string, valor: string | null | undefined, meta = false) =>
    valor ? { rotulo, valor, meta } : null;
  const responsavel = L('Responsável', ev.responsavel ? ev.responsavel.split('@')[0] : null, true);
  const atraso = emp.dias_atraso > 0 ? `${emp.dias_atraso} dia${emp.dias_atraso === 1 ? '' : 's'}` : null;
  let linhas: (Linha | null)[];
  if (ev.tipo === 'emprestimo')
    linhas = [
      L('Leitor', emp.usuario_nome),
      L('Exemplar', emp.exemplar_codigo),
      L('Retirada', fmtData(emp.data_retirada)),
      L('Prazo previsto', fmtData(emp.data_prevista)),
      responsavel,
    ];
  else if (ev.tipo === 'prazo_expirado') linhas = [];
  else if (ev.tipo === 'devolucao')
    linhas = [
      L('Resultado', atraso ? `${atraso} de atraso` : 'Dentro do prazo'),
      L('Multa', emp.multa_valor != null ? fmtMoeda(emp.multa_valor) : null),
      responsavel,
    ];
  else linhas = [responsavel];
  if (ev.quando) linhas.push(L('Horário', fmtHora(ev.quando), true));
  return linhas.filter((l): l is Linha => !!l);
}

function Evento({ ev, emp }: { ev: EventoEmprestimo; emp: DetalheEmprestimo }) {
  return (
    <EventoRecolhivel
      tipo={ev.tipo}
      titulo={ev.titulo + (ev.valor != null ? ' · ' + fmtMoeda(ev.valor) : '')}
      subtitulo={fmtData(ev.quando)}
      linhas={linhasDoEvento(ev, emp)}
    />
  );
}

export function Detalhe({
  id,
  aoFechar,
  aoErro,
  devolver,
  novoParaLeitor,
}: {
  id: string;
  aoFechar: () => void;
  aoErro: () => void;
  devolver: (id: string) => void;
  novoParaLeitor: (leitor: { id: string; nome: string }) => void;
}) {
  const [emp, setEmp] = useState<DetalheEmprestimo | null>(null);

  useEffect(() => {
    apiQuery<DetalheEmprestimo>('emprestimoDetalhe', { id }).then(({ data, error }) => {
      if (error || !data) aoErro();
      else setEmp(data);
    });
  }, [id, aoErro]);

  if (!emp) return <ModalCarregando titulo="Detalhes do Empréstimo" aoFechar={aoFechar} />;
  // Badge calculado das datas: o campo situacao desta resposta usa outro vocabulário que o da lista.
  const badge = emp.data_devolucao
    ? { texto: 'Devolvido', classe: 'success' }
    : emp.dias_atraso > 0
      ? { texto: 'Atrasado', classe: 'danger' }
      : { texto: 'Em andamento', classe: 'info' };
  // Links para os outros detalhes (Livro, Leitor, Exemplar) trocam este modal pelo outro.
  const ir = (abrir: () => void) => () => {
    aoFechar();
    abrir();
  };
  const item = (rotulo: string, valor: React.ReactNode) => (
    <div className="detalhe-item">
      <span className="detalhe-label">{rotulo}</span>
      <span className="detalhe-valor">{valor}</span>
    </div>
  );
  const link = (rotulo: string, texto: string, abrir: (() => void) | null) => (
    <div className="detalhe-item">
      <span className="detalhe-label">{rotulo}</span>
      <button type="button" className="btn-link detalhe-valor" onClick={abrir ? ir(abrir) : undefined}>
        {texto}
      </button>
    </div>
  );
  const eventos = emp.eventos ?? [];

  return (
    <Modal titulo="Detalhes do Empréstimo" tituloOculto aoFechar={aoFechar} classe="modal-box-leitor">
      <div className="detalhe-cabecalho livro-detalhe-cabecalho">
        <div>
          <p className="detalhe-titulo-livro">{emp.livro_titulo || '—'}</p>
          <p className="detalhe-autores-livro">{emp.autores || '—'}</p>
          <p className="codigo-patrimonial">{emp.exemplar_codigo || ''}</p>
        </div>
        <div>
          <span className={`badge badge-${badge.classe}`}>{badge.texto}</span>
        </div>
      </div>
      <div className="dashboard-block">
        <h4 className="livro-secao-titulo">Resumo</h4>
        <div className="detalhe-grid">
          {item('Estado', emp.data_devolucao ? 'Devolvido' : 'Em andamento')}
          {item('Resultado', emp.dias_atraso > 0 ? 'Com atraso' : 'No prazo')}
          {item('Retirada', fmtData(emp.data_retirada))}
          {item('Prazo', fmtData(emp.data_prevista))}
          {emp.data_devolucao && item('Devolvido em', fmtData(emp.data_devolucao))}
          {emp.dias_atraso > 0 && item('Dias de atraso', `${emp.dias_atraso} dia(s)`)}
          {emp.responsavel && item('Responsável', emp.responsavel.split('@')[0])}
        </div>
      </div>
      <div className="dashboard-block">
        <h4 className="livro-secao-titulo">Relacionados</h4>
        <div className="detalhe-grid">
          {link('Livro', emp.livro_titulo || '—', () => abrirDetalhesLivro(emp.livro_id))}
          {link('Leitor', emp.usuario_nome || '—', () => abrirDetalhesLeitor(emp.usuario_id))}
          {link(
            'Exemplar',
            emp.exemplar_codigo || '—',
            emp.exemplar_id ? () => abrirDetalheExemplar(emp.exemplar_id!) : null,
          )}
          {emp.multa_valor != null &&
            item('Multa', fmtMoeda(emp.multa_valor) + (emp.multa_pago ? ' (paga)' : ' (pendente)'))}
          {emp.multa_prevista != null && item('Valor da multa atual', fmtMoeda(emp.multa_prevista))}
        </div>
      </div>
      <div className="dashboard-block leitor-timeline-bloco">
        <h3 className="block-title">Linha do Tempo</h3>
        <div className="leitor-timeline">
          {eventos.length ? (
            <div className="leitor-timeline-eventos">
              {eventos.map((ev, i) => (
                <Evento key={i} ev={ev} emp={emp} />
              ))}
            </div>
          ) : (
            <p className="leitor-timeline-vazia">Sem movimentações registradas.</p>
          )}
        </div>
      </div>
      <div className="modal-actions">
        <button className="btn btn-danger btn-sm" onClick={aoFechar}>
          Fechar
        </button>
        {podeEscrever() && emp.data_devolucao && (
          <button
            className="btn btn-outline btn-sm"
            onClick={ir(() => novoParaLeitor({ id: emp.usuario_id, nome: emp.usuario_nome || '' }))}
          >
            Novo empréstimo
          </button>
        )}
        {podeEscrever() && !emp.data_devolucao && (
          <button className="btn btn-success btn-sm" onClick={ir(() => devolver(emp.emprestimo_id))}>
            Registrar Devolução
          </button>
        )}
      </div>
    </Modal>
  );
}
