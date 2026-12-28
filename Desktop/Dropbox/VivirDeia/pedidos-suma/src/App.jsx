import React, { useState, useEffect, useRef, useCallback } from 'react';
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
  VolumeX,
  XCircle,
  Ban,
  RefreshCw,
  Undo2,
  ChevronDown,
  Copy,
  Type
} from 'lucide-react';

// 👇 CAMBIA AQUÍ LOS NOMBRES DE LOS SUPERMERCADOS (se actualizan en toda la web)
const NOMBRES_TIENDAS = {
  super1: 'GARCILASO',
  super2: 'CAVA',
  super3: 'SAN BENITO',
};

// 👇 CAMBIA AQUÍ LAS CONTRASEÑAS
const PASSWORDS = {
  super1: 'suma1',
  super2: 'suma12',
  super3: 'suma123',
};

const SECCION_ACTIVA = 'Carnicería / Precocinados';
const CHIPS_RAPIDOS = ['kg', 'uds', 'bandeja', 'pz', '1', '2', '3', '4', '5'];

const STORAGE_TIENDA_KEY = 'suma_tienda_guardada';
const VEINTICUATRO_HORAS_MS = 24 * 60 * 60 * 1000;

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

const getEstadoPedido = (p) => {
  if (p.estado) return p.estado;
  return p.preparado ? 'preparado' : 'pendiente';
};

