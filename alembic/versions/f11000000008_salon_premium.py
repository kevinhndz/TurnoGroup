"""Separo visitas y cobros; agrego plano, reservas publicas y trazabilidad."""

from datetime import timedelta
from alembic import op
import sqlalchemy as sa

revision = "f11000000008"
down_revision = "f11000000007"
branch_labels = None
depends_on = None


def fk(nombre, tabla, nullable=True, primary_key=False):
    return sa.Column(
        nombre,
        sa.Integer(),
        sa.ForeignKey(tabla + ".id"),
        nullable=nullable,
        primary_key=primary_key,
    )


def upgrade():
    for columna in (
        sa.Column("plano_x", sa.Integer()),
        sa.Column("plano_y", sa.Integer()),
        sa.Column("zona", sa.String(60), nullable=False, server_default="Salon"),
        sa.Column("forma", sa.String(15), nullable=False, server_default="cuadrada"),
        sa.Column("grupo", sa.String(60)),
        sa.Column("publica", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "estado_salon", sa.String(20), nullable=False, server_default="Libre"
        ),
    ):
        op.add_column("mesas", columna)
    with op.batch_alter_table("reservas") as b:
        b.drop_constraint("ck_reserva_estado", type_="check")
        b.create_check_constraint(
            "ck_reserva_estado",
            "estado IN ('Confirmada','Atendida','Cancelada','Ausente')",
        )
        b.alter_column("id_usuario", existing_type=sa.Integer(), nullable=True)
        b.add_column(
            sa.Column(
                "origen", sa.String(15), nullable=False, server_default="Personal"
            )
        )
        b.add_column(sa.Column("clave_publica", sa.String(36)))
        b.add_column(sa.Column("referencia", sa.String(40)))
        b.create_unique_constraint("uq_reserva_clave_publica", ["clave_publica"])
        b.create_unique_constraint("uq_reserva_referencia", ["referencia"])
    op.create_table(
        "configuracion_salon",
        fk("id_sucursal", "sucursales", False, True),
        sa.Column("codigo", sa.String(64), nullable=False, unique=True),
        sa.Column("publica", sa.Boolean(), nullable=False),
        sa.Column("apertura", sa.Integer(), nullable=False),
        sa.Column("cierre", sa.Integer(), nullable=False),
        sa.Column("duracion", sa.Integer(), nullable=False),
        sa.Column("limpieza", sa.Integer(), nullable=False),
        sa.CheckConstraint(
            "apertura >= 0 AND cierre <= 1440 AND cierre > apertura AND duracion >= 15 AND limpieza >= 0",
            name="ck_salon_horario",
        ),
    )
    op.create_table(
        "ocupaciones_salon",
        sa.Column("id", sa.Integer(), primary_key=True),
        fk("id_sucursal", "sucursales", False),
        fk("id_reserva", "reservas"),
        fk("id_usuario", "usuarios", False),
        sa.Column("inicio", sa.DateTime(), nullable=False),
        sa.Column("fin_estimado", sa.DateTime(), nullable=False),
        sa.Column("salida", sa.DateTime()),
        sa.Column("personas", sa.Integer(), nullable=False),
    )
    op.create_index(
        "ix_ocupaciones_salon_id_sucursal", "ocupaciones_salon", ["id_sucursal"]
    )
    op.create_table(
        "ocupacion_mesas",
        fk("id_ocupacion", "ocupaciones_salon", False, True),
        fk("id_mesa", "mesas", False, True),
    )
    op.create_table(
        "reserva_mesas",
        fk("id_reserva", "reservas", False, True),
        fk("id_mesa", "mesas", False, True),
    )
    op.create_table(
        "eventos_salon",
        sa.Column("id", sa.Integer(), primary_key=True),
        fk("id_sucursal", "sucursales", False),
        fk("id_usuario", "usuarios"),
        fk("id_reserva", "reservas"),
        fk("id_mesa", "mesas"),
        sa.Column("fecha", sa.DateTime(), nullable=False),
        sa.Column("accion", sa.String(60), nullable=False),
        sa.Column("detalle", sa.String(1000), nullable=False),
    )
    op.create_index("ix_eventos_salon_id_sucursal", "eventos_salon", ["id_sucursal"])
    op.create_index("ix_eventos_salon_id_reserva", "eventos_salon", ["id_reserva"])
    op.create_table(
        "lista_espera_salon",
        sa.Column("id", sa.Integer(), primary_key=True),
        fk("id_sucursal", "sucursales", False),
        sa.Column("cliente", sa.String(100), nullable=False),
        sa.Column("telefono", sa.String(30)),
        sa.Column("personas", sa.Integer(), nullable=False),
        sa.Column("fecha", sa.DateTime(), nullable=False),
        sa.Column("estado", sa.String(15), nullable=False),
        fk("id_ocupacion", "ocupaciones_salon"),
    )
    op.create_index(
        "ix_lista_espera_salon_id_sucursal", "lista_espera_salon", ["id_sucursal"]
    )
    with op.batch_alter_table("pedidos") as b:
        b.add_column(sa.Column("id_ocupacion", sa.Integer()))
        b.create_foreign_key(
            "fk_pedido_ocupacion", "ocupaciones_salon", ["id_ocupacion"], ["id"]
        )
    bind = op.get_bind()
    bind.execute(
        sa.text(
            "INSERT INTO reserva_mesas (id_reserva,id_mesa) SELECT id,id_mesa FROM reservas"
        )
    )
    # Conservo las mesas que ya tenian pedidos abiertos al aplicar la migracion.
    filas = (
        bind.execute(
            sa.text(
                "SELECT id_sucursal,id_mesa,MIN(id_usuario) AS usuario,MIN(fecha_registro) AS inicio FROM pedidos WHERE estado='Abierto' AND id_mesa IS NOT NULL GROUP BY id_sucursal,id_mesa"
            )
        )
        .mappings()
        .all()
    )
    for fila in filas:
        inicio = fila["inicio"]
        if isinstance(inicio, str):
            from datetime import datetime

            inicio = datetime.fromisoformat(inicio)
        oid = bind.execute(
            sa.text(
                "INSERT INTO ocupaciones_salon (id_sucursal,id_usuario,inicio,fin_estimado,personas) VALUES (:s,:u,:i,:f,1) RETURNING id"
            ),
            {
                "s": fila["id_sucursal"],
                "u": fila["usuario"],
                "i": inicio,
                "f": inicio + timedelta(minutes=90),
            },
        ).scalar_one()
        bind.execute(
            sa.text("INSERT INTO ocupacion_mesas VALUES (:o,:m)"),
            {"o": oid, "m": fila["id_mesa"]},
        )
        bind.execute(
            sa.text(
                "UPDATE pedidos SET id_ocupacion=:o WHERE id_sucursal=:s AND id_mesa=:m AND estado='Abierto'"
            ),
            {"o": oid, "s": fila["id_sucursal"], "m": fila["id_mesa"]},
        )


