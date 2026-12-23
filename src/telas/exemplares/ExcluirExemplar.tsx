import { useEffect, useState } from 'react';
import { escrever } from '../../lib/api';
import { Modal } from '../../componentes/Modal';

// Exclusão física só para cópia cadastrada por engano e nunca usada; nos outros casos explica o
// motivo em vez de deixar clicar e falhar no servidor.
export function ExcluirExemplar({
  id,
  aoFechar,
  aoExcluir,
}: {
  id: string;
  aoFechar: () => void;
  aoExcluir: (msg: string, ok: boolean) => void;
}) {
  const [bloqueio, setBloqueio] = useState<string | null | undefined>(undefined);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    apiQuery<{ status: string; totalEmprestimos: number | null }>('exemplarDetalhe', { id }).then(({ data }) =>
      setBloqueio(
        data?.status === 'Emprestado'
          ? 'Este exemplar está emprestado no momento. Registre a devolução antes de excluir.'
          : (data?.totalEmprestimos || 0) > 0
            ? 'Este exemplar possui histórico de circulação. Utilize o status Baixado em vez de excluir.'
            : null,
      ),
    );
  }, [id]);

  async function excluir() {
    if (ocupado) return;
    setOcupado(true);
    const res = await escrever('exemplarExcluir', { id });
    aoExcluir(res.message, res.ok);
  }

  if (bloqueio === undefined) return null;
  if (bloqueio)
    return (
      <Modal titulo="Não é possível excluir" aoFechar={aoFechar} classe="modal-confirm">
        <p>{bloqueio}</p>
        <div className="modal-actions">
          <button className="btn btn-primary btn-sm" onClick={aoFechar}>
            Entendi
          </button>
        </div>
      </Modal>
    );
  return (
    <Modal titulo="Confirmar Exclusão" aoFechar={aoFechar} classe="modal-confirm">
      <p>
        Tem certeza que deseja excluir este exemplar? Esta ação <strong>não pode ser desfeita</strong>.
      </p>
      <div className="modal-actions">
        <button className="btn btn-danger btn-sm" onClick={aoFechar}>
          Cancelar
        </button>
        <button className="btn btn-primary btn-sm" onClick={excluir} disabled={ocupado}>
          Excluir permanentemente
        </button>
      </div>
    </Modal>
  );
}