const ordenarPorCreacion = (a, b) => {
  const diff = (a.creado_en || 0) - (b.creado_en || 0);
  if (diff !== 0) return diff;
  return String(a.id).localeCompare(String(b.id));
};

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
  const [mensajesCentral, setMensajesCentral] = useState({ super2: '', super3: '' });
  const [ahora, setAhora] = useState(Date.now());

  const [estadoConexion, setEstadoConexion] = useState('conectando');
  const [recargando, setRecargando] = useState(false);
  const [modalConfirm, setModalConfirm] = useState(null);
  const [mostrarBotonBajar, setMostrarBotonBajar] = useState(false);
  const [sonidoActivo, setSonidoActivo] = useState(false);
  const [modoObrador, setModoObrador] = useState(false);
  const [pantallaActiva, setPantallaActiva] = useState(false);
  const [copiadoTienda, setCopiadoTienda] = useState(null);
  const [actualizadosRecientes, setActualizadosRecientes] = useState({});

  const sonidoRef = useRef(sonidoActivo);
  const tiendaRef = useRef(tiendaActiva);
  const purgaEnCursoRef = useRef(false);
  const wakeLockRef = useRef(null);
  const audioCtxRef = useRef(null);
  const finChatRef = useRef(null);
  const chatScrollRef = useRef(null);
  const inputTiendaRef = useRef(null);

  useEffect(() => {
    sonidoRef.current = sonidoActivo;
  }, [sonidoActivo]);

  useEffect(() => {
    tiendaRef.current = tiendaActiva;
    if (!tiendaActiva) {
      setSonidoActivo(false);
      return;
    }
    try {
      const guardadoSonido = localStorage.getItem(`suma_sonido_${tiendaActiva}`);
      setSonidoActivo(guardadoSonido === 'true');
      const guardadoObrador = localStorage.getItem(`suma_obrador_${tiendaActiva}`);
      setModoObrador(guardadoObrador === 'true');
    } catch (_) {
      setSonidoActivo(false);
      setModoObrador(false);
    }
  }, [tiendaActiva]);

  // Mantener pantalla encendida solo en GARCILASO (super1)
  useEffect(() => {
    let cancelado = false;

    const liberarWakeLock = async () => {
      try {
        if (wakeLockRef.current) {
          await wakeLockRef.current.release();
          wakeLockRef.current = null;
        }
      } catch (_) {}
      if (!cancelado) setPantallaActiva(false);
    };

    const pedirWakeLock = async () => {
      if (tiendaActiva !== 'super1') return;
      if (!('wakeLock' in navigator)) return;
      if (document.visibilityState !== 'visible') return;

      try {
        if (wakeLockRef.current) return;
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelado) {
          await sentinel.release();
          return;
        }
        wakeLockRef.current = sentinel;
        setPantallaActiva(true);

        sentinel.addEventListener('release', () => {
          wakeLockRef.current = null;
          if (!cancelado) setPantallaActiva(false);
        });
      } catch (_) {
        if (!cancelado) setPantallaActiva(false);
      }
    };

    if (tiendaActiva === 'super1') {
      pedirWakeLock();
    } else {
      liberarWakeLock();
    }

    const onVisibilityChange = () => {
      if (tiendaActiva !== 'super1') return;
      if (document.visibilityState === 'visible') {
        pedirWakeLock();
      } else {
        liberarWakeLock();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelado = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      liberarWakeLock();
    };
  }, [tiendaActiva]);

  // Tecla Esc para cerrar el modal de confirmación
  useEffect(() => {
    if (!modalConfirm) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setModalConfirm(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalConfirm]);

  const marcarActualizadoReciente = useCallback((id) => {
    setActualizadosRecientes((prev) => ({ ...prev, [id]: true }));
    setTimeout(() => {
      setActualizadosRecientes((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }, 4500);
  }, []);

  const reproducirBeep = useCallback((frecuencia = 880, duracion = 0.22) => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frecuencia, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duracion);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duracion);
    } catch (_) {}
  }, []);

  const tocarAvisoPorTienda = useCallback(
    (tiendaOrigen, esCentral) => {
      if (!sonidoRef.current) return;
      if (esCentral) {
        reproducirBeep(784, 0.2);
        return;
      }
      const freq = tiendaOrigen === 'super3' ? 1046 : 880;
      reproducirBeep(freq, 0.25);
    },
    [reproducirBeep]
  );

  const toggleSonido = () => {
    const nuevoValor = !sonidoActivo;
    setSonidoActivo(nuevoValor);
    if (tiendaActiva) {
      try {
        localStorage.setItem(`suma_sonido_${tiendaActiva}`, String(nuevoValor));
      } catch (_) {}
    }
    if (nuevoValor) {
      reproducirBeep(660, 0.14);
    }
  };

  const toggleModoObrador = () => {
    const nuevoValor = !modoObrador;
    setModoObrador(nuevoValor);
    if (tiendaActiva) {
      try {
        localStorage.setItem(`suma_obrador_${tiendaActiva}`, String(nuevoValor));
      } catch (_) {}
    }
  };

  const purgarCaducadosEnSupabase = useCallback(async (forzar = false) => {
    if (tiendaRef.current !== 'super1') return 0;
    if (purgaEnCursoRef.current) return 0;

    const limiteMs = forzar ? Date.now() : Date.now() - VEINTICUATRO_HORAS_MS;
    purgaEnCursoRef.current = true;

    try {
      const { data, error } = await supabase.rpc('purgar_pedidos_caducados', {
        limite_ms: limiteMs,
      });

      if (error) {
        console.error('Error al purgar pedidos caducados:', error.message);
        return 0;
      }

      const borrados = Number(data || 0);
      if (borrados > 0) {
        setPedidos((prev) =>
          prev.filter((p) => {
            const estado = getEstadoPedido(p);
            if (estado === 'pendiente' || !p.preparado_en) return true;
            return p.preparado_en >= limiteMs;
          })
        );
      }
      return borrados;
    } finally {
      purgaEnCursoRef.current = false;
    }
  }, []);

  const cargarPedidos = useCallback(
    async (mostrarSpinner = false) => {
      if (mostrarSpinner) setRecargando(true);
      if (tiendaRef.current === 'super1') {
        await purgarCaducadosEnSupabase(false);
      }
      const { data, error } = await supabase
        .from('pedidos')
        .select('*')
        .order('creado_en', { ascending: true });
      if (!error && data) {
        setPedidos(data.sort(ordenarPorCreacion));
      }
      if (mostrarSpinner) {
        setTimeout(() => setRecargando(false), 300);
      }
    },
    [purgarCaducadosEnSupabase]
  );

  useEffect(() => {
    cargarPedidos(false);

    const canal = supabase
      .channel('pedidos-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pedidos' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const nuevo = payload.new;
            setPedidos((prev) =>
              prev.some((p) => p.id === nuevo.id)
                ? prev
                : [...prev, nuevo].sort(ordenarPorCreacion)
            );

            const actual = tiendaRef.current;
            const esParaCentral = actual === 'super1' && nuevo.autor !== 'central';
            const esParaTienda =
              (actual === 'super2' || actual === 'super3') &&
              nuevo.tienda === actual &&
              nuevo.autor === 'central';

            if (esParaCentral) {
              tocarAvisoPorTienda(nuevo.tienda, false);
            } else if (esParaTienda) {
              tocarAvisoPorTienda(nuevo.tienda, true);
            }
          } else if (payload.eventType === 'UPDATE') {
            const actualizado = payload.new;
            setPedidos((prev) =>
              prev
                .map((p) => (p.id === actualizado.id ? actualizado : p))
                .sort(ordenarPorCreacion)
            );
            if (tiendaRef.current === actualizado.tienda && actualizado.autor !== 'central') {
              marcarActualizadoReciente(actualizado.id);
            }
          } else if (payload.eventType === 'DELETE') {
            setPedidos((prev) => prev.filter((p) => p.id !== payload.old.id));
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setEstadoConexion('conectado');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setEstadoConexion('desconectado');
        } else {
          setEstadoConexion('conectando');
        }
      });

    return () => {
      supabase.removeChannel(canal);
    };
  }, [cargarPedidos, tocarAvisoPorTienda, marcarActualizadoReciente]);

  // Refrescar reloj y purgar en Supabase cada 15s (solo Central)
  useEffect(() => {
    const intervalo = setInterval(() => {
      setAhora(Date.now());
      if (tiendaRef.current === 'super1') {
        purgarCaducadosEnSupabase(false);
      }
    }, 15000);
    return () => clearInterval(intervalo);
  }, [purgarCaducadosEnSupabase]);

  // Purga inmediata al entrar como Central
  useEffect(() => {
    if (tiendaActiva === 'super1') {
      purgarCaducadosEnSupabase(false);
    }
  }, [tiendaActiva, purgarCaducadosEnSupabase]);

  const pedidosVigentes = pedidos.filter((p) => {
    const estado = getEstadoPedido(p);
    if (estado === 'pendiente' || !p.preparado_en) return true;
    return ahora - p.preparado_en < VEINTICUATRO_HORAS_MS;
  });

  // Título dinámico de la pestaña en Central
  useEffect(() => {
    if (tiendaActiva === 'super1') {
      const totalPendientes = pedidosVigentes.filter(
        (p) =>
          (p.tienda === 'super2' || p.tienda === 'super3') &&
          p.autor !== 'central' &&
          getEstadoPedido(p) === 'pendiente'
      ).length;
      document.title =
        totalPendientes > 0
          ? `(${totalPendientes}) Pedidos SUMA Écija`
          : 'Pedidos SUMA Écija';
    } else {
      document.title = 'Pedidos SUMA Écija';
    }
  }, [tiendaActiva, pedidosVigentes]);

  useEffect(() => {
    if (tiendaActiva === 'super2' || tiendaActiva === 'super3') {
      if (!mostrarBotonBajar) {
        finChatRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [pedidos, tiendaActiva, mostrarBotonBajar]);

  const handleScrollChat = () => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distanciaAbajo = el.scrollHeight - el.scrollTop - el.clientHeight;
    setMostrarBotonBajar(distanciaAbajo > 120);
  };

  const bajarAlFinal = () => {
    finChatRef.current?.scrollIntoView({ behavior: 'smooth' });
    setMostrarBotonBajar(false);
  };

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

  const insertarChip = (chip) => {
    setMensaje((prev) => {
      if (!prev) return `${chip} `;
      const tieneEspacioFinal = /\s$/.test(prev);
      return `${prev}${tieneEspacioFinal ? '' : ' '}${chip} `;
    });
    inputTiendaRef.current?.focus();
  };

  const enviarPedido = async (e) => {
    e.preventDefault();
    const texto = mensaje.trim();
    if (!texto) return;

    setMensaje('');
    const { data, error } = await supabase
      .from('pedidos')
      .insert([
        {
          tienda: tiendaActiva,
          producto: texto,
          preparado: false,
          estado: 'pendiente',
          autor: 'tienda',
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
        prev.some((p) => p.id === data.id)
          ? prev
          : [...prev, data].sort(ordenarPorCreacion)
      );
      bajarAlFinal();
    }
  };

  const enviarMensajeCentral = async (e, tiendaDestino) => {
    e.preventDefault();
    const texto = (mensajesCentral[tiendaDestino] || '').trim();
    if (!texto) return;

    setMensajesCentral((prev) => ({ ...prev, [tiendaDestino]: '' }));
    const { data, error } = await supabase
      .from('pedidos')
      .insert([
        {
          tienda: tiendaDestino,
          producto: texto,
          preparado: true,
          estado: 'mensaje',
          autor: 'central',
          creado_en: Date.now(),
          preparado_en: Date.now(),
        },
      ])
      .select()
      .single();

    if (error) {
      alert('Error al enviar mensaje: ' + error.message);
      return;
    }

    if (data) {
      setPedidos((prev) =>
        prev.some((p) => p.id === data.id)
          ? prev
          : [...prev, data].sort(ordenarPorCreacion)
      );
    }
  };

  const ejecutarBorradoReal = async (id) => {
    const { error } = await supabase.from('pedidos').delete().eq('id', id);
    if (error) {
      alert('No se pudo borrar el pedido: ' + error.message);
      return;
    }
    setPedidos((prev) => prev.filter((p) => p.id !== id));
  };

  const pedirConfirmacionBorrado = (id, texto) => {
    setModalConfirm({
      titulo: '¿Borrar este mensaje?',
      descripcion: `"${texto}" se borrará definitivamente.`,
      textoBoton: 'Borrar',
      onConfirm: async () => {
        setModalConfirm(null);
        await ejecutarBorradoReal(id);
      },
    });
  };

  const pedirConfirmacionPurgaManual = () => {
    setModalConfirm({
      titulo: '¿Limpiar todos los gestionados ahora?',
      descripcion:
        'Se borrarán de Supabase todos los pedidos ya marcados como preparados, no hay, eliminados o mensajes de central (los pendientes no se tocan).',
      textoBoton: 'Limpiar ahora',
      onConfirm: async () => {
        setModalConfirm(null);
        const borrados = await purgarCaducadosEnSupabase(true);
        await cargarPedidos(false);
        alert(`Limpieza completada: ${borrados} registro(s) borrado(s).`);
      },
    });
  };

  const aplicarEstadoPedido = async (pedido, nuevoEstado) => {
    const esCerrado = nuevoEstado !== 'pendiente';
    const preparadoEn = esCerrado ? Date.now() : null;

    setPedidos((prev) =>
      prev
        .map((p) =>
          p.id === pedido.id
            ? { ...p, estado: nuevoEstado, preparado: esCerrado, preparado_en: preparadoEn }
            : p
        )
        .sort(ordenarPorCreacion)
    );

    const { error } = await supabase
      .from('pedidos')
      .update({
        estado: nuevoEstado,
        preparado: esCerrado,
        preparado_en: preparadoEn,
      })
      .eq('id', pedido.id);

    if (error) {
      alert('No se pudo actualizar el estado: ' + error.message);
    }
  };

  const cambiarEstadoPedido = (pedido, nuevoEstado) => {
    if (nuevoEstado === 'eliminado') {
      setModalConfirm({
        titulo: '¿Eliminar este pedido?',
        descripcion: `"${pedido.producto}" desaparecerá de tu columna, pero en la tienda seguirá viéndose como eliminado por ${NOMBRES_TIENDAS.super1}.`,
        textoBoton: 'Sí, eliminar',
        onConfirm: async () => {
          setModalConfirm(null);
          await aplicarEstadoPedido(pedido, 'eliminado');
        },
      });
      return;
    }
    aplicarEstadoPedido(pedido, nuevoEstado);
  };

  const copiarResumenTienda = async (tiendaKey, pendientes, gestionados) => {
    const lineas = [`*${NOMBRES_TIENDAS[tiendaKey]} (${SECCION_ACTIVA})*`];
    if (pendientes.length > 0) {
      lineas.push('Pendientes:');
      pendientes.forEach((p) => lineas.push(`• ${p.producto}`));
    }
    const preparados = gestionados.filter((p) => getEstadoPedido(p) === 'preparado');
    const sinStock = gestionados.filter((p) => getEstadoPedido(p) === 'no_hay');
    if (preparados.length > 0) {
      lineas.push('Preparados:');
      preparados.forEach((p) => lineas.push(`• ${p.producto}`));
    }
    if (sinStock.length > 0) {
      lineas.push('No hay:');
      sinStock.forEach((p) => lineas.push(`• ${p.producto}`));
    }
    if (lineas.length === 1) {
      lineas.push('Sin pedidos registrados.');
    }

    const texto = lineas.join('\n');
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoTienda(tiendaKey);
      setTimeout(() => setCopiadoTienda(null), 2000);
    } catch (_) {
      alert('No se pudo copiar al portapapeles.');
    }
  };

  const formatearHora = (ts) =>
    new Date(ts).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

  const tiempoRestante = (preparadoEn) => {
    const restante = Math.max(0, VEINTICUATRO_HORAS_MS - (ahora - preparadoEn));
    const horas = Math.floor(restante / 3600000);
    const minutos = Math.max(1, Math.ceil((restante % 3600000) / 60000));
    return horas > 0 ? `${horas}h` : `${minutos}m`;
  };

  if (!tiendaActiva) {
    return (
      <div className="min-h-screen bg-[#F5F6F7] flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-md rounded-2xl shadow-lg border border-gray-200 p-6">
          <div className="flex flex-col items-center text-center mb-6">
            <LogoSuma className="w-16 h-16 mb-3" />
            <h1 className="text-xl font-bold text-gray-900">Pedidos Internos SUMA Écija</h1>
            <p className="text-xs font-semibold text-[#E31E24] uppercase tracking-wide mt-1">
              {SECCION_ACTIVA}
            </p>
            <p className="text-sm text-gray-500 mt-1">Selecciona tu supermercado e introduce la clave</p>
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
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-bold text-gray-900 text-base leading-tight">{nombreTiendaActual}</h1>
              <span className="text-[11px] font-semibold bg-red-50 text-[#E31E24] px-2 py-0.5 rounded-full">
                {SECCION_ACTIVA}
              </span>
              {tiendaActiva === 'super1' && pantallaActiva && (
                <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full">
                  Pantalla activa
                </span>
              )}
            </div>
            <span
              className={`text-xs font-medium flex items-center gap-1 ${
                estadoConexion === 'conectado'
                  ? 'text-emerald-600'
                  : estadoConexion === 'desconectado'
                  ? 'text-[#E31E24]'
                  : 'text-amber-600'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full inline-block ${
                  estadoConexion === 'conectado'
                    ? 'bg-emerald-500'
                    : estadoConexion === 'desconectado'
                    ? 'bg-[#E31E24]'
                    : 'bg-amber-500'
                }`}
              ></span>
              {estadoConexion === 'conectado'
                ? 'Conectado en tiempo real'
                : estadoConexion === 'desconectado'
                ? 'Sin conexión en tiempo real'
                : 'Conectando...'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {tiendaActiva === 'super1' && (
            <button
              type="button"
              onClick={pedirConfirmacionPurgaManual}
              className="p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-red-50 hover:text-[#E31E24] hover:border-red-200 cursor-pointer flex items-center gap-1 text-xs font-semibold"
              title="Purgar gestionados de Supabase ahora"
            >
              <Trash2 className="w-4 h-4" />
              <span className="hidden lg:inline">Purgar</span>
            </button>
          )}

          <button
            onClick={toggleModoObrador}
            className={`p-2 rounded-lg border cursor-pointer flex items-center gap-1 text-xs font-semibold ${
              modoObrador
                ? 'border-[#E31E24] bg-red-50 text-[#E31E24]'
                : 'border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
            title="Activar o desactivar letra grande (modo obrador)"
          >
            <Type className="w-4 h-4" />
            <span className="hidden md:inline">Obrador</span>
          </button>

          <button
            onClick={() => cargarPedidos(true)}
            className="p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 cursor-pointer"
            title="Recargar pedidos"
          >
            <RefreshCw className={`w-4 h-4 ${recargando ? 'animate-spin text-[#E31E24]' : ''}`} />
          </button>

          <button
            onClick={toggleSonido}
            className="p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
            title={sonidoActivo ? 'Silenciar aviso sonoro' : 'Activar aviso sonoro'}
          >
            {sonidoActivo ? (
              <>
                <Volume2 className="w-4 h-4 text-[#E31E24]" />
                <span className="hidden sm:inline text-[#E31E24]">Sonido on</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-gray-400" />
                <span className="hidden sm:inline text-gray-500">Sonido off</span>
              </>
            )}
          </button>

          <button
            onClick={cambiarTienda}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2 rounded-lg transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Cambiar tienda</span>
          </button>
        </div>
      </header>

      {/* VISTA CENTRAL (GARCILASO) */}
      {tiendaActiva === 'super1' && (
        <main className="flex-1 p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-7xl w-full mx-auto">
          {['super2', 'super3'].map((tiendaKey) => {
            const listaTienda = pedidosVigentes.filter((p) => p.tienda === tiendaKey);
            const pendientes = listaTienda
              .filter((p) => p.autor !== 'central' && getEstadoPedido(p) === 'pendiente')
              .sort(ordenarPorCreacion);
            const gestionados = listaTienda
              .filter((p) => {
                const estado = getEstadoPedido(p);
                return p.autor !== 'central' && estado !== 'pendiente' && estado !== 'eliminado';
              })
              .sort((a, b) => (b.preparado_en || 0) - (a.preparado_en || 0));
            const mensajesEnviados = listaTienda
              .filter((p) => p.autor === 'central')
              .sort((a, b) => (b.creado_en || 0) - (a.creado_en || 0));

            return (
              <section
                key={tiendaKey}
                className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col overflow-hidden"
              >
                <div className="bg-[#E31E24] text-white px-3.5 py-2 flex items-center justify-between gap-2">
                  <h2 className="font-bold text-sm sm:text-base">
                    Pedidos {NOMBRES_TIENDAS[tiendaKey]}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copiarResumenTienda(tiendaKey, pendientes, gestionados)}
                      className="bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                      title="Copiar resumen para WhatsApp"
                    >
                      <Copy className="w-3 h-3" />
                      {copiadoTienda === tiendaKey ? 'Copiado' : 'Resumen'}
                    </button>
                    <span className="bg-white text-[#E31E24] text-xs font-extrabold px-2 py-0.5 rounded-full">
                      {pendientes.length} pendientes
                    </span>
                  </div>
                </div>

                <div className="p-2 space-y-1.5 flex-1 overflow-y-auto min-h-[260px]">
                  {pendientes.length === 0 && gestionados.length === 0 && mensajesEnviados.length === 0 && (
                    <p className="text-center text-gray-400 text-sm py-10">
                      Sin pedidos activos de esta tienda
                    </p>
                  )}

                  {pendientes.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-white"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="text-[11px] font-mono text-gray-400 shrink-0">
                          {formatearHora(item.creado_en)}
                        </span>
                        <span
                          className={`font-semibold text-gray-900 break-words ${
                            modoObrador ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'
                          }`}
                        >
                          {item.producto}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => cambiarEstadoPedido(item, 'preparado')}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-2.5 py-1 rounded-md cursor-pointer"
                        >
                          Listo
                        </button>
                        <button
                          type="button"
                          onClick={() => cambiarEstadoPedido(item, 'no_hay')}
                          className="bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold px-2 py-1 rounded-md cursor-pointer"
                        >
                          No hay
                        </button>
                        <button
                          type="button"
                          onClick={() => cambiarEstadoPedido(item, 'eliminado')}
                          className="bg-gray-200 hover:bg-red-100 hover:text-[#E31E24] text-gray-700 p-1.5 rounded-md cursor-pointer"
                          title="Eliminar pedido (avisando a la tienda)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {gestionados.length > 0 && (
                    <div className="pt-2 mt-2 border-t border-dashed border-gray-200 space-y-1">
                      <div className="text-[11px] font-semibold uppercase text-gray-400 px-1">
                        Gestionados (se borran a las 24 horas)
                      </div>
                      {gestionados.map((item) => {
                        const estado = getEstadoPedido(item);
                        const esPreparado = estado === 'preparado';

                        return (
                          <div
                            key={item.id}
                            className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border transition ${
                              esPreparado
                                ? 'bg-emerald-50/70 border-emerald-200'
                                : 'bg-amber-50/70 border-amber-200'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {esPreparado ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <XCircle className="w-4 h-4 text-amber-600 shrink-0" />
                              )}
                              <span
                                className={`text-gray-600 line-through truncate ${
                                  modoObrador ? 'text-base' : 'text-sm'
                                }`}
                              >
                                {item.producto}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {item.preparado_en && (
                                <span className="text-[11px] text-gray-500 font-medium flex items-center gap-0.5">
                                  <Clock className="w-3 h-3" /> {tiempoRestante(item.preparado_en)}
                                </span>
                              )}
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                                  esPreparado
                                    ? 'text-emerald-700 bg-emerald-100'
                                    : 'text-amber-800 bg-amber-100'
                                }`}
                              >
                                {esPreparado ? 'Preparado' : 'No hay'}
                              </span>
                              <button
                                type="button"
                                onClick={() => cambiarEstadoPedido(item, 'pendiente')}
                                className="p-1 rounded bg-white border border-gray-200 text-gray-600 hover:text-[#E31E24] hover:border-[#E31E24] cursor-pointer"
                                title="Deshacer y volver a pendiente"
                              >
                                <Undo2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {mensajesEnviados.length > 0 && (
                    <div className="pt-2 mt-2 border-t border-dashed border-gray-200 space-y-1">
                      <div className="text-[11px] font-semibold uppercase text-blue-500 px-1">
                        Tus mensajes enviados a {NOMBRES_TIENDAS[tiendaKey]}
                      </div>
                      {mensajesEnviados.map((msg) => (
                        <div
                          key={msg.id}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900"
                        >
                          <span className="break-words">{msg.producto}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] text-blue-500">{formatearHora(msg.creado_en)}</span>
                            <button
                              type="button"
                              onClick={() => pedirConfirmacionBorrado(msg.id, msg.producto)}
                              className="text-blue-400 hover:text-[#E31E24] cursor-pointer"
                              title="Borrar mensaje"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* PEQUEÑO CHAT DE CENTRAL HACIA ESTA TIENDA */}
                <form
                  onSubmit={(e) => enviarMensajeCentral(e, tiendaKey)}
                  className="p-2 bg-gray-50 border-t border-gray-200 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={mensajesCentral[tiendaKey]}
                    onChange={(e) =>
                      setMensajesCentral((prev) => ({ ...prev, [tiendaKey]: e.target.value }))
                    }
                    placeholder={`Escribir mensaje a ${NOMBRES_TIENDAS[tiendaKey]}...`}
                    className="flex-1 bg-white border border-gray-300 rounded-full px-3 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-[#E31E24]"
                  />
                  <button
                    type="submit"
                    className="bg-blue-600 hover:bg-blue-700 text-white p-2 rounded-full transition cursor-pointer shrink-0"
                    title={`Enviar mensaje a ${NOMBRES_TIENDAS[tiendaKey]}`}
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </section>
            );
          })}
        </main>
      )}

      {/* VISTA TIENDAS (CAVA / SAN BENITO) */}
      {(tiendaActiva === 'super2' || tiendaActiva === 'super3') && (
        <main className="flex-1 flex flex-col max-w-2xl w-full mx-auto bg-white border-x border-gray-200 relative">
          <div
            ref={chatScrollRef}
            onScroll={handleScrollChat}
            className="flex-1 p-4 space-y-2.5 overflow-y-auto bg-[#F5F6F7]"
          >
            {pedidosVigentes.filter((p) => p.tienda === tiendaActiva).length === 0 && (
              <div className="text-center text-gray-400 text-sm my-auto py-12">
                Escribe abajo lo que necesites pedir a {NOMBRES_TIENDAS.super1} y pulsa <strong>Intro</strong>.
              </div>
            )}

            {pedidosVigentes
              .filter((p) => p.tienda === tiendaActiva)
              .sort(ordenarPorCreacion)
              .map((item) => {
                const esCentral = item.autor === 'central';
                const estado = getEstadoPedido(item);
                const reciente = Boolean(actualizadosRecientes[item.id]);

                if (esCentral) {
                  return (
                    <div key={item.id} className="flex justify-start">
                      <div className="max-w-[85%] rounded-2xl rounded-bl-sm px-3.5 py-2 shadow-sm border bg-blue-50 border-blue-200 text-blue-950">
                        <div className="text-[10px] font-bold text-blue-600 uppercase mb-0.5">
                          {NOMBRES_TIENDAS.super1} (Central)
                        </div>
                        <p className={`font-medium break-words ${modoObrador ? 'text-lg' : 'text-sm sm:text-base'}`}>
                          {item.producto}
                        </p>
                        <div className="flex justify-end mt-1 text-[11px] text-blue-500">
                          {formatearHora(item.creado_en)}
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={item.id} className="flex justify-end">
                    <div
                      className={`max-w-[85%] rounded-2xl rounded-br-sm px-3.5 py-2 shadow-sm border transition-all duration-300 ${
                        reciente ? 'ring-2 ring-[#E31E24]/40' : ''
                      } ${
                        estado === 'preparado'
                          ? 'bg-emerald-50 border-emerald-300 text-gray-800'
                          : estado === 'no_hay'
                          ? 'bg-amber-50 border-amber-300 text-gray-800'
                          : estado === 'eliminado'
                          ? 'bg-red-50 border-red-300 text-gray-600'
                          : 'bg-white border-gray-200 text-gray-900'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p
                          className={`font-medium break-words ${
                            modoObrador ? 'text-lg' : 'text-sm sm:text-base'
                          } ${estado === 'eliminado' ? 'line-through text-gray-500' : ''}`}
                        >
                          {item.producto}
                        </p>
                        <button
                          type="button"
                          onClick={() => pedirConfirmacionBorrado(item.id, item.producto)}
                          title="Borrar pedido"
                          className="text-gray-400 hover:text-[#E31E24] p-0.5 rounded transition cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex items-center justify-end gap-2 mt-1 text-[11px] flex-wrap">
                        {reciente && estado !== 'pendiente' && (
                          <span className="text-[#E31E24] font-semibold">Actualizado ahora</span>
                        )}
                        <span className="text-gray-400">{formatearHora(item.creado_en)}</span>
                        {estado === 'preparado' && (
                          <span className="text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded font-semibold flex items-center gap-0.5">
                            <Check className="w-3 h-3" /> Preparado
                          </span>
                        )}
                        {estado === 'no_hay' && (
                          <span className="text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded font-semibold flex items-center gap-0.5">
                            <XCircle className="w-3 h-3" /> No hay
                          </span>
                        )}
                        {estado === 'eliminado' && (
                          <span className="text-[#E31E24] bg-red-100 px-1.5 py-0.5 rounded font-semibold flex items-center gap-0.5">
                            <Ban className="w-3 h-3" /> Eliminado por {NOMBRES_TIENDAS.super1}
                          </span>
                        )}
                        {estado === 'pendiente' && (
                          <span className="text-amber-600 font-medium">Pendiente en central</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            <div ref={finChatRef} />
          </div>

          {mostrarBotonBajar && (
            <button
              type="button"
              onClick={bajarAlFinal}
              className="absolute bottom-24 right-4 bg-white border border-gray-300 shadow-md rounded-full p-2 text-gray-700 hover:text-[#E31E24] cursor-pointer"
              title="Bajar al último mensaje"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
          )}

          <div className="bg-white border-t border-gray-200">
            <div className="px-3 pt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {CHIPS_RAPIDOS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => insertarChip(chip)}
                  className="text-[11px] font-semibold bg-gray-100 hover:bg-red-50 hover:text-[#E31E24] text-gray-700 px-2.5 py-1 rounded-full border border-gray-200 transition cursor-pointer shrink-0"
                >
                  {chip}
                </button>
              ))}
            </div>

            <form onSubmit={enviarPedido} className="p-3 pt-2 flex items-center gap-2">
              <input
                ref={inputTiendaRef}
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
          </div>
        </main>
      )}

      {/* MODAL DE CONFIRMACIÓN PERSONALIZADO */}
      {modalConfirm && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-200 max-w-sm w-full p-5">
            <h3 className="text-base font-bold text-gray-900">{modalConfirm.titulo}</h3>
            <p className="text-sm text-gray-600 mt-2">{modalConfirm.descripcion}</p>
            <div className="flex items-center justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setModalConfirm(null)}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={modalConfirm.onConfirm}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-[#E31E24] hover:bg-red-700 cursor-pointer"
              >
                {modalConfirm.textoBoton}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
