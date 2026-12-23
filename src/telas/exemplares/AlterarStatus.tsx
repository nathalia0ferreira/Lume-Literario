import { useState } from 'react';
import { escrever } from '../../lib/api';
import { Modal } from '../../componentes/Modal';
import { Seletor } from '../../componentes/Seletor';
import { useAlerta } from '../../componentes/useAlerta';
import { MOTIVOS, STATUS } from './NovoExemplar';

export type AlvoStatus = { id: string; codigo: string; status: string };

// Nunca oferece "Emprestado" (só surge por um empréstimo); Baixado exige motivo, como no servidor.
export function AlterarStatus({
  alvo,
  aoFechar,
  aoSalvar,
}: {
  alvo: AlvoStatus;
  aoFechar: () => void;
  aoSalvar: (msg: string) => void;
}) {
  const [status, setStatus] = useState(STATUS.some((s) => s.valor === alvo.status) ? alvo.status : 'Disponivel');
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [alerta, mostrarAlerta] = useAlerta();

  async function salvar() {
    if (ocupado) return;
    if (status === 'Baixado' && !motivo) return mostrarAlerta('Informe o motivo da baixa.', false);
    setOcupado(true);
    const res = await escrever('exemplarAtualizarStatus', {
      id: alvo.id,
      status,
      motivo: status === 'Baixado' ? motivo : null,
    });
    setOcupado(false);
    if (res.ok) aoSalvar(res.message);
    else mostrarAlerta(res.message, false);
  }

  return (
    <Modal titulo="Alterar Status" aoFechar={aoFechar}>
      {alvo.codigo && <p className="livro-gerenciar-subtitulo">Exemplar {alvo.codigo}</p>}
      <div className="form-grid">
        <div className="form-group col-full">
          <label>Novo status *</label>
          <Seletor opcoes={STATUS} valor={status} aoMudar={setStatus} rotulo="Novo status" />
        </div>
        {status === 'Baixado' && (
          <div className="form-group col-full">
            <label>Motivo da baixa *</label>
            <Seletor opcoes={MOTIVOS} valor={motivo} aoMudar={setMotivo} rotulo="Motivo da baixa" />
          </div>
        )}
      </div>
      {alerta}
      <div className="modal-actions">
        <button className="btn btn-danger btn-sm" onClick={aoFechar}>
          Cancelar
        </button>
        <button className="btn btn-primary btn-sm" onClick={salvar} disabled={ocupado}>
          Salvar
        </button>
      </div>
    </Modal>
  );
}
