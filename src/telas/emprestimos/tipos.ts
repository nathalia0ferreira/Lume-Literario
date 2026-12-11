export type EventoEmprestimo = {
  tipo: string;
  titulo: string;
  quando: string;
  valor?: number | null;
  responsavel?: string | null;
};

// Resposta de 'emprestimoDetalhe' (usada pelo detalhe e pela devolução).
export type DetalheEmprestimo = {
  emprestimo_id: string;
  livro_id: string;
  livro_titulo: string | null;
  autores: string | null;
  exemplar_id: string | null;
  exemplar_codigo: string | null;
  usuario_id: string;
  usuario_nome: string | null;
  data_retirada: string;
  data_prevista: string;
  data_devolucao: string | null;
  dias_atraso: number;
  multa_valor: number | null;
  multa_pago: boolean | null;
  multa_prevista: number | null;
  responsavel: string | null;
  eventos: EventoEmprestimo[] | null;
};

// Dados iniciais da tela: abrir já com o modal "Novo Empréstimo", opcionalmente com leitor ou livro escolhido.
export type NovoInicial = { leitor?: { id: string; nome: string }; livroId?: string };
