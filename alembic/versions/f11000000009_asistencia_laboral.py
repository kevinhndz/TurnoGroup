"""Agrego horarios y marcas laborales por empresa, sucursal y vinculo."""

from alembic import op
import sqlalchemy as sa

revision = "f11000000009"
down_revision = "f11000000008"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "politicas_asistencia",
        sa.Column(
            "id_empresa", sa.Integer(), sa.ForeignKey("empresas.id"), primary_key=True
        ),
        sa.Column("pausas", sa.JSON(), nullable=False),
    )
    op.create_table(
        "horarios_laborales",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "id_empresa", sa.Integer(), sa.ForeignKey("empresas.id"), nullable=False
        ),
        sa.Column(
            "id_sucursal", sa.Integer(), sa.ForeignKey("sucursales.id"), nullable=False
        ),
        sa.Column(
            "id_vinculo",
            sa.Integer(),
            sa.ForeignKey("vinculos_laborales.id"),
            nullable=False,
        ),
        sa.Column("dias", sa.JSON(), nullable=False),
        sa.UniqueConstraint("id_vinculo", name="uq_horario_vinculo"),
    )
    op.create_index(
        "ix_horarios_laborales_id_empresa", "horarios_laborales", ["id_empresa"]
    )
    op.create_index(
        "ix_horarios_laborales_id_sucursal", "horarios_laborales", ["id_sucursal"]
    )
    op.create_table(
        "marcas_laborales",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "id_empresa", sa.Integer(), sa.ForeignKey("empresas.id"), nullable=False
        ),
        sa.Column(
            "id_sucursal", sa.Integer(), sa.ForeignKey("sucursales.id"), nullable=False
        ),
        sa.Column(
            "id_vinculo",
            sa.Integer(),
            sa.ForeignKey("vinculos_laborales.id"),
            nullable=False,
        ),
        sa.Column(
            "id_sesion", sa.Integer(), sa.ForeignKey("sesiones.id"), nullable=False
        ),
        sa.Column("fecha", sa.DateTime(), nullable=False),
        sa.Column("tipo", sa.String(80), nullable=False),
        sa.Column("limite_minutos", sa.Integer()),
        sa.Column("inicio_programado", sa.DateTime(), nullable=False),
        sa.Column("fin_programado", sa.DateTime(), nullable=False),
    )
    for name, column in (
        ("empresa", "id_empresa"),
        ("sucursal", "id_sucursal"),
        ("vinculo", "id_vinculo"),
        ("sesion", "id_sesion"),
        ("fecha", "fecha"),
    ):
        op.create_index(f"ix_marcas_laborales_{column}", "marcas_laborales", [column])


def downgrade():
    op.drop_table("marcas_laborales")
    op.drop_table("horarios_laborales")
    op.drop_table("politicas_asistencia")
