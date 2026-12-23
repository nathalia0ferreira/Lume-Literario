import { useEffect, useState } from 'react';

type Alerta = { msg: string; tipo: 'success' | 'error' };

// Mensagem de retorno que some sozinha em 5 s, como o showAlert do front antigo.
export function useAlerta() {
  const [alerta, setAlerta] = useState<Alerta | null>(null);
  useEffect(() => {
    if (!alerta) return;
    const t = setTimeout(() => setAlerta(null), 5000);
    return () => clearTimeout(t);
  }, [alerta]);
  const elemento = (
    <div aria-live="polite">
      {alerta && (
        <div className={`alert alert-${alerta.tipo}`} role="alert">
          {alerta.msg}
        </div>
      )}
    </div>
  );
  return [elemento, (msg: string, ok: boolean) => setAlerta({ msg, tipo: ok ? 'success' : 'error' })] as const;
}