def downgrade():
    if (
        op.get_bind()
        .execute(sa.text("SELECT COUNT(*) FROM reservas WHERE id_usuario IS NULL"))
        .scalar()
    ):
        raise RuntimeError(
            "No puedo retirar el salon mientras existen reservas publicas sin autor interno; conserva su historial"
        )
    with op.batch_alter_table("pedidos") as b:
        b.drop_constraint("fk_pedido_ocupacion", type_="foreignkey")
        b.drop_column("id_ocupacion")
    for tabla in (
        "lista_espera_salon",
        "eventos_salon",
        "reserva_mesas",
        "ocupacion_mesas",
        "ocupaciones_salon",
        "configuracion_salon",
    ):
        op.drop_table(tabla)
    op.execute("UPDATE reservas SET estado='Cancelada' WHERE estado='Ausente'")
    with op.batch_alter_table("reservas") as b:
        b.drop_constraint("ck_reserva_estado", type_="check")
        b.create_check_constraint(
            "ck_reserva_estado", "estado IN ('Confirmada','Atendida','Cancelada')"
        )
        b.drop_constraint("uq_reserva_clave_publica", type_="unique")
        b.drop_constraint("uq_reserva_referencia", type_="unique")
        for c in ("origen", "clave_publica", "referencia"):
            b.drop_column(c)
        b.alter_column("id_usuario", existing_type=sa.Integer(), nullable=False)
    for c in (
        "plano_x",
        "plano_y",
        "zona",
        "forma",
        "grupo",
        "publica",
        "estado_salon",
    ):
        op.drop_column("mesas", c)
