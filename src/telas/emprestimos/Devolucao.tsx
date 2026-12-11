import { useEffect, useState } from 'react';
import { escrever } from '../../lib/api';
import { avisarEmprestimosMudaram } from '../../lib/eventos';
import { fmtData, fmtMoeda, hojeStr } from '../../lib/formato';
import { Modal } from '../../componentes/Modal';
import type { DetalheEmprestimo } from './tipos';

// Confirmação da devolução com a multa prevista (mesma conta do registrar_devolucao no banco).
export function Devolucao({
  id,
  aoFechar,
  aoTerminar,
}: {
  id: string;
  aoFechar: () => void;
  aoTerminar: (msg: string, ok: boolean) => void;
}) {
  const [emp, setEmp] = useState<DetalheEmprestimo | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    apiQuery<DetalheEmprestimo>('emprestimoDetalhe', { id }).then(({ data, error }) => {
      if (error || !data) aoTerminar('Erro ao carregar empréstimo.', false);
      else setEmp(data);
    });
  }, [id, aoTerminar]);

  async function confirmar() {
    if (ocupado) return;
    setOcupado(true);
    const res = await escrever('emprestimoDevolver', { id });
    setOcupado(false);
    aoTerminar(res.message, res.ok);
    if (res.ok) avisarEmprestimosMudaram();
  }

  if (!emp) return null;
  const item = (rotulo: string, valor: string) => (
    <div className="detalhe-item">
      <span className="detalhe-label">{rotulo}</span>
      <span className="detalhe-valor">{valor}</span>
    </div>
  );
  return (
    <Modal titulo="Registrar Devolução" aoFechar={aoFechar} classe="modal-confirm">
      <div className="detalhe-cabecalho">
        <p className="detalhe-titulo-livro">{emp.livro_titulo || '—'}</p>
        <p className="detalhe-autores-livro">{emp.usuario_nome || '—'}</p>
      </div>
      <div className="detalhe-grid">
        {item('Exemplar', emp.exemplar_codigo || '—')}
        {item('Retirada', fmtData(emp.data_retirada))}
        {item('Prevista', fmtData(emp.data_prevista))}
        {item('Hoje', fmtData(hojeStr()))}
        {emp.dias_atraso > 0 && item('Dias de atraso', `${emp.dias_atraso} dia(s)`)}
        {emp.dias_atraso > 0 && item('Multa prevista', fmtMoeda(emp.multa_prevista ?? 0))}
      </div>
      <div className="modal-actions">
        <button className="btn btn-danger btn-sm" onClick={aoFechar}>
          Cancelar
        </button>
        <button className="btn btn-success btn-sm" onClick={confirmar} disabled={ocupado}>
          Registrar Devolução
        </button>
      </div>
    </Modal>
  );
}
