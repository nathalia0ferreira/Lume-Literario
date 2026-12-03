create table public.ping (
  id smallint primary key default 1 check (id = 1),
  atualizado_em timestamptz not null default now()
);
comment on table public.ping is 'Linha única consultada pelo monitor externo (mantém o projeto ativo)';

alter table public.ping enable row level security;

create policy "ping: qualquer um pode ler"
  on public.ping
  for select
  to anon, authenticated
  using (true);

insert into public.ping (id) values (1);
;
