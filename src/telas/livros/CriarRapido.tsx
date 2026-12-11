import { useState } from 'react';
import { escrever } from '../../lib/api';
import { Modal } from '../../componentes/Modal';
import { useAlerta } from '../../componentes/useAlerta';
import type { Item } from '../../componentes/BuscaSelecao';

export type Tipo = 'autor' | 'categoria' | 'editora';

const CONFIG = {
  autor: { titulo: 'Novo Autor', acao: 'autorCriar', id: 'autor_id', nome: 'nome_autor', extras: [] },
  categoria: {
    titulo: 'Nova Categoria',
    acao: 'categoriaCriar',
    id: 'categoria_id',
    nome: 'nome_categoria',
    extras: [{ campo: 'descricao', rotulo: 'Descrição (opcional)' }],
  },
  editora: {
    titulo: 'Nova Editora',
    acao: 'editoraCriar',
    id: 'editora_id',
    nome: 'nome_editora',
    extras: [
      { campo: 'site', rotulo: 'Site (opcional)' },
      { campo: 'cidade', rotulo: 'Cidade (opcional)' },
    ],
  },
} as const;

// Criação rápida de autor/categoria/editora, por cima do formulário do livro.
export function CriarRapido({
  tipo,
  termo,
  aoFechar,
  aoCriar,
}: {
  tipo: Tipo;
  termo: string;
  aoFechar: () => void;
  aoCriar: (item: Item) => void;
}) {
  const c = CONFIG[tipo];
  const [valores, setValores] = useState<Record<string, string>>({ nome: termo });
  const [ocupado, setOcupado] = useState(false);
  const [alerta, mostrarAlerta] = useAlerta();

  async function criar() {
    if (ocupado) return;
    const nome = (valores.nome ?? '').trim();
    if (!nome) return mostrarAlerta(`Informe o nome ${tipo === 'autor' ? 'do autor' : `da ${tipo}`}.`, false);
    const payload: Record<string, string | null> = { nome };
    for (const e of c.extras) payload[e.campo] = valores[e.campo]?.trim() || null;
    setOcupado(true);
    const res = (await escrever(c.acao, payload)) as { ok: boolean; message: string; data?: Record<string, unknown> };
    setOcupado(false);
    if (!res.ok || !res.data) return mostrarAlerta(res.message, false);
    aoCriar({ id: String(res.data[c.id]), nome: String(res.data[c.nome]) });
  }

  const campo = (chave: string, rotulo: string, autoFocus = false) => (
    <div className="form-group col-full" key={chave}>
      <label htmlFor={`rapido-${chave}`}>{rotulo}</label>
      <input
        id={`rapido-${chave}`}
        type="text"
        autoFocus={autoFocus}
        value={valores[chave] ?? ''}
        onChange={(e) => setValores({ ...valores, [chave]: e.target.value })}
        onKeyDown={(e) => e.key === 'Enter' && criar()}
      />
    </div>
  );

  return (
    <Modal titulo={c.titulo} aoFechar={aoFechar} classe="modal-box-sm">
      <div className="form-grid">
        {campo('nome', 'Nome *', true)}
        {c.extras.map((e) => campo(e.campo, e.rotulo))}
      </div>
      {alerta}
      <div className="modal-actions">
        <button className="btn btn-danger btn-sm" onClick={aoFechar}>
          Cancelar
        </button>
        <button className="btn btn-primary btn-sm" onClick={criar} disabled={ocupado}>
          {c.titulo.replace(/^Nov[ao]/, 'Criar')}
        </button>
      </div>
    </Modal>
  );
}
