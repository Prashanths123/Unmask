from datetime import datetime, timezone

from sqlalchemy import ForeignKey, String, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker

from .config import settings

engine = create_engine(settings.db, pool_pre_ping=True,
                       connect_args={"check_same_thread": False} if settings.db.startswith("sqlite") else {})
Session = sessionmaker(engine)


class Base(DeclarativeBase):
    pass


class Scan(Base):
    """One shared result. Holds no page text, no full address and no visitor details."""
    __tablename__ = "scans"
    id: Mapped[int] = mapped_column(primary_key=True)
    site: Mapped[str] = mapped_column(String(253), index=True)
    checked: Mapped[int]
    created: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), index=True)
    findings: Mapped[list["Finding"]] = relationship(cascade="all, delete-orphan")


class Finding(Base):
    __tablename__ = "findings"
    id: Mapped[int] = mapped_column(primary_key=True)
    scan_id: Mapped[int] = mapped_column(ForeignKey("scans.id", ondelete="CASCADE"), index=True)
    pattern: Mapped[str] = mapped_column(String(40), index=True)
    source: Mapped[str] = mapped_column(String(10))
    confidence: Mapped[str] = mapped_column(String(10))
