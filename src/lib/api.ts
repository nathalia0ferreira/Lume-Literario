export const PAGE_SIZE = 20;

export type Pagina<T> = { data: T[] | null; count?: number | null; error: { message: string } | null };

export const lerPagina = <T>(
  action: string,
  params: { page: number; pageSize: number; q: string } & Record<string, unknown>,
) => apiQuery<T[]>(action, params) as Promise<Pagina<T>>;

export const escrever = (action: string, payload?: object) => apiWrite(action, payload);

// Só 'consulta' não escreve; quem bloqueia de verdade é a API.
export const podeEscrever = () => papelAtual !== 'consulta';
