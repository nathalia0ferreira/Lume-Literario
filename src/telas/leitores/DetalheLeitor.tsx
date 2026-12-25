import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { podeEscrever } from '../../lib/api';
import { useEvento } from '../../lib/eventos';
import { fmtCPF, fmtData, fmtTelefone } from '../../lib/formato';
import { Modal } from '../../componentes/Modal';
import { ModalCarregando } from '../../componentes/ModalCarregando';
import { LinhaDoTempo, type EventoHistorico } from '../../componentes/LinhaDoTempo';

type Leitor = {
  nome: string | null;
  ativo: boolean;
  cpf: string | null;
  telefone: string | null;
  email: string | null;
  data_cadastro: string | null;
  resumo: { emprestimosAtivos: number; reservasAtivas: number; multasPendentes: number } | null;
  eventos: EventoHistorico[] | null;
};

const MESES = 'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');

function Cartao({ rotulo, valor, icone }: { rotulo: string; valor: string; icone: ReactNode }) {
  return (
    <div className="leitor-info-card">
      <svg
        className="leitor-info-icone"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {icone}
      </svg>
      <div>
        <span className="leitor-info-label">{rotulo}</span>
        <span className="leitor-info-valor">{valor}</span>
      </div>
    </div>
  );
}

// Central do Leitor: dados, resumo e linha do tempo de tudo o que o leitor fez.
export function DetalheLeitor({
  id,
  aoFechar,
  aoErro,
}: {
  id: string;
  aoFechar: () => void;
  aoErro: (msg: string) => void;
}) {
  const [leitor, setLeitor] = useState<Leitor | null>(null);
  const carregar = useCallback(() => {
    apiQuery<Leitor>('usuarioDetalhe', { id }).then(({ data, error }) =>
      error || !data ? aoErro('Erro ao carregar detalhes do leitor.') : setLeitor(data),
    );
  }, [id, aoErro]);
  useEffect(carregar, [carregar]);
  useEvento('lume:leitores-mudaram', carregar);

  if (!leitor) return <ModalCarregando titulo="Central do Leitor" aoFechar={aoFechar} />;
  const [ano, mes] = (leitor.data_cadastro ?? '').split('-');
  const desde = mes
    ? `Leitor(a) cadastrado(a) desde ${MESES[parseInt(mes) - 1]} de ${ano}`
    : 'Leitor(a) cadastrado(a) na biblioteca';
  const resumo = leitor.resumo;
  const escreve = podeEscrever();
  const ir = (abrir: () => void) => () => {
    aoFechar();
    abrir();
  };
  const daqui = { id, nome: leitor.nome || '' };
  const chip = (valor: number | undefined, rotulo: string) => (
    <div className="leitor-resumo-chip">
      <span className="leitor-resumo-valor">{valor ?? 0}</span>
      <span className="leitor-resumo-label">{rotulo}</span>
    </div>
  );

  return (
    <Modal titulo="Central do Leitor" tituloOculto aoFechar={aoFechar} classe="modal-box-leitor">
      <div className="leitor-perfil-header">
        <div className="leitor-perfil-info">
          <p className="leitor-perfil-nome">{leitor.nome || '—'}</p>
          <p className="leitor-perfil-desde">{desde}</p>
        </div>
        <span className={`badge badge-${leitor.ativo ? 'success' : 'danger'}`}>
          {leitor.ativo ? 'Ativa' : 'Inativa'}
        </span>
      </div>
      <div className="leitor-info-cards">
        <Cartao
          rotulo="CPF"
          valor={fmtCPF(leitor.cpf) || '—'}
          icone={
            <>
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <path d="M2 10h20" />
              <path d="M6 15h4" />
            </>
          }
        />
        <Cartao
          rotulo="Telefone"
          valor={fmtTelefone(leitor.telefone)}
          icone={
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
          }
        />
        <Cartao
          rotulo="Email"
          valor={leitor.email || '—'}
          icone={
            <>
              <rect x="2" y="4" width="20" height="16" rx="2" />
              <path d="m2 7 10 6 10-6" />
            </>
          }
        />
        <Cartao
          rotulo="Data de cadastro"
          valor={fmtData(leitor.data_cadastro)}
          icone={
            <>
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </>
          }
        />
      </div>
      <div className="leitor-resumo-rapido">
        {chip(resumo?.emprestimosAtivos, 'Empréstimos ativos')}
        {chip(resumo?.reservasAtivas, 'Reservas ativas')}
        {chip(resumo?.multasPendentes, 'Multas pendentes')}
      </div>
      <div className="dashboard-block leitor-timeline-bloco">
        <h3 className="block-title">Linha do Tempo</h3>
        <div className="leitor-timeline">
          <LinhaDoTempo
            eventos={leitor.eventos ?? []}
            vazio="Este leitor ainda não possui histórico de movimentações."
            contexto="leitor"
          />
        </div>
      </div>
      <div className="modal-actions leitor-detalhe-acoes">
        <button className="btn btn-danger btn-sm" onClick={aoFechar}>
          Fechar
        </button>
        {escreve && leitor.ativo && (
          <>
            <button
              className="btn btn-outline btn-sm"
              onClick={ir(() => showSection('reservas', document.getElementById('nav-reservas'), { leitor: daqui }))}
            >
              Nova Reserva
            </button>
            <button
              className="btn btn-outline btn-sm"
              onClick={ir(() =>
                showSection('emprestimos', document.getElementById('nav-emprestimos'), { novo: { leitor: daqui } }),
              )}
            >
              Novo Empréstimo
            </button>
          </>
        )}
        {escreve && (
          <button className="btn btn-primary btn-sm" onClick={ir(() => window.openEditUsuario(id))}>
            Editar Cadastro
          </button>
        )}
      </div>
    </Modal>
  );
}
