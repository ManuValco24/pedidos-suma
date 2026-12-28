import React, { useState, useEffect, useRef } from 'react';
import { supabase } from './supabaseClient';
import {
  Check,
  Clock,
  Lock,
  LogOut,
  Send,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Volume2,
  VolumeX
} from 'lucide-react';

// 👇 CAMBIA AQUÍ LOS NOMBRES DE LOS SUPERMERCADOS (se actualizan en toda la web)
const NOMBRES_TIENDAS = {
  super1: 'PEPE',
  super2: 'JUAN',
  super3: 'MANOLO',
};

// 👇 CAMBIA AQUÍ LAS CONTRASEÑAS
const PASSWORDS = {
  super1: 'suma1',
  super2: 'suma12',
  super3: 'suma123',
};

const STORAGE_TIENDA_KEY = 'suma_tienda_guardada';
const UNA_HORA_MS = 60 * 60 * 1000;
const CUARENTA_Y_OCHO_HORAS_MS = 48 * 60 * 60 * 1000;

function LogoSuma({ className = 'w-11 h-11' }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-label="SUMA Supermercados">
      <rect x="4" y="4" width="112" height="112" rx="26" fill="#E31E24" />
      <text
        x="57"
        y="67"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="Arial Rounded MT Bold, Nunito, sans-serif"
        fontWeight="900"
        fontSize="40"
        letterSpacing="-1.5"
      >
        suma
      </text>
      <circle cx="103" cy="43" r="4.2" fill="none" stroke="#FFFFFF" strokeWidth="1.3" />
      <text x="103" y="45.2" textAnchor="middle" fill="#FFFFFF" fontFamily="Arial, sans-serif" fontWeight="bold" fontSize="5.5">
        R
      </text>
      <text
        x="60"
        y="84"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="Arial, Helvetica, sans-serif"
        fontWeight="600"
        fontSize="9.8"
        letterSpacing="0.4"
      >
        SUPERMERCADOS
      </text>
    </svg>
  );
}

