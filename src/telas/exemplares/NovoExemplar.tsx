import { useEffect, useState } from 'react';
import { escrever } from '../../lib/api';
import { Modal } from '../../componentes/Modal';
import { Seletor, type Opcao } from '../../componentes/Seletor';
import { useAlerta } from '../../componentes/useAlerta';

export const STATUS: Opcao[] = [
  { valor: 'Disponivel', rotulo: 'Disponível' },
  { valor: 'Manutencao', rotulo: 'Manutenção' },
  { valor: 'Baixado', rotulo: 'Baixado' },
];
export const MOTIVOS: Opcao[] = [
  { valor: '', rotulo: 'Selecione...' },
  ...['Perda', 'Extravio', 'Danificado', 'Descartado', 'Outro'].map((m) => ({ valor: m, rotulo: m })),
];

// Código patrimonial é gerado pelo banco; "Emprestado" só surge por um empréstimo.
export function NovoExemplar({
  livros,
  aoFechar,
  aoCriar,
}: {
  livros: Opcao[];
  aoFechar: () => void;
  aoCriar: (msg: string) => void;
}) {
  const [livro, setLivro] = useState('');
  const [status, setStatus] = useState('Disponivel');
  const [motivo, setMotivo] = useState('');
  const [previsto, setPrevisto] = useState<string | null | undefined>(undefined);
  const [ocupado, setOcupado] = useState(false);
  const [alerta, mostrarAlerta] = useAlerta();

  // Só uma prévia: a sequence avança de verdade no cadastro.
  useEffect(() => {
    apiQuery<string>('exemplarProximoCodigo').then(({ data }) => setPrevisto(data || null));
  }, []);

  async function cadastrar() {
    if (ocupado) return;
    if (!livro) return mostrarAlerta('Selecione o livro.', false);
    if (status === 'Baixado' && !motivo) return mostrarAlerta('Informe o motivo da baixa.', false);
    setOcupado(true);
    const res = await escrever('exemplarCriar', {
      livro_id: livro,
      status,
      motivo: status === 'Baixado' ? motivo : null,
    });
    setOcupado(false);
    if (res.ok) aoCriar(res.message);
    else mostrarAlerta(res.message, false);
  }

  return (
    <Modal titulo="Novo Exemplar" aoFechar={aoFechar}>
      <div className="form-grid">
        <div className="form-group col-full">
          <label>Livro *</label>
          <Seletor
            opcoes={[{ valor: '', rotulo: 'Selecione...' }, ...livros]}
            valor={livro}
            aoMudar={setLivro}
            rotulo="Livro"
          />
        </div>
        <div className="form-group col-full">
          <label>Código patrimonial</label>
          <p className="exemplar-codigo-auto">
            {previsto === undefined
              ? 'Calculando o próximo código...'
              : previsto
                ? `Código previsto: ${previsto}`
                : 'Gerado automaticamente ao cadastrar.'}
          </p>
        </div>
        <div className="form-group">
          <label>Status inicial *</label>
          <Seletor opcoes={STATUS} valor={status} aoMudar={setStatus} rotulo="Status inicial" />
        </div>
        {status === 'Baixado' && (
          <div className="form-group">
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
        <button className="btn btn-primary btn-sm" onClick={cadastrar} disabled={ocupado}>
          Cadastrar Exemplar
        </button>
      </div>
    </Modal>
  );
}
