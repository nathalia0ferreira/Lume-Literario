// Erros do banco precisam chegar ao log_erro sem mudar a resposta nem expor dados digitados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchComRegistro } from '../supabase/functions/api/erros.mjs';

const BASE = 'https://exemplo.supabase.co';
async function chamar(caminho, status, corpo) {
  const registros = [];
  const buscar = async () => new Response(corpo ? JSON.stringify(corpo) : null, { status });
  const res = await fetchComRegistro(async (...r) => registros.push(r), buscar)(BASE + caminho);
  return { res, registros };
}

test('função inexistente no banco é registrada e a resposta segue intacta', async () => {
  const corpo = { code: 'PGRST202', message: 'função não encontrada' };
  const { res, registros } = await chamar('/rest/v1/rpc/registrar_devolucao?x=1', 404, corpo);
  assert.deepEqual(registros, [['PGRST202: função não encontrada', { caminho: '/rest/v1/rpc/registrar_devolucao' }]]);
  assert.deepEqual(await res.json(), corpo);
});

test('contagem com erro, sem corpo, também é registrada', async () => {
  assert.equal((await chamar('/rest/v1/livro', 500)).registros[0][0], 'HTTP 500: sem detalhe');
});

test('falha de rede é registrada sem a URL e continua chegando a quem chamou', async () => {
  const registros = [];
  const buscar = fetchComRegistro(
    async (...r) => registros.push(r),
    async () => {
      throw new TypeError('erro em ?email=eq.ana');
    },
  );
  await assert.rejects(buscar(BASE + '/rest/v1/usuario?email=eq.ana'), TypeError);
  assert.deepEqual(registros, [['falha de rede ao acessar o banco', { caminho: '/rest/v1/usuario' }]]);
});

test('valor fora do permitido (CHECK) é registrado', async () => {
  const { registros } = await chamar('/rest/v1/reserva', 400, { code: '23514', message: 'viola check' });
  assert.equal(registros.length, 1);
});

test('não registra sucesso, recusa normal, Auth nem falha do próprio log_erro', async () => {
  for (const [caminho, status, corpo] of [
    ['/rest/v1/livro', 200, []],
    ['/rest/v1/livro', 409, { code: '23505', message: 'x' }],
    ['/rest/v1/rpc/f', 400, { code: 'P0001', message: 'x' }],
    ['/auth/v1/user', 401, { message: 'x' }],
    ['/rest/v1/log_erro', 500, { code: '42501', message: 'x' }],
  ])
    assert.equal((await chamar(caminho, status, corpo)).registros.length, 0, caminho);
});

test('valor digitado não vai para o registro', async () => {
  const { registros } = await chamar('/rest/v1/usuario', 400, { code: '22P02', message: 'invalid: "123.456.789-00"' });
  assert.equal(registros[0][0], '22P02: valor inválido');
});
