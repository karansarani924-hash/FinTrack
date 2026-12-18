import os, json, secrets
from pathlib import Path
from datetime import datetime, date, timezone, timedelta
from decimal import Decimal
from uuid import uuid4
from typing import Literal
from sqlalchemy import (
    Column,
    String,
    Date,
    Numeric,
    Integer,
    Boolean,
    ForeignKey,
    UniqueConstraint,
    LargeBinary,
    create_engine,
    event,
    Text,
)
from sqlalchemy.orm import declarative_base, sessionmaker
from pydantic import Field, create_model


def now():
    return datetime.now(timezone.utc)


def today():
    return (now() + timedelta(hours=5, minutes=30)).date()


def stamp():
    return now().isoformat()


def uid():
    return str(uuid4())


engine = create_engine(
    os.getenv("DATABASE_URL", "sqlite:///fintrack.db"), pool_pre_ping=True
)
if engine.dialect.name == "sqlite":

    @event.listens_for(engine, "connect")
    def fk(c, _):
        c.execute("PRAGMA foreign_keys=ON")


Session = sessionmaker(engine, expire_on_commit=False)
Base = declarative_base()


class Row:
    id = Column(String, primary_key=True, default=uid)
    created_at = Column(String, default=stamp, nullable=False)
    updated_at = Column(String, default=stamp, onupdate=stamp, nullable=False)


class User(Row, Base):
    __tablename__ = "users"
    email = Column(String, unique=True, nullable=False)
    name = Column(String, nullable=False)
    password = Column(String, nullable=False)
    avatar = Column(Text, default="")
    alerts = Column(Boolean, default=True)
    mail = Column(Boolean, default=False)
    demo = Column(Boolean, default=False)


def table(name, columns, unique=()):
    return type(
        name.title(),
        (Row, Base),
        dict(
            __tablename__=name,
            owner=Column(
                String,
                ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            __table_args__=(UniqueConstraint("owner", *unique),) if unique else (),
            **columns,
        ),
    )


Token = table(
    "tokens",
    dict(
        digest=Column(String, unique=True),
        purpose=Column(String),
        expires=Column(String),
    ),
)
Receipt = table("receipts", dict(data=Column(LargeBinary), mime=Column(String)))
Message = table("messages", dict(question=Column(Text), answer=Column(Text)))
Notice = table(
    "notifications",
    dict(
        key=Column(String),
        body=Column(String),
        seen=Column(Boolean, default=False),
        hidden=Column(Boolean, default=False),
    ),
    ("key",),
)
Forecast = table(
    "forecasts", dict(result=Column(Text), signature=Column(String)), ("signature",)
)
spec = json.loads(Path(__file__).with_name("fields.json").read_text())
models = {}
schemas = {}
refs = {}
for name, line in spec.items():
    cols = {}
    fields = {}
    refs[name] = {}
    for pair in line.split(";"):
        key, _, t = pair.partition(":")
        typ, sql, default, opts = str, String, ..., dict(min_length=1, max_length=160)
        if t.rstrip("?") in [*spec, "receipts"]:
            ref = t.rstrip("?")
            refs[name][key] = ref
            cols[key] = Column(
                String, ForeignKey(ref + ".id"), index=True, nullable=t.endswith("?")
            )
            fields[key] = (str | None, None) if t.endswith("?") else (str, ...)
            continue
        if t in ("money", "zero", "signed", "qty"):
            scale = 6 if t == "qty" else 2
            typ, sql, opts = (
                Decimal,
                Numeric(18, scale),
                dict(max_digits=18, decimal_places=scale),
            )
            if t in ("money", "qty"):
                opts["gt"] = 0
            else:
                default = Decimal(0)
            if t == "zero":
                opts["ge"] = 0
        elif t == "date":
            typ, sql, opts = date, Date, {}
        elif t == "month":
            opts = dict(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
        elif t == "int":
            typ, sql, opts = int, Integer, dict(gt=0, le=10000000)
        elif t == "bool":
            typ, sql, default, opts = bool, Boolean, False, {}
        elif t == "?":
            default, opts = "", dict(max_length=500)
        elif "|" in t:
            typ, opts = Literal[tuple(t.split("|"))], {}
        cols[key] = Column(sql, nullable=False, index=key == "date")
        fields[key] = (typ, Field(default, **opts))
    models[name] = table(
        name,
        cols,
        {"budgets": ("month", "category"), "categories": ("name", "kind")}.get(
            name, ()
        ),
    )
    schemas[name] = create_model(
        name.title() + "Input",
        __config__=dict(extra="forbid", str_strip_whitespace=True),
        **fields,
    )


def rows(db, m, u):
    return db.query(m).filter_by(owner=u.id)


def public(x):
    return {
        c.name: getattr(x, c.name)
        for c in x.__table__.columns
        if c.name not in ("owner", "data", "password", "digest")
    }
