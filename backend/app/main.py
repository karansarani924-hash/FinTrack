from .intelligence import *
from . import files, seed
import time, threading
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert


def create_notice(db, owner, key, body):
    # The scheduler and multiple dashboard requests can see the same missing key.
    insert = sqlite_insert if db.get_bind().dialect.name == "sqlite" else pg_insert
    statement = (
        insert(Notice)
        .values(owner=owner, key=key, body=body)
        .on_conflict_do_nothing(index_elements=["owner", "key"])
        .returning(Notice.id)
    )
    created = db.execute(statement).scalar_one_or_none()
    commit(db)
    return created is not None


def reminders(db, u):
    if not u.alerts:
        return
    d = today()
    s = summary(db, u, d.replace(day=1), d)
    existing = {n.key for n in rows(db, Notice, u)}

    def notify(k, b):
        if k in existing:
            return
        if create_notice(db, u.id, k, b) and u.mail:
            send(u.email, b)

    notify("report" + str(d)[:7], "Your month-to-date report is ready.")
    for b in s["budgets"]:
        for n in [101, 100, 80, 50]:
            if b["percent"] >= n:
                notify(
                    b["id"] + str(n),
                    b["name"]
                    + " budget "
                    + ("exceeded" if n > 100 else f"reached {n}%"),
                )
                break
    for g in s["goals"]:
        if g["completed"]:
            notify(g["id"], g["name"] + " goal complete")
    for b in s["bills"]:
        if b["next"] <= d + delta(days=5):
            notify(b["id"] + str(b["next"]), b["name"] + " due " + str(b["next"]))
    for x in rows(db, models["ipos"], u):
        if d <= x.allotment <= d + delta(days=5):
            notify(x.id, x.name + " allotment " + str(x.allotment))
    for msg in predict(db, u)["unusual"]:
        notify(digest(msg), "Unusual expense · " + msg)


def scheduler(stop):
    while not stop.wait(900):
        try:
            with Session() as db:
                db.query(Token).filter(Token.expires < stamp()).delete()
                commit(db)
                for u in db.query(User).filter_by(alerts=True):
                    reminders(db, u)
        except Exception:
            logging.warning("Reminder run interrupted")


@asynccontextmanager
async def lifespan(app):
    stop = threading.Event()
    threading.Thread(target=scheduler, args=(stop,), daemon=True).start()
    yield
    stop.set()


app = FastAPI(title="FinTrack", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin],
    allow_credentials=True,
    allow_headers=["Content-Type", "X-FinTrack"],
    allow_methods=["GET", "POST", "DELETE", "PUT"],
)
counts = defaultdict(int)
cache = None
if os.getenv("REDIS_URL"):
    import redis

    cache = redis.Redis.from_url(os.environ["REDIS_URL"], socket_connect_timeout=1)


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.method not in ("GET", "HEAD", "OPTIONS") and (
        request.headers.get("x-fintrack") != "1"
        or request.headers.get("origin", origin) != origin
    ):
        return JSONResponse({"detail": "Origin or header rejected"}, 403)
    if int(request.headers.get("content-length", "0")) > 6000000:
        return JSONResponse({"detail": "Upload too large"}, 413)
    auth = "/auth/" in request.url.path
    key = f"{request.client.host if request.client else 'local'}:{int(time.time() / 60)}:{auth}"
    try:
        if not cache:
            raise RuntimeError
        count = cache.incr(key)
        cache.expire(key, 65)
    except Exception:
        if len(counts) > 10000:
            counts.clear()
        counts[key] += 1
        count = counts[key]
    if count > (25 if auth else 400):
        return JSONResponse({"detail": "Try again in a minute"}, 429)
    r = await call_next(request)
    r.headers["X-Content-Type-Options"] = "nosniff"
    r.headers["Cache-Control"] = "no-store"
    if request.method != "GET":
        logging.getLogger("uvicorn.error").info(
            "%s %s %s", request.method, request.url.path.split("/")[:4], r.status_code
        )
    return r


@api.get("/config")
def config():
    return dict(
        fields=spec,
        demo=os.getenv("DEMO") == "true",
        google=os.getenv("GOOGLE_CLIENT_ID"),
        llm=bool(os.getenv("LLM_KEY")),
    )


@api.get("/notifications")
def notices(u=U, db=DB):
    reminders(db, u)
    return [
        public(x)
        for x in rows(db, Notice, u)
        .filter_by(hidden=False)
        .order_by(Notice.created_at.desc())
    ]


@api.put("/notifications")
def mark(u=U, db=DB):
    rows(db, Notice, u).update({"seen": True})
    commit(db)
    return True


@api.delete("/notifications/{i}")
def hide(i: str, u=U, db=DB):
    if not rows(db, Notice, u).filter_by(id=i).update({"hidden": True}):
        fail("Record not found", 404)
    commit(db)
    return True


app.include_router(api)