export default function App() {
  const [tiendaActiva, setTiendaActiva] = useState(() => {
    try {
      const guardada = localStorage.getItem(STORAGE_TIENDA_KEY);
      return guardada && PASSWORDS[guardada] ? guardada : null;
    } catch (_) {
      return null;
    }
  });
  const [tiendaSeleccionada, setTiendaSeleccionada] = useState('super1');
  const [passwordInput, setPasswordInput] = useState('');
  const [errorLogin, setErrorLogin] = useState('');

  const [pedidos, setPedidos] = useState([]);
  const [mensaje, setMensaje] = useState('');
  const [ahora, setAhora] = useState(Date.now());
  const [sonidoActivo, setSonidoActivo] = useState(true);
  const [limpiandoTienda, setLimpiandoTienda] = useState(false);

  const finChatRef = useRef(null);
  const sonidoActivoRef = useRef(sonidoActivo);

  useEffect(() => {
    sonidoActivoRef.current = sonidoActivo;
  }, [sonidoActivo]);

  const tocarAviso = () => {
    if (!sonidoActivoRef.current) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch (_) {}
  };

  useEffect(() => {
    const cargarPedidos = async () => {
      const limite48h = Date.now() - CUARENTA_Y_OCHO_HORAS_MS;
      const { data, error } = await supabase
        .from('pedidos')
        .select('*')
        .gte('creado_en', limite48h)
        .order('creado_en', { ascending: true });

      if (!error && data) {
        setPedidos(data);
      }
    };

    cargarPedidos();

    const canal = supabase
      .channel('pedidos-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pedidos' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setPedidos((prev) =>
              prev.some((p) => p.id === payload.new.id) ? prev : [...prev, payload.new]
            );
            tocarAviso();
          } else if (payload.eventType === 'UPDATE') {
            setPedidos((prev) =>
              prev.map((p) => (p.id === payload.new.id ? payload.new : p))
            );
          } else if (payload.eventType === 'DELETE') {
            setPedidos((prev) => prev.filter((p) => p.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, []);

  useEffect(() => {
    const intervalo = setInterval(() => setAhora(Date.now()), 15000);
    return () => clearInterval(intervalo);
  }, []);

  useEffect(() => {
    if (tiendaActiva === 'super2' || tiendaActiva === 'super3') {
      finChatRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [pedidos, tiendaActiva]);

  const handleLogin = (e) => {
    e.preventDefault();
    if (passwordInput.trim() === PASSWORDS[tiendaSeleccionada]) {
      try {
        localStorage.setItem(STORAGE_TIENDA_KEY, tiendaSeleccionada);
      } catch (_) {}
      setTiendaActiva(tiendaSeleccionada);
      setPasswordInput('');
      setErrorLogin('');
    } else {
      setErrorLogin('Contraseña incorrecta para este supermercado');
    }
  };

  const cambiarTienda = () => {
    try {
      localStorage.removeItem(STORAGE_TIENDA_KEY);
    } catch (_) {}
    setTiendaActiva(null);
  };

  const enviarPedido = async (e) => {
    e.preventDefault();
    const texto = mensaje.trim();
    if (!texto || !tiendaActiva) return;

    setMensaje('');
    const { data, error } = await supabase
      .from('pedidos')
      .insert([
        {
          tienda: tiendaActiva,
          producto: texto,
          preparado: false,
          creado_en: Date.now(),
          preparado_en: null,
        },
      ])
      .select()
      .single();

    if (error) {
      alert('Error al guardar en Supabase: ' + error.message);
      return;
    }

    if (data) {
      setPedidos((prev) =>
        prev.some((p) => p.id === data.id) ? prev : [...prev, data]
      );
    }
  };

  const borrarPedido = async (pedido) => {
    if (tiendaActiva !== 'super1' && pedido.tienda !== tiendaActiva) {
      alert('Solo puedes borrar pedidos de tu propia tienda.');
      return;
    }

    const { error } = await supabase
      .from('pedidos')
      .delete()
      .eq('id', pedido.id)
      .eq('tienda', pedido.tienda);

    if (error) {
      alert('No se pudo borrar el pedido: ' + error.message);
      return;
    }
    setPedidos((prev) => prev.filter((p) => p.id !== pedido.id));
  };

  const limpiarMiTienda = async () => {
    // Solo las tiendas (super2 / super3) pueden limpiar lo suyo; Central no borra columnas ajenas
    if (tiendaActiva !== 'super2' && tiendaActiva !== 'super3') return;

    const tiendaObjetivo = tiendaActiva;
    const nombre = NOMBRES_TIENDAS[tiendaObjetivo];
    const ok = window.confirm(
      `¿Seguro que quieres borrar TODOS los pedidos de ${nombre}? Solo se borrarán los de tu tienda.`
    );
    if (!ok) return;

    setLimpiandoTienda(true);
    const { error } = await supabase
      .from('pedidos')
      .delete()
      .eq('tienda', tiendaObjetivo);
    setLimpiandoTienda(false);

    if (error) {
      alert('No se pudieron borrar los pedidos: ' + error.message);
      return;
    }

    setPedidos((prev) => prev.filter((p) => p.tienda !== tiendaObjetivo));
  };

  const togglePreparado = async (pedido) => {
    const nuevoEstado = !pedido.preparado;
    const preparadoEn = nuevoEstado ? Date.now() : null;

    setPedidos((prev) =>
      prev.map((p) =>
        p.id === pedido.id ? { ...p, preparado: nuevoEstado, preparado_en: preparadoEn } : p
      )
    );

    const { error } = await supabase
      .from('pedidos')
      .update({ preparado: nuevoEstado, preparado_en: preparadoEn })
      .eq('id', pedido.id);

    if (error) {
      alert('No se pudo actualizar el estado: ' + error.message);
    }
  };

  const pedidosVigentes = pedidos.filter((p) => {
    if (p.creado_en && ahora - p.creado_en >= CUARENTA_Y_OCHO_HORAS_MS) {
      return false;
    }
    if (!p.preparado || !p.preparado_en) return true;
    return ahora - p.preparado_en < UNA_HORA_MS;
  });

  const formatearHora = (ts) =>
    new Date(ts).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

  const minutosRestantes = (preparadoEn) => {
    const restante = UNA_HORA_MS - (ahora - preparadoEn);
    return Math.max(1, Math.ceil(restante / 60000));
  };

  if (!tiendaActiva) {
    return (
      <div className="min-h-screen bg-[#F5F6F7] flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-md rounded-2xl shadow-lg border border-gray-200 p-6">
          <div className="flex flex-col items-center text-center mb-6">
            <LogoSuma className="w-16 h-16 mb-3" />
            <h1 className="text-xl font-bold text-gray-900">Pedidos Internos SUMA</h1>
            <p className="text-sm text-gray-500">Selecciona tu supermercado e introduce la clave</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'super1', label: NOMBRES_TIENDAS.super1, sub: 'Central' },
                { id: 'super2', label: NOMBRES_TIENDAS.super2, sub: 'Pedir' },
                { id: 'super3', label: NOMBRES_TIENDAS.super3, sub: 'Pedir' },
              ].map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => {
                    setTiendaSeleccionada(t.id);
                    setErrorLogin('');
                  }}
                  className={`p-3 rounded-xl border text-center transition ${
                    tiendaSeleccionada === t.id
                      ? 'border-[#E31E24] bg-red-50 text-[#E31E24] font-bold'
                      : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <div className="text-xs sm:text-sm leading-tight">{t.label}</div>
                  <div className="text-[11px] opacity-75 mt-0.5">{t.sub}</div>
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">
                Contraseña de acceso
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-3.5" />
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Introduce la contraseña..."
                  className="w-full pl-9 pr-4 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:border-[#E31E24]"
                  autoFocus
                />
              </div>
              {errorLogin && (
                <p className="text-xs text-[#E31E24] font-medium mt-1.5 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {errorLogin}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full bg-[#E31E24] hover:bg-red-700 text-white font-bold py-3 rounded-xl transition cursor-pointer"
            >
              Entrar
            </button>
          </form>
        </div>
      </div>
    );
  }

  const nombreTiendaActual =
    tiendaActiva === 'super1'
      ? `${NOMBRES_TIENDAS.super1} (Central)`
      : NOMBRES_TIENDAS[tiendaActiva];

  return (
    <div className="min-h-screen bg-[#F5F6F7] flex flex-col">
      <header className="bg-white border-b border-gray-200 px-4 py-2.5 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <LogoSuma className="w-9 h-9" />
          <div>
            <h1 className="font-bold text-gray-900 text-base leading-tight">{nombreTiendaActual}</h1>
            <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
              Conectado en tiempo real
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {tiendaActiva === 'super1' && (
            <button
              onClick={() => setSonidoActivo(!sonidoActivo)}
              className="p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
              title="Activar o silenciar aviso sonoro"
            >
              {sonidoActivo ? <Volume2 className="w-4 h-4 text-[#E31E24]" /> : <VolumeX className="w-4 h-4" />}
            </button>
          )}

          {(tiendaActiva === 'super2' || tiendaActiva === 'super3') && (
            <button
              type="button"
              onClick={limpiarMiTienda}
              disabled={limpiandoTienda}
              className="flex items-center gap-1.5 text-xs font-semibold text-[#E31E24] bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-2 rounded-lg transition cursor-pointer disabled:opacity-60"
              title={`Borrar todos los pedidos de ${NOMBRES_TIENDAS[tiendaActiva]}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {limpiandoTienda ? 'Limpiando...' : 'Limpiar tienda'}
            </button>
          )}

          <button
            onClick={cambiarTienda}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2 rounded-lg transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Cambiar tienda
          </button>
        </div>
      </header>

      <div className="bg-amber-50 border-b border-amber-200 px-4 py-1.5 text-center text-xs text-amber-900 font-medium">
        Aviso: los pedidos se eliminan automáticamente de Supabase a las 48 h para mantener la base limpia.
      </div>

      {tiendaActiva === 'super1' && (
        <main className="flex-1 p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-7xl w-full mx-auto">
          {['super2', 'super3'].map((tiendaKey) => {
            const listaTienda = pedidosVigentes.filter((p) => p.tienda === tiendaKey);
            const pendientes = listaTienda
              .filter((p) => !p.preparado)
              .sort((a, b) => a.creado_en - b.creado_en);
            const preparados = listaTienda
              .filter((p) => p.preparado)
              .sort((a, b) => (b.preparado_en || 0) - (a.preparado_en || 0));

            return (
              <section
                key={tiendaKey}
                className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col overflow-hidden"
              >
                <div className="bg-[#E31E24] text-white px-3.5 py-2 flex items-center justify-between">
                  <h2 className="font-bold text-sm sm:text-base">
                    Pedidos {NOMBRES_TIENDAS[tiendaKey]}
                  </h2>
                  <span className="bg-white text-[#E31E24] text-xs font-extrabold px-2 py-0.5 rounded-full">
                    {pendientes.length} pendientes
                  </span>
                </div>

                <div className="p-2 space-y-1.5 flex-1 overflow-y-auto">
                  {listaTienda.length === 0 && (
                    <p className="text-center text-gray-400 text-sm py-10">
                      Sin pedidos activos de esta tienda
                    </p>
                  )}

                  {pendientes.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => togglePreparado(item)}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-white hover:border-[#E31E24] cursor-pointer transition select-none"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[11px] font-mono text-gray-400 shrink-0">
                          {formatearHora(item.creado_en)}
                        </span>
                        <span className="font-semibold text-gray-900 text-sm sm:text-base truncate">
                          {item.producto}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="shrink-0 bg-[#E31E24] text-white text-xs font-bold px-2.5 py-1 rounded-md"
                      >
                        Listo
                      </button>
                    </div>
                  ))}

                  {preparados.length > 0 && (
                    <div className="pt-2 mt-2 border-t border-dashed border-gray-200 space-y-1">
                      <div className="text-[11px] font-semibold uppercase text-gray-400 px-1">
                        Ya preparados (desaparecen a la hora)
                      </div>
                      {preparados.map((item) => (
                        <div
                          key={item.id}
                          onClick={() => togglePreparado(item)}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200 cursor-pointer transition select-none"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span className="text-sm text-gray-500 line-through truncate">
                              {item.producto}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[11px] text-emerald-700 font-medium flex items-center gap-0.5">
                              <Clock className="w-3 h-3" /> {minutosRestantes(item.preparado_en)}m
                            </span>
                            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                              Preparado
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </main>
      )}

      {(tiendaActiva === 'super2' || tiendaActiva === 'super3') && (
        <main className="flex-1 flex flex-col max-w-2xl w-full mx-auto bg-white border-x border-gray-200">
          <div className="flex-1 p-4 space-y-2.5 overflow-y-auto bg-[#F5F6F7]">
            {pedidosVigentes.filter((p) => p.tienda === tiendaActiva).length === 0 && (
              <div className="text-center text-gray-400 text-sm my-auto py-12">
                Escribe abajo lo que necesites pedir a {NOMBRES_TIENDAS.super1} y pulsa <strong>Intro</strong>.
              </div>
            )}

            {pedidosVigentes
              .filter((p) => p.tienda === tiendaActiva)
              .sort((a, b) => a.creado_en - b.creado_en)
              .map((item) => (
                <div key={item.id} className="flex justify-end">
                  <div
                    className={`max-w-[85%] rounded-2xl rounded-br-sm px-3.5 py-2 shadow-sm border relative group ${
                      item.preparado
                        ? 'bg-emerald-50 border-emerald-200 text-gray-800'
                        : 'bg-white border-gray-200 text-gray-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm sm:text-base font-medium break-words">{item.producto}</p>
                      <button
                        type="button"
                        onClick={() => borrarPedido(item)}
                        title="Borrar pedido"
                        className="text-gray-400 hover:text-[#E31E24] p-0.5 rounded transition cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex items-center justify-end gap-2 mt-1 text-[11px]">
                      <span className="text-gray-400">{formatearHora(item.creado_en)}</span>
                      {item.preparado ? (
                        <span className="text-emerald-700 font-semibold flex items-center gap-0.5">
                          <Check className="w-3.5 h-3.5" /> Preparado
                        </span>
                      ) : (
                        <span className="text-amber-600 font-medium">Pendiente en central</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            <div ref={finChatRef} />
          </div>

          <form
            onSubmit={enviarPedido}
            className="p-3 bg-white border-t border-gray-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              placeholder="Escribe producto y cantidad y pulsa Intro..."
              className="flex-1 bg-[#F5F6F7] border border-gray-300 rounded-full px-4 py-2.5 text-sm sm:text-base focus:outline-none focus:border-[#E31E24] focus:bg-white"
              autoFocus
            />
            <button
              type="submit"
              className="bg-[#E31E24] hover:bg-red-700 text-white p-3 rounded-full transition cursor-pointer shrink-0"
              title="Enviar pedido"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </main>
      )}
    </div>
  );
}
