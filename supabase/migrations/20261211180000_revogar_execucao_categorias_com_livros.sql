-- categorias_com_livros() é SECURITY DEFINER e só a Edge Function a chama (service_role,
-- action dashboardCategorias). Fecha a execução via /rest/v1/rpc para anon/authenticated
-- (lints 0028/0029 do Supabase).
revoke execute on function public.categorias_com_livros() from public, anon, authenticated;
grant execute on function public.categorias_com_livros() to service_role;
