from .models import *
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Request,
    Response,
    BackgroundTasks,
)
from pydantic import BaseModel, EmailStr
import jwt, hashlib, smtplib, logging
from email.message import EmailMessage
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from sqlalchemy.exc import IntegrityError

api = APIRouter(prefix="/api/v1")
secret = os.getenv("JWT_SECRET") or secrets.token_hex(48)
origin = os.getenv("ORIGIN", "http://localhost:3000")
hasher = PasswordHasher()


def fail(msg="Invalid request", code=400):
    raise HTTPException(code, msg)


def session():
    with Session() as db:
        yield db


DB = Depends(session)


def commit(db):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        fail("Duplicate or linked record", 409)


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def token(db, u, purpose, minutes):
    end = now() + timedelta(minutes=minutes)
    raw = jwt.encode(
        dict(sub=u.id, jti=uid(), purpose=purpose, exp=end), secret, algorithm="HS256"
    )
    db.add(
        Token(owner=u.id, purpose=purpose, digest=digest(raw), expires=end.isoformat())
    )
    return raw


def verify(db, raw, purpose, consume=False):
    try:
        sub = jwt.decode(raw or "", secret, algorithms=["HS256"])["sub"]
    except jwt.InvalidTokenError:
        fail("Session expired", 401)
    q = db.query(Token).filter_by(owner=sub, digest=digest(raw), purpose=purpose)
    if not (q.delete() if consume else q.first()):
        fail("Session expired", 401)
    return db.get(User, sub)


def current(request: Request, db=DB):
    return verify(db, request.cookies.get("access"), "access")


U = Depends(current)


def issue(db, u, r):
    for purpose, minutes in [("access", 15), ("refresh", 10080)]:
        r.set_cookie(
            purpose,
            token(db, u, purpose, minutes),
            httponly=True,
            secure=os.getenv("SECURE_COOKIE") == "true",
            samesite="lax",
            max_age=minutes * 60,
            path="/api/v1",
        )
    commit(db)
    return public(u)


class Login(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    name: str = Field(default="Member", min_length=1, max_length=60)


def check(u, p):
    try:
        if u and hasher.verify(u.password, p):
            return
    except VerificationError:
        pass
    fail("Incorrect credentials", 401)


@api.post("/auth/register", status_code=201)
def register(x: Login, response: Response, db=DB):
    u = User(
        id=uid(), email=x.email.lower(), name=x.name, password=hasher.hash(x.password)
    )
    db.add(u)
    commit(db)
    return issue(db, u, response)


@api.post("/auth/login")
def login(x: Login, response: Response, db=DB):
    u = db.query(User).filter_by(email=x.email.lower()).first()
    check(u, x.password)
    return issue(db, u, response)


@api.post("/auth/refresh")
def refresh(request: Request, response: Response, db=DB):
    return issue(
        db, verify(db, request.cookies.get("refresh"), "refresh", True), response
    )


@api.post("/auth/logout")
def logout(request: Request, response: Response, db=DB):
    for name in ["access", "refresh"]:
        db.query(Token).filter_by(digest=digest(request.cookies.get(name, ""))).delete()
        response.delete_cookie(name, path="/api/v1")
    commit(db)
    return True


def send(address, body):
    try:
        m = EmailMessage()
        m["From"] = os.environ["SMTP_USER"]
        m["To"] = address
        m["Subject"] = "FinTrack"
        m.set_content(body)
        with smtplib.SMTP_SSL(os.environ["SMTP_HOST"], 465, timeout=8) as s:
            s.login(m["From"], os.environ["SMTP_PASSWORD"])
            s.send_message(m)
    except Exception:
        logging.warning("Mail delivery failed")


class Forgot(BaseModel):
    email: EmailStr


@api.post("/auth/forgot")
def forgot(x: Forgot, bg: BackgroundTasks, db=DB):
    if not os.getenv("SMTP_HOST"):
        fail("Password recovery requires SMTP configuration", 503)
    u = db.query(User).filter_by(email=x.email.lower()).first()
    if u:
        link = origin + "/reset#" + token(db, u, "reset", 20)
        commit(db)
        bg.add_task(send, u.email, link)
    return True


class Change(BaseModel):
    password: str = Field(min_length=10, max_length=128)
    token: str = ""
    old: str = ""


@api.post("/auth/reset")
def reset(x: Change, request: Request, db=DB):
    u = verify(db, x.token, "reset", True) if x.token else current(request, db)
    if not x.token:
        check(u, x.old)
    u.password = hasher.hash(x.password)
    rows(db, Token, u).delete()
    commit(db)
    return True


@api.get("/users")
def me(u=U):
    return public(u)


class Profile(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    avatar: str = Field(
        default="",
        max_length=300000,
        pattern="^(data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+)?$",
    )
    alerts: bool = True
    mail: bool = False


@api.put("/users")
def profile(x: Profile, u=U, db=DB):
    if x.mail and not os.getenv("SMTP_HOST"):
        fail("Email notifications require SMTP")
    for k, v in x.model_dump().items():
        setattr(u, k, v)
    commit(db)
    return public(u)


@api.delete("/users")
def remove(u=U, db=DB):
    for m in reversed(list(models.values())):
        rows(db, m, u).delete()
    db.delete(u)
    commit(db)
    return True


@api.post("/auth/google")
def google(data: dict, response: Response, db=DB):
    from google.oauth2 import id_token
    from google.auth.transport.requests import Request

    if not os.getenv("GOOGLE_CLIENT_ID"):
        fail("Google sign-in disabled")
    try:
        info = id_token.verify_oauth2_token(
            data["credential"], Request(), os.environ["GOOGLE_CLIENT_ID"]
        )
    except Exception:
        fail("Invalid Google token", 401)
    if not info.get("email_verified") or not (
        info.get("hd") or info["email"].endswith("@gmail.com")
    ):
        fail("Use email login")
    email = info["email"].lower()
    u = db.query(User).filter_by(email=email).first()
    if not u:
        u = User(
            email=email,
            name=info.get("name", "Member"),
            password=hasher.hash(secrets.token_hex()),
        )
        db.add(u)
        commit(db)
    return issue(db, u, response)
