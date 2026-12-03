# TTP Albion Manager

Herramienta personal para **Albion Online**: facturas de refinado y crafteo, registro de actividades PvE/PvP y calculadora de recursos.

Es una web local: **abre `index.html` en el navegador**, sin instalar nada. Los datos se guardan en el navegador (localStorage); usa *Datos → Exportar copia* para hacer copias de seguridad o pasarlas a otro equipo.

## Apartados

### Inicio
- Se abre al entrar en la web o al hacer clic en el logo. Resume el **beneficio total** y el de cada apartado (facturas cerradas, actividades e islas) por últimas 24 h, 7 días, 30 días o desde siempre.
- Gráfico conjunto de ganancias y pérdidas, actividad reciente, el mejor resultado del periodo y accesos rápidos para registrar.
- **Comparación con el periodo anterior** (por ejemplo, «▲ 18 % vs periodo anterior») en el total y en cada apartado.
- **Objetivos**: semanales y mensuales (suman lo que ganas y restan lo que pierdes, y se reinician cada lunes o día 1) y **sin tiempo**, a los que solo se aporta (o se retira) a mano; pueden ser **conjuntos**, apuntando quién aporta cada cantidad.
- **Racha** de días seguidos con beneficio (actual y mejor), **lo más rentable** (actividades, islas y productos de facturas) y **compañeros con los que más ganas**.

### Fortuna
- La primera vez aparece «Pendiente de añadir datos»: pones tu plata líquida y el valor de equipo, monturas, oro (cantidad × precio) y otros. Se puede editar en cualquier momento con **Editar datos**.
- Desde entonces se actualiza sola: una factura de compra pasa su plata de **líquida** a **invertida**; al venderla vuelve a líquida con el beneficio (tras impuestos); las actividades y las cosechas suman o restan. Los **recursos del inventario** se valoran solos.
- Gráficos del reparto por tipo de activo y de líquida / invertida / en bienes, evolución diaria de la fortuna y lista de movimientos automáticos.

La primera vez que abres la web, una ventana de bienvenida te pide tu nombre. Puedes cambiarlo cuando quieras haciendo clic en «Hola, …» en la barra superior.

### Impuesto de venta (premium)
- Casilla **Premium** en la barra superior: las ventas nuevas (facturas de venta y registros diarios de islas) restan un **4 %** con premium o un **8 %** sin premium. Si vendes con orden de venta puedes marcar la tasa de publicación (**+2,5 %**).
- Cada venta guarda su propio impuesto, editable. Los registros anteriores a este cambio quedan como «Ya descontado (0 %)», así sus resultados no cambian.

### Facturas
- **Factura de compra**: varios recursos, tiers y encantamientos por factura, con cantidad y precio unitario. Permite añadir:
  - recursos de tu **inventario** (se valoran al precio con el que se registraron);
  - **costes de crafteo** (opcionales): se pueden añadir más tarde desde la propia factura, que se puede editar en cualquier momento.
- **Factura de venta** (derivada de la compra): productos vendidos y **recursos sobrantes**, que pasan a tu **inventario** para usarlos en compras futuras.
- **Inventario**: además de los sobrantes, puedes añadir recursos a mano (por ejemplo, lo que farmeas).
- En el listado se ven la compra y la venta una al lado de la otra; al abrirlas se muestra el **rendimiento total**:
  `beneficio = ventas + valor de sobrantes generados − (compras + sobrantes usados + costes de crafteo)`.
- Los precios son netos (no se calculan tasas de mercado). Los campos numéricos aceptan `1.250`, `2,5k`, `1,2m`…

### Actividades
- PvE con fama: **Mazmorra grupal, estática y cofres azules y dorados de los Caminos** (nivel, fama, credi-fama, plata del suelo y plata de botín). El botín se divide entre los participantes y a tu parte se suma la plata del suelo.
- **Farmeo**: botín total y parte por persona.
- PvP: **Corruptas, Hellgates, Caminos, Facción, Bajadas, Roaming, ZvZ, Dragones (zona negra/naranja), Gank, Open world, Mists 1v1 (en solitario) y Mists 2v2 (con un compañero)**: botín y parte por persona.
- Casilla de **zona negra** en todas las actividades; en zona negra se apuntan también el **poderío** y los **puntos de valor**.
- En todas las actividades: **muerte** con la plata perdida, y fecha y hora que se rellenan solas al crearla.
- **Estadísticas** con gráfico de plata ganada/perdida y de progreso de fama y credi-fama, filtrables por 24 h, 7 días, 30 días o desde siempre.
- En las actividades en grupo puedes elegir si el botín se **divide entre los participantes** (por defecto) o no; sin dividir, todo el botín cuenta como tuyo.
- Opción **Con un gremio**: no hace falta poner los nombres, solo cuántas personas del gremio iban; cuentan en el reparto junto a ti y a los jugadores marcados.
- Lista de **jugadores** reutilizable, con filtros por tipo y jugador.

