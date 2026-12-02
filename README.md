# TTP Albion Calculator

Herramienta personal para **Albion Online**: facturas de refinado y crafteo, registro de actividades PvE/PvP y calculadora de recursos.

Es una web local: **abre `index.html` en el navegador**, sin instalar nada. Los datos se guardan en el navegador (localStorage); usa *Datos → Exportar copia* para hacer copias de seguridad o pasarlas a otro equipo.

## Apartados

### Facturas
- **Factura de compra**: varios recursos, tiers y encantamientos por factura, con cantidad y precio unitario. Permite añadir:
  - **sobrantes de operaciones anteriores** (se valoran al precio con el que se registraron);
  - **costes de crafteo** (tasa de la estación y otros gastos).
- **Factura de venta** (derivada de la compra): productos vendidos y **recursos sobrantes**, que pasan al *inventario de sobrantes* para usarlos en compras futuras.
- En el listado se ven la compra y la venta una al lado de la otra; al abrirlas se muestra el **rendimiento total**:
  `beneficio = ventas + valor de sobrantes generados − (compras + sobrantes usados + costes de crafteo)`.
- Los precios son netos (no se calculan tasas de mercado). Los campos numéricos aceptan `1.250`, `2,5k`, `1,2m`…

### Actividades
- PvE con fama: **Mazmorra grupal, estática y cofres azules y dorados de los Caminos** (nivel, fama, crefi-fama, plata del suelo y plata de botín). El botín se divide entre los participantes y a tu parte se suma la plata del suelo.
- **Farmeo**: botín total y parte por persona.
- PvP: **Corruptas, Hellgates, Caminos, Facción, Bajadas, Dragones (zona negra/naranja), Gank, Open world**: botín y parte por persona.
- Lista de **jugadores** reutilizable, con filtros por tipo, jugador y fechas.

### Calculadora
- Elige uno o varios objetos (recursos refinados, armas, armaduras, comida, pociones…), tier, encantamiento y cantidad.
- Muestra los recursos en bruto (refinado) o refinados (crafteo) necesarios, **ordenados por tier**, con y sin **tasa de retorno (RRR)**.
- RRR calculada como `1 − 1 / (1 + bonus de producción)`: base 18 %, bonus de ciudad (refinado 40 %, crafteo 15 %), foco 59 % y bonus extra, todos editables (o RRR manual).
- Opción para desglosar los refinados de tiers inferiores hasta el recurso en bruto, estimar la tasa de la estación y crear una factura de compra con la lista.

## Datos del juego
Las recetas, los tiers, los encantamientos y los nombres en español salen del volcado del cliente del juego
[ao-data/ao-bin-dumps](https://github.com/ao-data/ao-bin-dumps), que se actualiza con cada parche.
Para regenerar `data/items-data.js` después de una actualización del juego:

```bash
python3 tools/build_data.py
```
