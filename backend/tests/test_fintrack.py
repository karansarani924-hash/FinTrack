import os, tempfile
from pathlib import Path

os.environ["DATABASE_URL"] = (
    "sqlite:///" + (Path(tempfile.mkdtemp()) / "tests.db").as_posix()
)
os.environ["DEMO"] = "true"
from app.main import app, Base, engine, today
from fastapi.testclient import TestClient

Base.metadata.create_all(engine)


def client():
    return TestClient(
        app, base_url="http://testserver/api/v1/", headers={"X-FinTrack": "1"}
    )


def post(c, path, **v):
    r = c.post(path, json=v)
    assert r.is_success, r.text
    return r.json()


def test_auth():
    c = client()
    assert c.get("dashboard").status_code == 401
    v = dict(email="auth@example.com", password="correct-horse-47")
    post(c, "auth/register", **v)
    old = c.cookies["refresh"]
    post(c, "auth/refresh")
    assert c.cookies["refresh"] != old
    post(c, "auth/logout")
    assert c.get("users").status_code == 401
    post(c, "auth/login", **v)
    assert c.get("users").json()["email"] == v["email"]
    assert TestClient(app).post("/api/v1/auth/logout").status_code == 403


def test_ledger():
    c = client()
    post(c, "auth/register", email="one@example.com", password="correct-horse-47")
    assert c.get("dashboard").json()["rate"] == 0
    a, b = [
        post(c, "accounts", name=n, kind="Saving", opening=100)["id"]
        for n in ["a", "b"]
    ]
    d = str(today())
    post(c, "transfers", source=a, destination=b, date=d, amount=80)
    s = c.get("dashboard").json()
    assert s["expenses"] == s["income"] == 0 and s["balances"][a] == 20
    v = dict(
        account=a,
        kind="Expense",
        amount=50,
        category="Auto",
        description="Uber",
        date=d,
        method="UPI",
    )
    t = post(c, "transactions", **v)
    assert t["category"] == "Transportation"
    post(c, "budgets", amount=100, month=d[:7], category="Transportation")
    s = c.get("dashboard").json()
    assert s["budgets"][0]["percent"] == 50 and s["balances"][a] == -30
    path = "transactions/" + t["id"]
    v["amount"] = 0
    assert c.put(path, json=v).status_code == 422
    v["amount"] = 30
    assert c.put(path, json=v).is_success
    other = client()
    post(other, "auth/register", email="other@example.com", password="correct-horse-47")
    assert other.get("transactions").json() == []
    assert other.delete(path).status_code == 404
    assert other.post("transactions", json=v).status_code == 404
    assert c.delete(path).is_success
    assert c.get("dashboard").json()["balance"] == 200
    g = post(c, "goals", name="Travel", amount=500, priority="Normal", target=d)
    post(c, "contributions", goal=g["id"], date=d, kind="Deposit", amount=100)
    inv = post(
        c,
        "investments",
        name="ETF",
        kind="ETF",
        price=10,
        current=20,
        quantity=10,
        date=d,
    )
    post(c, "sales", investment=inv["id"], date=d, quantity=2, price=15)
    post(
        c,
        "ipos",
        name="A",
        account=a,
        opening=d,
        closing=d,
        listing=d,
        allotment=d,
        date=d,
        lot_size=1,
        lots=1,
        amount=10,
        issue=10,
        status="Amount blocked",
        blocked=10,
    )
    s = c.get("dashboard").json()
    assert s["holdings"][0]["gain"] == 90 and s["goals"][0]["percent"] == 20
    assert s["expenses"] == 0 and s["available"] == 190
    assert post(c, "calculators", principal=50000, days=365, rate=6)["annual"] == 3000
    assert post(c, "calculators", principal=1200, days=365, rate=0)["emi"] == 100
    bill = post(
        c,
        "subscriptions",
        name="Netflix",
        amount=10,
        frequency="Monthly",
        next=d,
        category="Subscriptions",
        account=a,
    )
    url = "subscriptions/" + bill["id"] + "/confirm?due=" + d
    post(c, url)
    assert c.post(url).status_code == 409


