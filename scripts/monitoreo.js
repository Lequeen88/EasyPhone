// scripts/monitoreo.js
// Monitoreo de rendimiento de la funcionalidad "cotizar un pedido" (EasyPhone, Semana 8).
// Mide: tiempo por cotización (promedio, p50, p95, p99), cotizaciones por segundo,
// memoria usada (heap) y errores. Guarda los resultados en un archivo JSON.
//
// Uso (desde la raíz del proyecto):
//   node --expose-gc scripts/monitoreo.js antes     <- medición ANTES de optimizar
//   node --expose-gc scripts/monitoreo.js despues   <- medición DESPUÉS de optimizar

const fs = require('fs');
const path = require('path');
const { performance } = require('perf_hooks');

const etiqueta = process.argv[2] || 'medicion';

// Carga el módulo sin que se impriman los console.log del código de ejemplo
const log = console.log;
console.log = () => {};
const { OrderSummaryContext, ZoneRateStrategy, FreeShippingStrategy } = require(
  path.join(__dirname, '..', 'src', 'services', 'shippingStrategy.js')
);
console.log = log;

// ---- Parámetros de la prueba ----
const COTIZACIONES = 2000000;   // cuántas cotizaciones se hacen en cada repetición
const LOTE = 1000;              // tamaño del lote para medir percentiles
const REPETICIONES = 7;         // se reporta la mediana de las repeticiones

const TARIFAS = { 'Santiago Centro': 150, Cienfuegos: 250, Gurabo: 200 };
const sectores = Object.keys(TARIFAS);
// Escenario realista: envío por sector, y gratis si el subtotal pasa de RD$ 5,000
const contexto = new OrderSummaryContext(
  new FreeShippingStrategy(5000, new ZoneRateStrategy(TARIFAS))
);

let acumulador = 0; // evita que el motor elimine el ciclo por "no usarse"

// Hace n cotizaciones y devuelve el tiempo de cada lote (en nanosegundos por cotización)
function correr(n) {
  const porLote = [];
  let errores = 0;
  const inicioTotal = performance.now();
  for (let i = 0; i < n; i += LOTE) {
    const t0 = process.hrtime.bigint();
    for (let j = 0; j < LOTE; j++) {
      const k = i + j;
      try {
        // Subtotales con centavos, como en una compra real
        acumulador += contexto.calculateTotal({
          subtotal: 500 + (k % 9000) + 0.37,
          zone: sectores[k % 3],
        }).total;
      } catch (e) {
        errores++;
      }
    }
    porLote.push(Number(process.hrtime.bigint() - t0) / LOTE);
  }
  const segundos = (performance.now() - inicioTotal) / 1000;
  return { porLote, errores, segundos };
}

const percentil = (arr, p) => {
  const o = arr.slice().sort((a, b) => a - b);
  return o[Math.min(o.length - 1, Math.floor((p / 100) * o.length))];
};
const mediana = (a) => percentil(a, 50);

// Prueba de errores: entradas inválidas que el sistema debe rechazar (disponibilidad/robustez)
function pruebaErrores() {
  const invalidos = [
    { subtotal: -1, zone: 'Gurabo' },
    { subtotal: NaN, zone: 'Gurabo' },
    { subtotal: 100, zone: 'Sector inexistente' },
    { subtotal: '100', zone: 'Gurabo' },
  ];
  let rechazados = 0;
  for (const caso of invalidos) {
    try { contexto.calculateTotal(caso); } catch (e) { rechazados++; }
  }
  return { enviados: invalidos.length, rechazados };
}

