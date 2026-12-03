@echo off
cd /d "%~dp0"
echo Iniciando servidor de desenvolvimento...
echo Acesse: http://localhost:3000
echo Pressione Ctrl+C para encerrar.
echo.
npx --yes live-server --port=3000 --ignore=node_modules,_legado,dist,supabase,db,tests,scripts,.git --wait=150 --no-css-inject
