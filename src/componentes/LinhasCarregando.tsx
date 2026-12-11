// Esqueleto da tabela no primeiro carregamento: mantém o layout e mostra que algo vem aí.
export function LinhasCarregando({ colunas, linhas = 5 }: { colunas: number; linhas?: number }) {
  return (
    <>
      {Array.from({ length: linhas }, (_, i) => (
        <tr key={i} className="linha-esqueleto" aria-hidden="true">
          {Array.from({ length: colunas }, (_, j) => (
            <td key={j}>
              <span className="esqueleto" />
            </td>
          ))}
        </tr>
      ))}
      <tr className="sr-only">
        <td colSpan={colunas}>Carregando...</td>
      </tr>
    </>
  );
}
