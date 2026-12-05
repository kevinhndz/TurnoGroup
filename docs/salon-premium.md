# Etapa 6: mesas, visitas y reservas

## Recepcion: crear una reserva

Desde Reservas → Crear reserva, o Mesas → Nueva reserva:

1. Elegir el dia con el calendario, la hora de llegada, la duracion y las personas.
2. Presionar Buscar disponibilidad. Cambiar un filtro descarta la busqueda anterior.
3. Elegir una mesa verde en el plano. La busqueda muestra primero solo las disponibles; Consultar mesas no disponibles permite revisar las demas. Las otras mesas permiten consultar sus horarios y ventanas libres.
4. Escribir los datos del cliente y confirmar. El servidor vuelve a validar la disponibilidad.

La confirmacion reserva el horario; la llegada se registra despues desde la agenda.
Administrar salon es una vista separada para visitas, limpieza, plano, espera y configuracion.
Las horas de la busqueda corresponden a la zona horaria del negocio.

## Uso

En **Mesas → Administrar salón** se abre el plano operativo del local. Las mesas se dibujan con sus sillas,
capacidad, zona y estado. Las ocupadas aparecen atenuadas; siguen siendo
seleccionables para consultar su agenda. El plano se puede ampliar y desplazar,
y permite filtrar por zona. Los estados también se escriben para no depender
solamente del color.

El calendario usa el día del negocio y las horas se calculan en su zona horaria.
Seleccionar una mesa abre sus reservas, ventanas libres y salida estimada. El
filtro de personas y duración determina si el intervalo elegido es compatible;
una mesa libre en un intervalo puede estar reservada en otro.

El gerente puede editar posiciones arrastrando, con las flechas del teclado o
con coordenadas, además de zona, capacidad y forma. Las mesas con el mismo nombre
de grupo se reservan y ocupan juntas. Las agrupaciones y capacidades no se
modifican si las mesas afectadas tienen visitas activas o reservas confirmadas pendientes.

## Operación

1. **Sentar grupo ahora** registra una visita; también puede asignar la
   mesa elegida a una persona de la lista de espera seleccionada.
2. **Nuevo pedido de esta visita** vincula el pedido a la visita y mesa existentes.
   Registrar un pedido directamente con una mesa crea su visita si no tenía una.
3. Cobrar o cancelar conserva la ocupación. Una visita puede contener varios
   pedidos. Para registrar su salida deben estar cobrados o cancelados.
4. **Registrar salida** deja las mesas en limpieza; **Limpieza terminada** las
   marca libres. Fuera de servicio también bloquea su asignación.

La salida estimada no libera automáticamente una mesa. Si la visita se extiende,
continúa ocupada y deja de ofrecer ventanas futuras hasta confirmar la salida.
Una mesa pendiente de limpieza necesita confirmación del personal antes de volver
a ofrecerse. No se garantiza una hora exacta de salida.

## Reservas

Se conserva la agenda existente para crear, editar y cancelar. Registrar la
llegada ocupa todas las mesas asignadas y vincula reserva y visita. Se permiten
llegadas desde 15 minutos antes del inicio hasta el final reservado. Las ausencias
se registran después de comenzar el horario. Cada cambio deja un evento con fecha,
responsable, campos modificados y horario.

La lista de espera permite anotar cliente y personas, seleccionar una mesa para
sentarlo y retirarlo si se va. No envía mensajes ni confirma mesas por sí sola.
Las reservas existentes siguen bloqueando horarios aunque se deshabilite recibir
nuevas reservas.

## Reserva pública opcional

En **Mesas → Reserva pública**, el gerente configura apertura, cierre, duración y
margen de limpieza. La reserva pública comienza desactivada y cada mesa necesita
habilitarse en el editor. En grupos, todas deben ser públicas. Se genera un enlace
por sucursal, `/reservar?local=...`, que se puede abrir sin iniciar sesión.

El cliente elige día, hora, personas y mesa; consulta el mismo plano sin nombres
ni teléfonos de otros clientes. Confirma con sus datos y recibe una referencia.
Hay límites por IP, anticipación mínima de 15 minutos, horizonte de 90 días y
protección contra repetir la misma solicitud. Los intervalos se verifican otra
vez al guardar; las vistas previas no apartan mesas.

El horario configurado es una ventana diaria; no incluye calendarios de festivos
ni horarios diferentes por día de la semana. Para cambios o cancelaciones públicas,
el cliente se comunica con el local y el personal usa la agenda existente.

## Aislamiento y consistencia

Las operaciones se restringen a empresa, sucursal y módulos efectivos. El plano
operativo requiere mesas habilitadas en el servicio de comer aquí. Las reservas
públicas requieren además reservas habilitadas en empresa, sucursal y servicio.
La edición del plano y la publicación del enlace son exclusivas del gerente.
Las operaciones de atención requieren responsabilidades operativas.

Las escrituras comparten el bloqueo PostgreSQL de sucursal con pedidos y reservas:
dos operadores no pueden asignar simultáneamente la misma mesa o un grupo de mesas,
ni competir por un intervalo desde el panel y el enlace público.

## Migración y pruebas

La migración `f11000000008` conserva las reservas existentes y convierte los
pedidos abiertos con mesa en visitas activas. No presupone que un pedido histórico
cobrado siga ocupando una mesa. El downgrade se bloquea si hay reservas públicas
sin autor interno, para no inventar responsables ni borrar su historial.

Pruebas principales:

- `pytest tests/test_salon.py tests/test_operacion.py tests/test_mejoras_operacion.py`
- En PostgreSQL aislado: `tests/test_salon_concurrencia.py` y
  `tests/test_concurrencia_postgres.py`.
- Desde frontend: `npm run build`, `npm run test:proxy` y
  `npm run test:e2e -- salon.spec.mjs`.

Las pruebas de navegador verifican el plano en computadora, tablet y celular,
edición de posición, visita con pedido, pago sin liberar mesa, limpieza y reserva
pública sin sesión.

Cada mesa se crea con nombre y capacidad propios. Las mesas antiguas sin capacidad
quedan pendientes de configurar y no admiten nuevas reservas. Desde Nueva reserva
→ Configurar mesas y capacidades se pueden crear mesas y completar las existentes.
No se asignan capacidades inventadas ni se cambian reservas guardadas.

La busqueda propone por defecto mesas con tantas plazas como personas. Permitir
mesas mas grandes es una eleccion explicita. Reservar la misma mesa o grupo en
horarios que se cruzan se rechaza, incluso si la pantalla quedo abierta en otra
terminal. La disponibilidad se actualiza cada 20 segundos y al volver a la ventana.
Una mesa de dos plazas no admite reservas de mas de dos personas; al agotarse las
mesas de dos no aparecen mesas de cuatro o seis sin elegir esa alternativa.
