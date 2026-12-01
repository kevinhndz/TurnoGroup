'use client';

import { useMemo } from 'react';
import CoffeePourMenu, { DEFAULT_COFFEE_ITEMS } from './CoffeePourMenu';
import { preparacionCafe } from './productos';
import { dinero } from '../../lib/api';

export default function PreparacionesCafe({
  productos,
  elegido,
  moneda,
  elegir,
  alCompletar,
}) {
  const bebidas = useMemo(() => {
    const resultado = [];
    for (const producto of productos) {
      const estilo = preparacionCafe(producto);
      const receta = DEFAULT_COFFEE_ITEMS.find((item) => item.id === estilo);
      if (!receta) continue;
      resultado.push({
        ...receta,
        id: String(producto.id),
        name: producto.nombre,
        subtitle: dinero(producto.precioLocal / 100, moneda),
        description: producto.descripcion || 'Preparación ilustrativa de café.',
      });
    }
    return resultado;
  }, [productos, moneda]);

  return (
    <CoffeePourMenu
      alCompletar={alCompletar}
      items={bebidas}
      value={String(elegido)}
      onValueChange={(id) => elegir(Number(id))}
      className="tg-coffee-stage"
    />
  );
}