// Desglose: cuánto tarda cada operación sospechosa por separado (ns por operación).
// Sirve para saber DÓNDE se va el tiempo antes de decidir qué optimizar.
function desglose() {
  const N = 3000000;
  let basura = 0;
  const medir = (fn) => {
    fn(200000); // calentamiento
    const tiempos = [];
    for (let r = 0; r < 7; r++) {
      const t0 = process.hrtime.bigint();
      fn(N);
      tiempos.push(Number(process.hrtime.bigint() - t0) / N);
    }
    return Number(mediana(tiempos).toFixed(1));
  };
  const tarifas = TARIFAS;
  const r = {
    'Redondeo con toFixed (1 vez)': medir((n) => { for (let i = 0; i < n; i++) basura += Number(((500 + (i % 9000) + 0.37) * 0.18).toFixed(2)); }),
    'Redondeo con Math.round (1 vez)': medir((n) => { for (let i = 0; i < n; i++) basura += Math.round((500 + (i % 9000) + 0.37) * 0.18 * 100) / 100; }),
    'Buscar sector (hasOwnProperty)': medir((n) => { for (let i = 0; i < n; i++) basura += Object.prototype.hasOwnProperty.call(tarifas, sectores[i % 3]) ? 1 : 0; }),
  };
  if (basura < 0) console.log(basura);
  return r;
}

// ---- Ejecución ----
correr(200000); // calentamiento (deja que el motor optimice el código)
if (global.gc) global.gc();
const heapInicial = process.memoryUsage().heapUsed;

const corridas = [];
let erroresTotales = 0;
for (let r = 0; r < REPETICIONES; r++) {
  const c = correr(COTIZACIONES);
  erroresTotales += c.errores;
  corridas.push({
    promedio: c.porLote.reduce((a, b) => a + b, 0) / c.porLote.length,
    p50: percentil(c.porLote, 50),
    p95: percentil(c.porLote, 95),
    p99: percentil(c.porLote, 99),
    porSegundo: COTIZACIONES / c.segundos,
  });
}
if (global.gc) global.gc();
const heapFinal = process.memoryUsage().heapUsed;

const resultado = {
  etiqueta,
  fecha: new Date().toISOString(),
  node: process.version,
  cotizacionesPorRepeticion: COTIZACIONES,
  repeticiones: REPETICIONES,
  tiempoPromedio_ns: Number(mediana(corridas.map((c) => c.promedio)).toFixed(1)),
  p50_ns: Number(mediana(corridas.map((c) => c.p50)).toFixed(1)),
  p95_ns: Number(mediana(corridas.map((c) => c.p95)).toFixed(1)),
  p99_ns: Number(mediana(corridas.map((c) => c.p99)).toFixed(1)),
  cotizacionesPorSegundo: Math.round(mediana(corridas.map((c) => c.porSegundo))),
  memoriaHeap_MB: Number((heapFinal / 1048576).toFixed(2)),
  cambioHeap_MB: Number(((heapFinal - heapInicial) / 1048576).toFixed(2)),
  erroresEnFlujoNormal: erroresTotales,
  desglose_ns_por_operacion: desglose(),
  pruebaEntradasInvalidas: pruebaErrores(),
};

console.log(`\n=== Monitoreo EasyPhone: ${etiqueta} ===`);
console.table(resultado.desglose_ns_por_operacion);
console.table({
  'Tiempo promedio (ns/cotización)': resultado.tiempoPromedio_ns,
  'p50 (ns)': resultado.p50_ns,
  'p95 (ns)': resultado.p95_ns,
  'p99 (ns)': resultado.p99_ns,
  'Cotizaciones por segundo': resultado.cotizacionesPorSegundo.toLocaleString('en-US'),
  'Memoria heap (MB)': resultado.memoriaHeap_MB,
  'Cambio de heap (MB)': resultado.cambioHeap_MB,
  'Errores en flujo normal': resultado.erroresEnFlujoNormal,
  'Entradas inválidas rechazadas': `${resultado.pruebaEntradasInvalidas.rechazados} de ${resultado.pruebaEntradasInvalidas.enviados}`,
});

const salida = path.join(__dirname, `resultados-monitoreo-${etiqueta}.json`);
fs.writeFileSync(salida, JSON.stringify(resultado, null, 2));
console.log(`Resultados guardados en ${salida}`);
if (acumulador < 0) console.log(acumulador);
