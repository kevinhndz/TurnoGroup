"""Correo opcional del pedido y encuestas de clientes pagados."""

from alembic import op
import sqlalchemy as sa

revision = "f11000000006"
down_revision = "f11000000005"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("pedidos", sa.Column("correo_cliente", sa.String(255)))
    op.create_table(
        "encuestas",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "id_empresa", sa.Integer(), sa.ForeignKey("empresas.id"), nullable=False
        ),
        sa.Column(
            "id_sucursal", sa.Integer(), sa.ForeignKey("sucursales.id"), nullable=False
        ),
        sa.Column(
            "id_pedido",
            sa.Integer(),
            sa.ForeignKey("pedidos.id"),
            nullable=False,
            unique=True,
        ),
        sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("fecha_invitacion", sa.DateTime(), nullable=False),
        sa.Column("vence_en", sa.DateTime(), nullable=False),
        sa.Column("fecha_respuesta", sa.DateTime()),
        sa.Column("calificacion", sa.Integer()),
        sa.Column("motivos", sa.Text()),
        sa.Column("comentario", sa.String(500)),
    )
    op.create_index("ix_encuestas_id_empresa", "encuestas", ["id_empresa"])
    op.create_index("ix_encuestas_id_sucursal", "encuestas", ["id_sucursal"])


def downgrade():
    op.drop_table("encuestas")
    op.drop_column("pedidos", "correo_cliente")
