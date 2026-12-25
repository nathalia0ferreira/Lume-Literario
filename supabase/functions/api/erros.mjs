// Regra de negócio e registro repetido ou vinculado são recusas normais, não falhas.
const RECUSAS = ['P0001', '23505', '23503'];

/**
 * fetch que avisa quando o banco recusa uma chamada. O supabase-js devolve esses erros em vez de
 * lançar, então sem isto eles nunca chegam ao log_erro.
 */
export function fetchComRegistro(registrar, buscar = fetch) {
  return async (url, opcoes) => {
    const caminho = new URL(url instanceof Request ? url.url : url).pathname;
    // O próprio log_erro fica de fora: se ele falhar, registrar de novo entraria em laço.
    const observar = caminho.startsWith('/rest/v1/') && !caminho.endsWith('/log_erro');
    let res;
    try {
      res = await buscar(url, opcoes);
    } catch (e) {
      // Sem a mensagem original: ela traz a URL com os filtros da consulta.
      if (observar) await registrar('falha de rede ao acessar o banco', { caminho });
      throw e;
    }
    if (res.ok || !observar) return res;
    const corpo = await res
      .clone()
      .json()
      .catch(() => ({})); // contagens (HEAD) não trazem corpo
    const codigo = String(corpo.code ?? '');
    // Classe 22 (valor inválido) repete na mensagem o que foi digitado: guarda só o código.
    const mensagem = codigo.startsWith('22') ? 'valor inválido' : corpo.message || 'sem detalhe';
    if (!RECUSAS.includes(codigo)) await registrar(`${codigo || `HTTP ${res.status}`}: ${mensagem}`, { caminho });
    return res;
  };
}