En los formularios, la tecla Enter no guarda: solo se guarda con el botón **Guardar**.

### Calculadora
- Elige uno o varios objetos (recursos refinados, armas, armaduras, comida, pociones…), tier, encantamiento y cantidad.
- Muestra los recursos en bruto (refinado) o refinados (crafteo) necesarios, **ordenados por tier**, con y sin **tasa de retorno (RRR)**.
- RRR calculada como `1 − 1 / (1 + bonus de producción)`: base 18 %, bonus de ciudad (refinado 40 %, crafteo 15 %), foco 59 % y bonus extra, todos editables (o RRR manual).
- Opción para desglosar los refinados de tiers inferiores hasta el recurso en bruto, estimar la tasa de la estación y crear una factura de compra con la lista.

### Islas
- Añade tus islas con nombre, ciudad, **dueño**, nivel (1–6) y número de parcelas, que se pone solo al elegir el nivel (1, 3, 6, 9, 12 y 16) y se puede cambiar a mano. Si dejas el nombre vacío se llama automáticamente **«Ciudad - Dueño»**; si escribes uno, se queda el tuyo. Marca **«Es mi isla»** y el dueño serás tú: «Tu nombre (tú)». Haz clic en cualquier punto de la tarjeta de una isla para editarla.
- En la vista general cada isla se tiñe con el **color de su ciudad**: Bridgewatch naranja, Fort Sterling blanco, Lymhurst verde, Martlock azul, Thetford morado, Caerleon rojo y Brecilien turquesa.
- Cuadrícula de parcelas: selecciona una o varias y define el tipo (granja, huerto de hierbas, pasto, criadero, edificio o vacía), qué hay plantado o criando, la cantidad (9 por defecto)y si usas foco. Sirve para rellenar el registro diario; la web no controla tiempos de cosecha.
- En los animales puedes añadir **otros productos** (leche, huevos, carne…) con cantidad y precio de venta; suman al ingreso del día. En granjas y huertos puedes marcar que la cosecha es **para alimentar a tus animales**: no se vende y no cuenta como ingreso (las semillas perdidas sí cuentan como gasto).
- **Registro diario por isla** (cada isla puede tener su ciudad): se rellena con las parcelas configuradas en esa isla (quitas las que no hayas cosechado), agrupadas por semilla o cría, con las semillas/crías recuperadas según la media del juego (con o sin foco). Ajustas lo que te dio el juego, el precio de la semilla/cría, lo cosechado y su precio de venta, y otros gastos. Calcula las semillas y crías perdidas, lo que cuesta reponerlas, los ingresos y el **beneficio neto del día**. Recuerda los últimos precios de cada isla, porque dependen del mercado de su ciudad. Apartado **Comida comprada para los animales** (cultivos o hierbas comprados además de los cosechados, o toda la comida si no cultivas): producto, cantidad y precio por unidad, que cuenta como gasto diario.
- Resumen por últimas 24 h, 7 días, 30 días o desde siempre, con un gráfico de ingresos y gastos por hora (24 h) o por día.
- El resumen y el registro se pueden filtrar por isla. Los registros antiguos sin isla aparecen como «Sin isla asignada» y se les puede asignar una isla al editarlos.

### Datos
- **Calendario** con el beneficio o la pérdida de cada día (facturas, actividades e islas); al hacer clic en un día se ve su detalle.

## Datos del juego
Las probabilidades de recuperar semillas y críasy el bonus de foco también salen del volcado del juego.
Las recetas, los tiers, los encantamientos y los nombres en español salen del volcado del cliente del juego
[ao-data/ao-bin-dumps](https://github.com/ao-data/ao-bin-dumps), que se actualiza con cada parche.
Para regenerar `data/items-data.js` después de una actualización del juego:

```bash
python3 tools/build_data.py
```

## Logo e iconos
- `img/brand/logo.svg`: escudo de la barra superior y favicon de la pestaña (la pestaña siempre muestra «Albion Manager»).
- `img/brand/app-icon.svg` y sus PNG (`icon-192`, `icon-512`, `apple-touch-icon`): icono de aplicación, usado por `manifest.webmanifest` al instalar la web o añadirla a la pantalla de inicio.
- `img/brand/albion-manager.ico`: icono para el acceso directo de escritorio en Windows.
- **`Crear acceso directo.bat`**: doble clic y crea en el escritorio el acceso directo **«TTP Albion Manager»** con el logo, que abre `index.html` con tu navegador predeterminado.
