from .ledger import *


def seed(db):
    import random

    rnd = random.Random(42)
    u = User(
        id=uid(),
        name="Aarav Mehta",
        email=uid() + "@example.com",
        demo=True,
        password=hasher.hash(secrets.token_hex()),
    )
    db.add(u)
    db.flush()

    def add(k, **v):
        obj = models[k](id=uid(), owner=u.id, **schemas[k](**v).model_dump())
        db.add(obj)
        db.flush()
        return obj.id

    a = add("accounts", kind="Saving", name="HDFC Bank", opening=48200)
    b = add("accounts", kind="Digital wallet", name="PhonePe", opening=8500)
    d = today()
    start = d.replace(day=1)
    shops = [
        ("Swiggy", "Food and dining", 640),
        ("Blinkit", "Groceries", 1800),
        ("Uber", "Transportation", 450),
        ("Amazon", "Shopping", 2590),
        ("Jio Fiber", "Electricity and utilities", 999),
        ("PVR", "Entertainment", 760),
        ("Apollo Pharmacy", "Healthcare", 570),
        ("Blue Tokai", "Food and dining", 390),
    ]
    for n in range(13):
        day = start - delta(months=n)
        for i in range(23):
            name, cat, cost = shops[(n + i) % len(shops)]
            amount = rnd.randint(cost // 2, cost * 2)
            if i == 0:
                name, cat, amount = "Acme Labs", "Salary", rnd.randint(64, 78) * 1000
            if i == 1:
                name, cat, amount = "Apartment rent", "Housing and rent", 20500
            if i == 2:
                name, cat, amount = (
                    "Design studio",
                    "Freelance",
                    rnd.randint(5, 12) * 1000,
                )
            add(
                "transactions",
                account=b if i % 6 == 5 else a,
                date=day.replace(day=1 + i * (d.day - 1 if not n else 26) // 22),
                kind="Income" if i in (0, 2) else "Expense",
                description=name,
                category=cat,
                amount=amount,
                method="UPI" if i else "Bank transfer",
            )
        add("transfers", source=a, destination=b, amount=4500, date=day)
        for cat, amt in [
            ("Food and dining", 5500),
            ("Shopping", 9000),
            ("Groceries", 8000),
            ("Housing and rent", 25000),
        ]:
            add("budgets", category=cat, amount=amt, month=str(day)[:7])
    for name, target, v in [
        ("Japan trip", 180000, 108000),
        ("Emergency fund", 300000, 235000),
        ("New laptop", 95000, 33000),
    ]:
        add(
            "goals",
            name=name,
            amount=target,
            saved=v,
            priority="High",
            target=d + delta(months=8),
        )
    for i, (name, kind, p) in enumerate(
        [
            ("Index 50", "ETF", 850),
            ("Orchid", "Stocks", 1180),
            ("Flexi growth", "Mutual funds", 650),
        ]
    ):
        inv = add(
            "investments",
            name=name,
            kind=kind,
            date=start - delta(months=11),
            quantity=100,
            price=p,
        )
        for n in range(12):
            add(
                "prices",
                investment=inv,
                date=start - delta(months=11 - n),
                price=p + rnd.randint(0, 50) + 10 * n,
            )
    for i, name in enumerate(["Netflix", "Spotify", "Jio Fiber", "Home EMI"]):
        add(
            "subscriptions",
            name=name,
            amount=[649, 119, 999, 8500][i],
            account=a,
            category="Subscriptions",
            frequency="Monthly",
            next=d + delta(days=i * 2),
        )
    for n in [0, 1]:
        add(
            "ipos",
            account=a,
            name=["Coral Energy", "Nimbus Cloud"][n],
            opening=d - delta(days=4),
            date=d - delta(days=3),
            closing=d - delta(days=2),
            allotment=d + delta(days=2),
            listing=d + delta(days=5),
            lot_size=50,
            lots=1,
            issue=290,
            amount=14500,
            status="Amount blocked",
            blocked=14500,
        )
    db.add(
        Notice(owner=u.id, key="demo", body="Your fictional monthly report is ready.")
    )
    commit(db)
    return u


@api.post("/auth/demo")
def demo(response: Response, db=DB):
    if os.getenv("DEMO") != "true":
        fail("Demo disabled", 404)
    return issue(db, seed(db), response)


if __name__ == "__main__" and os.getenv("DEMO") == "true":
    with Session() as db:
        u = seed(db)
        p = secrets.token_urlsafe(15)
        u.password = hasher.hash(p)
        commit(db)
        print(u.email, p)
