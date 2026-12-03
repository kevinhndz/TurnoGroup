"""Configuro modulos por negocio y responsabilidades por persona.

Revision ID: f11000000007
Revises: f11000000006
"""

from alembic import op
import sqlalchemy as sa

revision = "f11000000007"
down_revision = "f11000000006"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "pedidos",
        sa.Column(
            "venta_rapida", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
    )
    op.add_column("empresas", sa.Column("modulos", sa.JSON(), nullable=True))
    op.add_column("sucursales", sa.Column("modulos", sa.JSON(), nullable=True))
    op.add_column(
        "sucursales",
        sa.Column(
            "venta_rapida", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
    )
    op.add_column("vinculos_laborales", sa.Column("permisos", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("pedidos", "venta_rapida")
    op.drop_column("vinculos_laborales", "permisos")
    op.drop_column("sucursales", "venta_rapida")
    op.drop_column("sucursales", "modulos")
    op.drop_column("empresas", "modulos")
