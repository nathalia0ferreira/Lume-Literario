import { useEffect, useState } from 'react';
import { escrever, lerPagina, PAGE_SIZE, podeEscrever, type Pagina } from '../lib/api';
import { fmtMoeda } from '../lib/formato';
import { Destaque } from '../componentes/Destaque';
import { LinhasCarregando } from '../componentes/LinhasCarregando';
import { Paginacao } from '../componentes/Paginacao';
import { useAlerta } from '../componentes/useAlerta';
import { useConfirmacao } from '../componentes/useConfirmacao';

type Multa = {
  multa_id: string;
  usuario_nome: string | null;
  livro_titulo: string | null;
  dias: number;
  valor_dia: number;
  total: number | null;
  pago: boolean;
  aberto: boolean;
};

export function Multas() {
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [pagina, setPagina] = useState(1);
  const [resultado, setResultado] = useState<Pagina<Multa> | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [recarga, setRecarga] = useState(0);
  const [pagando, setPagando] = useState(false);
  const [alerta, mostrarAlerta] = useAlerta();
  const [confirmacao, confirmar] = useConfirmacao();

  // Espera 300 ms sem digitar antes de buscar, para não chamar a API a cada tecla.
  useEffect(() => {
    const t = setTimeout(() => {
      setTermo(busca.trim());
      setPagina(1);
    }, 300);
    return () => clearTimeout(t);
  }, [busca]);

  useEffect(() => {
    let atual = true;
    setCarregando(true);
    lerPagina<Multa>('multasPagina', { page: pagina, pageSize: PAGE_SIZE, q: termo }).then((r) => {
      if (atual) {
        setResultado(r);
        setCarregando(false);
      }
    });
    return () => {
      atual = false;
    };
  }, [termo, pagina, recarga]);

  async function pagar(id: string) {
    if (pagando) return;
    if (!(await confirmar('Registrar pagamento', 'Confirmar o pagamento desta multa?', 'Registrar pagamento'))) return;
    setPagando(true);
    const res = await escrever('multaPagar', { id });
    setPagando(false);
    mostrarAlerta(res.message, res.ok);
    if (res.ok) setRecarga((n) => n + 1);
  }

  const linhas = resultado?.data ?? [];
  const total = Number(resultado?.count) || 0;

  return (
    <>
      <div className="page-header">
        <h2>Multas</h2>
      </div>
      {alerta}
      <div className="search-row">
        <input
          type="search"
          placeholder="Buscar em todos os registros..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          aria-label="Buscar multa"
        />
        <span className="search-hint" aria-live="polite">
          {resultado && !resultado.error && (termo ? `${total} resultado(s) para "${termo}"` : `${total} registro(s)`)}
        </span>
      </div>
      <div className={'table-wrap' + (carregando && resultado ? ' atualizando' : '')} aria-busy={carregando}>
        <table>
          <thead>
            <tr>
              <th scope="col">ID</th>
              <th scope="col">Leitor</th>
              <th scope="col">Livro</th>
              <th scope="col">Dias Atraso</th>
              <th scope="col">Valor/Dia</th>
              <th scope="col">Total</th>
              <th scope="col">Situação</th>
              <th scope="col">Ações</th>
            </tr>
          </thead>
          <tbody>
            {!resultado ? (
              <LinhasCarregando colunas={8} />
            ) : resultado.error ? (
              <tr>
                <td colSpan={8} className="empty-state">
                  Erro: {resultado.error.message}
                </td>
              </tr>
            ) : !linhas.length ? (
              <tr>
                <td colSpan={8} className="empty-state">
                  Nenhuma multa encontrada.
                </td>
              </tr>
            ) : (
              <>
                {linhas.map((m) => (
                  <tr key={m.multa_id}>
                    <td data-label="ID" title={m.multa_id}>
                      {m.multa_id.slice(0, 8)}
                    </td>
                    <td data-label="Leitor">
                      {m.usuario_nome ? <Destaque texto={m.usuario_nome} termo={termo} /> : 'N/A'}
                    </td>
                    <td data-label="Livro">
                      {m.livro_titulo ? <Destaque texto={m.livro_titulo} termo={termo} /> : 'N/A'}
                    </td>
                    <td data-label="Dias">
                      {m.dias}
                      {m.aberto && ' *'}
                    </td>
                    <td data-label="Valor/Dia">{fmtMoeda(m.valor_dia)}</td>
                    <td data-label="Total">
                      <strong>
                        {fmtMoeda(m.total)}
                        {m.aberto && ' *'}
                      </strong>
                    </td>
                    <td data-label="Situação">
                      {m.pago ? (
                        <span className="badge badge-success">Pago</span>
                      ) : (
                        <span className="badge badge-danger">Pendente</span>
                      )}
                    </td>
                    <td className="td-actions">
                      {podeEscrever() && !m.pago ? (
                        <button
                          className="btn btn-success btn-sm"
                          onClick={() => pagar(m.multa_id)}
                          disabled={pagando}
                          aria-label="Pagar multa"
                        >
                          Pagar
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
                {linhas.some((m) => m.aberto) && (
                  <tr className="note-row">
                    <td colSpan={8}>* Em aberto — valor atualizado diariamente até a devolução.</td>
                  </tr>
                )}
              </>
            )}
          </tbody>
        </table>
      </div>
      <div>
        {resultado && !resultado.error && linhas.length > 0 && (
          <Paginacao
            total={total}
            pagina={pagina}
            irPara={(p) => {
              setPagina(p);
              document.getElementById('multas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        )}
      </div>
      {confirmacao}
    </>
  );
}
