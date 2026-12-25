// A API chama o banco pelo nome: rotina ausente ou criada como PROCEDURE só falharia em uso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const ler = (caminho) => readFileSync(new URL(caminho, raiz), 'utf8');
const pasta = 'supabase/functions/api/';
const api = readdirSync(new URL(pasta, raiz), { recursive: true })
  .filter((f) => f.endsWith('.ts'))
  .map((f) => ler(pasta + f.replaceAll('\\', '/')))
  .join('\n');

test('toda rotina chamada pela API existe como FUNCTION no schema', () => {
  const schema = ler('db/schema.sql');
  const rotinas = new Set([...api.matchAll(/\.rpc\(\s*'(\w+)'/g)].map((m) => m[1]));
  assert.ok(rotinas.has('registrar_devolucao'));
  for (const r of rotinas) assert.match(schema, new RegExp(`CREATE (OR REPLACE )?FUNCTION (public\\.)?${r}\\(`), r);
});
