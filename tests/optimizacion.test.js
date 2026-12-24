// tests/optimizacion.test.js
// Pruebas de la Semana 8: comprueban que el redondeo optimizado da EXACTAMENTE
// el mismo resultado que el método original Number(x.toFixed(2)).

const { OrderSummaryContext, StorePickupStrategy } = require('../src/services/shippingStrategy');

// El redondeo se usa dentro de calculateTax (impuesto = subtotal * tasa)
const cotizador = new OrderSummaryContext(new StorePickupStrategy(), 1); // tasa 1 => impuesto = subtotal
const redondeoOriginal = (x) => Number(x.toFixed(2));

describe('Redondeo optimizado (Semana 8)', () => {
  test('OP-01: casos conocidos de empate en centavos coinciden con toFixed', () => {
    // 1.005, 2.675 y 1.255 son casos famosos donde redondear "a mano" suele fallar
    [1.005, 2.675, 1.255, 0.125, 0.375, 0.015, 0.045, 123456789.995].forEach((monto) => {
      expect(cotizador.calculateTax(monto)).toBe(redondeoOriginal(monto));
    });
  });

  test('OP-02: 20,000 montos con centavos aleatorios coinciden con toFixed', () => {
    for (let i = 0; i < 20000; i++) {
      const monto = Math.random() * 100000;
      expect(cotizador.calculateTax(monto)).toBe(redondeoOriginal(monto));
    }
  });

  test('OP-03: cero y cero negativo dan 0, igual que antes', () => {
    expect(Object.is(cotizador.calculateTax(0), redondeoOriginal(0))).toBe(true);
    expect(Object.is(cotizador.calculateTax(-0), redondeoOriginal(-0))).toBe(true);
  });

  test('OP-04: montos enormes siguen usando el camino original y coinciden', () => {
    [1e12, 1e15, 9.99e13].forEach((monto) => {
      expect(cotizador.calculateTax(monto)).toBe(redondeoOriginal(monto));
    });
  });

  test('OP-05: el total del ejemplo de la Semana 2 no cambia (1300 + 150 + ITBIS 234)', () => {
    const c = new OrderSummaryContext({ calculateCost: () => 150 });
    expect(c.calculateTotal({ subtotal: 1300, zone: 'x' })).toEqual({
      subtotal: 1300, shippingCost: 150, taxAmount: 234, total: 1684,
    });
  });
});
