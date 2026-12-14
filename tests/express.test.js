// tests/express.test.js
// Pruebas de la mejora de la Semana 7: envío express (recargo sobre otra estrategia)

const {
  ZoneRateStrategy,
  StorePickupStrategy,
  ExpressShippingStrategy,
  OrderSummaryContext,
} = require('../src/services/shippingStrategy');

describe('ExpressShippingStrategy', () => {
  const tarifas = new ZoneRateStrategy({ 'Santiago Centro': 150 });

  test('EX-01: suma el recargo por defecto (100) al costo de la zona', () => {
    const express = new ExpressShippingStrategy(tarifas);
    expect(express.calculateCost({ zone: 'Santiago Centro' })).toBe(250);
  });

  test('EX-02: acepta un recargo personalizado', () => {
    const express = new ExpressShippingStrategy(tarifas, 75);
    expect(express.calculateCost({ zone: 'Santiago Centro' })).toBe(225);
  });

  test('EX-03: con retiro en sucursal solo cobra el recargo', () => {
    const express = new ExpressShippingStrategy(new StorePickupStrategy(), 100);
    expect(express.calculateCost({})).toBe(100);
  });

  test('EX-04: rechaza un recargo negativo', () => {
    expect(() => new ExpressShippingStrategy(tarifas, -1)).toThrow('El recargo debe ser un número mayor o igual a 0');
  });

  test('EX-05: rechaza una estrategia base inválida', () => {
    expect(() => new ExpressShippingStrategy(null)).toThrow('Estrategia base no válida');
  });

  test('EX-06: funciona dentro del contexto y calcula el total', () => {
    const cotizador = new OrderSummaryContext(new ExpressShippingStrategy(tarifas));
    const r = cotizador.calculateTotal({ subtotal: 1300, zone: 'Santiago Centro' });
    expect(r).toEqual({ subtotal: 1300, shippingCost: 250, taxAmount: 234, total: 1784 });
  });
});
