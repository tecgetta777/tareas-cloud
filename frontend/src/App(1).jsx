import { useEffect, useState } from 'react';
import { api } from './api.js';

const SIGUIENTE = { pendiente: 'en_progreso', en_progreso: 'completada', completada: 'pendiente' };
const ETIQUETA = { pendiente: 'Pendiente', en_progreso: 'En progreso', completada: 'Completada' };

export default function App() {
  const [tareas, setTareas] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [titulo, setTitulo] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);

  const cargar = async (c) => {
    try {
      setCargando(true);
      const r = await api.listar(c);
      setTareas((prev) => (c ? [...prev, ...r.datos] : r.datos));
      setCursor(r.siguiente);
      setError('');
    } catch (e) { setError(`No se pudo cargar: ${e.message}`); }
    finally { setCargando(false); }
  };
  useEffect(() => { cargar(); }, []);

  const crear = async (e) => {
    e.preventDefault();
    if (!titulo.trim()) return;
    try { const t = await api.crear(titulo); setTareas([t, ...tareas]); setTitulo(''); }
    catch (e) { setError(e.message); }
  };
  const avanzar = async (t) => {
    try { const u = await api.cambiarEstado(t.id, SIGUIENTE[t.estado]); setTareas(tareas.map((x) => (x.id === t.id ? u : x))); }
    catch (e) { setError(e.message); }
  };
  const eliminar = async (t) => {
    try { await api.eliminar(t.id); setTareas(tareas.filter((x) => x.id !== t.id)); }
    catch (e) { setError(e.message); }
  };

  return (
    <main>
      <h1>Gestor de tareas</h1>
      <form onSubmit={crear}>
        <input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} placeholder="Nueva tarea" aria-label="Título de la tarea" />
        <button type="submit">Agregar</button>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
      <ul>
        {tareas.map((t) => (
          <li key={t.id} className={t.estado}>
            <span>{t.titulo}</span>
            <button onClick={() => avanzar(t)} title="Cambiar estado">{ETIQUETA[t.estado]}</button>
            <button onClick={() => eliminar(t)} aria-label={`Eliminar ${t.titulo}`}>✕</button>
          </li>
        ))}
      </ul>
      {cargando && <p>Cargando…</p>}
      {cursor && !cargando && <button onClick={() => cargar(cursor)}>Cargar más</button>}
    </main>
  );
}
