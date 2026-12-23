import { useEffect, useState } from 'react';
import { escrever } from '../../lib/api';
import { hojeStr } from '../../lib/formato';
import { Modal } from '../../componentes/Modal';
import { Seletor, type Opcao } from '../../componentes/Seletor';
import { useAlerta } from '../../componentes/useAlerta';
import type { NovoInicial } from './tipos';

type Resumo = { disponiveis: number; emprestados: number; reservas: number };
type ExemplarDisponivel = { exemplar_id: string; livro_id: string; codigo_patrimonial: string };

const SELECIONE: Opcao = { valor: '', rotulo: 'Selecione...' };

// Prazo sugerido de 14 dias: só agiliza o preenchimento, não é regra gravada no servidor.
function daquiA14Dias() {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().split('T')[0];
}

// Cascata Leitor -> Livro -> Exemplar disponível daquele livro.
export function NovoEmprestimo({
  inicial,
  leitores,
  livros,
  aoFechar,
  aoCriar,
}: {
  inicial: NovoInicial;
  leitores: Opcao[];
  livros: Opcao[];
  aoFechar: () => void;
  aoCriar: (msg: string) => void;
}) {
  const [usuario, setUsuario] = useState(inicial.leitor?.id ?? '');
  const [leitorFixo, setLeitorFixo] = useState(inicial.leitor?.nome ?? '');
  const [livro, setLivro] = useState(inicial.livroId ?? '');
  const [exemplar, setExemplar] = useState('');
  const [disponiveis, setDisponiveis] = useState<ExemplarDisponivel[]>([]);
  const [resumo, setResumo] = useState<Resumo | 'carregando' | null>(null);
  const [retirada, setRetirada] = useState(hojeStr());
  const [prevista, setPrevista] = useState(daquiA14Dias());
  const [ocupado, setOcupado] = useState(false);
  const [alerta, mostrarAlerta] = useAlerta();

  useEffect(() => {
    apiQuery<ExemplarDisponivel[]>('exemplaresDisponiveis').then(({ data }) => setDisponiveis(data ?? []));
  }, []);

  useEffect(() => {
    setExemplar('');
    if (!livro) return setResumo(null);
    let atual = true;
    setResumo('carregando');
    apiQuery<Resumo>('livroResumoDisponibilidade', { livro_id: livro }).then(({ data, error }) => {
      if (atual) setResumo(error || !data ? null : data);
    });
    return () => {
      atual = false;
    };
  }, [livro]);

  const doLivro = disponiveis.filter((e) => e.livro_id === livro);
  const exemplares: Opcao[] = !livro
    ? [{ valor: '', rotulo: 'Selecione um livro primeiro...' }]
    : doLivro.length
      ? [SELECIONE, ...doLivro.map((e) => ({ valor: e.exemplar_id, rotulo: e.codigo_patrimonial }))]
      : [{ valor: '', rotulo: 'Nenhum exemplar disponível para este livro' }];

  async function registrar() {
    if (ocupado) return;
    if (!usuario) return mostrarAlerta('Selecione o leitor.', false);
    if (!livro) return mostrarAlerta('Selecione o livro.', false);
    if (!exemplar) return mostrarAlerta('Selecione um exemplar disponível.', false);
    setOcupado(true);
    const res = await escrever('emprestimoCriar', {
      usuario_id: usuario,
      exemplar_id: exemplar,
      data_retirada: retirada,
      data_prevista: prevista,
    });
    setOcupado(false);
    if (res.ok) aoCriar(res.message);
    else mostrarAlerta(res.message, false);
  }

  return (
    <Modal titulo="Novo Empréstimo" aoFechar={aoFechar}>
      {alerta}
      <div className="form-grid">
        <div className="form-group">
          <label>Leitor *</label>
          {leitorFixo ? (
            <div className="leitor-fixo">
              <span className="leitor-fixo-nome">{leitorFixo}</span>
              <button type="button" className="leitor-fixo-alterar" onClick={() => setLeitorFixo('')}>
                Alterar
              </button>
            </div>
          ) : (
            <Seletor opcoes={[SELECIONE, ...leitores]} valor={usuario} aoMudar={setUsuario} rotulo="Leitor" />
          )}
        </div>
        <div className="form-group">
          <label>Livro *</label>
          <Seletor opcoes={[SELECIONE, ...livros]} valor={livro} aoMudar={setLivro} rotulo="Livro" />
        </div>
        {resumo && (
          <div className="emprestimo-resumo-livro col-full">
            {resumo === 'carregando' ? (
              <span className="emprestimo-resumo-carregando">Carregando disponibilidade...</span>
            ) : (
              <>
                <span className="emprestimo-resumo-item">
                  <strong>{resumo.disponiveis}</strong> disponível(is)
                </span>
                <span className="emprestimo-resumo-item">
                  <strong>{resumo.emprestados}</strong> emprestado(s)
                </span>
                <span className="emprestimo-resumo-item">
                  <strong>{resumo.reservas}</strong> reserva(s) ativa(s)
                </span>
              </>
            )}
          </div>
        )}
        <div className="form-group">
          <label>Exemplar Disponível *</label>
          <Seletor
            opcoes={exemplares}
            valor={exemplar}
            aoMudar={setExemplar}
            rotulo="Exemplar disponível"
            desabilitado={!doLivro.length}
          />
        </div>
        <div className="form-group">
          <label htmlFor="emprestimoDataRetirada">Data de Retirada *</label>
          <input
            type="date"
            id="emprestimoDataRetirada"
            value={retirada}
            onChange={(e) => setRetirada(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label htmlFor="emprestimoDataPrevista">Data Prevista Devolução *</label>
          <input
            type="date"
            id="emprestimoDataPrevista"
            value={prevista}
            onChange={(e) => setPrevista(e.target.value)}
          />
        </div>
      </div>
      <div className="modal-actions">
        <button className="btn btn-danger btn-sm" onClick={aoFechar}>
          Cancelar
        </button>
        <button className="btn btn-primary btn-sm" onClick={registrar} disabled={ocupado}>
          Registrar Empréstimo
        </button>
      </div>
    </Modal>
  );
}
