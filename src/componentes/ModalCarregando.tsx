import { Modal } from './Modal';

// Janela de detalhes enquanto os dados chegam: abre no clique, para a pessoa ver que funcionou.
export function ModalCarregando({ titulo, aoFechar }: { titulo: string; aoFechar: () => void }) {
  return (
    <Modal titulo={titulo} aoFechar={aoFechar} classe="modal-box-leitor">
      <div className="modal-carregando" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className="esqueleto" />
        ))}
      </div>
      <p className="sr-only" role="status">
        Carregando...
      </p>
      <div className="modal-actions">
        <button className="btn btn-danger btn-sm" onClick={aoFechar}>
          Fechar
        </button>
      </div>
    </Modal>
  );
}