def test_statement():
    c = client()
    post(c, "auth/register", email="csv@example.com", password="correct-horse-47")
    a = post(c, "accounts", name="Bank", kind="Saving")["id"]
    raw = b"Date,Description,Debit\n2025-04-05,Swiggy,123\n2025-04-05,Swiggy,123"
    table = c.post("statements", files={"file": ("bank.csv", raw)}).json()
    items = post(
        c,
        "statements/preview",
        mapping=dict(date=0, description=1, debit=2),
        records=table[1:],
        account=a,
    )
    assert items[1]["duplicate"] and not items[0]["duplicate"]
    assert not c.get("transactions").json()
    assert c.post("statements/confirm", json=[items[0]["record"]]).json() == 1
    for fmt in ("csv", "xlsx"):
        assert c.get("reports/" + fmt + "?start=2025-01-01&end=2025-12-31").is_success


def test_demo():
    c = client()
    post(c, "auth/demo")
    assert len(c.get("transactions?limit=500").json()) >= 200
    r = c.get("predictions").json()
    assert r["forecast"] > 0 and "baselineMAE" in r["metrics"]
    assert c.get("notifications").json()
    assert "3000" in post(c, "ai", question="interest 50000 at 6%")["answer"]
    from dateutil.relativedelta import relativedelta

    assert r["series"][-1]["date"] == str(
        today().replace(day=1) + relativedelta(months=1)
    )
    assert app.openapi()["paths"]


def test_concurrent_reminders():
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from app.main import Session, User, create_notice

    c = client()
    email = "concurrent@example.com"
    post(c, "auth/register", email=email, password="correct-horse-47")
    with Session() as db:
        owner = db.query(User).filter_by(email=email).one().id
    ready = Barrier(2)

    def attempt():
        with Session() as db:
            ready.wait(timeout=10)
            return create_notice(db, owner, "same-event", "Reminder")

    with ThreadPoolExecutor(max_workers=2) as pool:
        attempts = [pool.submit(attempt) for _ in range(2)]
        assert sorted(task.result() for task in attempts) == [False, True]


def test_dismissal_is_private_and_persistent():
    first, second = client(), client()
    for i, c in enumerate([first, second]):
        post(c, "auth/register", email=f"alerts{i}@example.com", password="correct-horse-47")
    notice, = first.get("notifications").json()
    path = "notifications/" + notice["id"]
    assert second.delete(path).status_code == 404
    assert first.get("notifications").json() == [notice]
    assert first.delete(path).is_success
    assert first.get("notifications").json() == []
    assert len(second.get("notifications").json()) == 1

def test_spending_comparison():
    c = client()
    post(c, "auth/register", email="period@example.com", password="correct-horse-47")
    a, b = [post(c, "accounts", name=n, kind="Saving")["id"] for n in ("Bank", "Wallet")]
    for account, day, merchant, amount in [
        (a, "2024-02-27", "Uber", 999),
        (a, "2024-02-28", "Uber", 20),
        (a, "2024-02-29", "Blinkit", 80),
        (a, "2024-03-01", "Uber", 35.25),
        (a, "2024-03-02", "Swiggy", 40),
        (a, "2024-03-03", "Uber", 999),
        (b, "2024-03-01", "Uber", 100),
    ]:
        post(c, "transactions", account=account, kind="Expense", amount=amount,
             date=day, description=merchant, category="Auto", method="UPI")
    post(c, "transfers", source=a, destination=b, date="2024-03-01", amount=10)
    path = "dashboard?start=2024-03-01&end=2024-03-02"
    assert "comparison" not in c.get(path).json()
    result = c.get(path + "&compare=true&account=" + a).json()["comparison"]
    assert result["previousStart"] == "2024-02-28"
    assert result["previousEnd"] == "2024-02-29"
    assert result["previousTotal"] == 100
    assert [(x["name"], x["change"]) for x in result["categories"]] == [
        ("Groceries", -80), ("Food and dining", 40), ("Transportation", 15.25)
    ]
    assert c.get(path + "&compare=true").json()["expenses"] == 175.25
