// URL de la API inyectada en tiempo de build (Vercel: Settings → Environment Variables).
// Solo las variables con prefijo VITE_ llegan al navegador: aquí NUNCA debe haber secretos.
export function apiBase(env = import.meta.env) {
  const url = env.VITE_API_URL;
  if (!url) throw new Error('VITE_API_URL no está definida');
  if (env.PROD && !url.startsWith('https://')) throw new Error('En producción VITE_API_URL debe usar https://');
  return url.replace(/\/+$/, '');
}

async function pedir(ruta, opciones = {}) {
  const r = await fetch(apiBase() + ruta, {
    ...opciones,
    headers: { 'Content-Type': 'application/json', ...opciones.headers },
  });
  if (r.status === 204) return null;
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(cuerpo.error || `HTTP ${r.status}`);
  return cuerpo;
}

export const api = {
  listar: (cursor) => pedir(`/api/tareas?limite=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`),
  crear: (titulo) => pedir('/api/tareas', { method: 'POST', body: JSON.stringify({ titulo }) }),
  cambiarEstado: (id, estado) => pedir(`/api/tareas/${id}`, { method: 'PATCH', body: JSON.stringify({ estado }) }),
  eliminar: (id) => pedir(`/api/tareas/${id}`, { method: 'DELETE' }),
};
