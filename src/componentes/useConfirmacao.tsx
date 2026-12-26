import { useState } from 'react';
import { Modal } from './Modal';

type Pedido = { titulo: string; texto: string; acao: string; responder: (sim: boolean) => void };

// Substitui o confirm() do navegador, que aparece fora do visual do sistema.
export function useConfirmacao() {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const confirmar = (titulo: string, texto: string, acao: string) =>
    new Promise<boolean>((responder) => setPedido({ titulo, texto, acao, responder }));
  const fechar = (sim: boolean) => {
    pedido?.responder(sim);
    setPedido(null);
  };
  const elemento = pedido && (
    <Modal titulo={pedido.titulo} aoFechar={() => fechar(false)} classe="modal-confirm">
      <p>{pedido.texto}</p>
      <div className="modal-actions">
        <button className="btn btn-danger btn-sm" onClick={() => fechar(false)}>
          Voltar
        </button>
        <button className="btn btn-primary btn-sm" onClick={() => fechar(true)}>
          {pedido.acao}
        </button>
      </div>
    </Modal>
  );
  return [elemento, confirmar] as const;
}
