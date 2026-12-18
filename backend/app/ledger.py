from .auth import *
from dateutil.relativedelta import relativedelta as delta
from collections import defaultdict
import re


def category(desc):
    for pattern, label in [
        ("swiggy|zomato|cafe|restaurant", "Food and dining"),
        ("blinkit|dmart|bigbasket|zepto", "Groceries"),
        ("uber|ola |metro|petrol", "Transportation"),
        ("amazon|flipkart|myntra", "Shopping"),
        ("rent", "Housing and rent"),
        ("electric|jio|airtel", "Electricity and utilities"),
        ("netflix|spotify|prime video", "Subscriptions"),
        ("pharm|hospital", "Healthcare"),
        ("salary|payroll", "Salary"),
        ("flight|irctc|hotel", "Travel"),
        ("cinema|pvr", "Entertainment"),
    ]:
        if re.search(pattern, desc, re.I):
            return label
    return "Other"


def owned(db, u, k, i, lock=False):
    q = rows(db, Receipt if k == "receipts" else models[k], u).filter_by(id=i)
    return (q.with_for_update() if lock else q).first() or fail("Record not found", 404)


def validate(db, u, k, v, i=None):
    for f, r in refs[k].items():
        if v[f]:
            owned(db, u, r, v[f], True)
    if k == "transactions" and v["category"] == "Auto":
        v["category"] = category(v["description"])
    if k == "transfers" and v["source"] == v["destination"]:
        fail("Choose different accounts")
    if k == "ipos":
        if (
            not v["opening"]
            <= v["date"]
            <= v["closing"]
            <= v["allotment"]
            <= v["listing"]
        ):
            fail("Check IPO dates")
        if v["blocked"] + v["released"] + v["debited"] > v["amount"]:
            fail("Funds exceed application amount")
    if (
        k in ("sales", "prices")
        and v["date"] < owned(db, u, "investments", v["investment"]).date
    ):
        fail("Entry predates purchase")


def integrity(db, u):
    for g in rows(db, models["goals"], u):
        if saved(db, u, g) < 0:
            fail("Withdrawal exceeds savings")
    for inv in rows(db, models["investments"], u):
        if (
            sum(
                s.quantity
                for s in rows(db, models["sales"], u).filter_by(investment=inv.id)
            )
            > inv.quantity
        ):
            fail("Sale exceeds holding")


def saved(db, u, g):
    return g.saved + sum(
        c.amount * (1 if c.kind == "Deposit" else -1)
        for c in rows(db, models["contributions"], u).filter_by(goal=g.id)
    )


def crud(k, m):
    schema = schemas[k]

    def listing(
        u=U,
        db=DB,
        offset: int = 0,
        limit: int = 100,
        search: str = "",
        account: str = "",
        category: str = "",
        method: str = "",
        start: date | None = None,
        end: date | None = None,
        minimum: Decimal | None = None,
        maximum: Decimal | None = None,
        sort: str = "created_at",
        desc: bool = True,
    ):
        q = rows(db, m, u)
        if k == "transactions":
            if search:
                q = q.filter(m.description.ilike("%" + search + "%"))
            for f, val in [
                (m.account, account),
                (m.category, category),
                (m.method, method),
            ]:
                if val:
                    q = q.filter(f == val)
            for f, low, high in [(m.date, start, end), (m.amount, minimum, maximum)]:
                if low is not None:
                    q = q.filter(f >= low)
                if high is not None:
                    q = q.filter(f <= high)
        col = m.__table__.columns.get(sort)
        if col is None:
            fail("Invalid sort")
        return [
            public(x)
            for x in q.order_by(col.desc() if desc else col, m.id)
            .offset(max(offset, 0))
            .limit(min(max(limit, 1), 500))
        ]

    def create(x: schema, u=U, db=DB):
        v = x.model_dump()
        validate(db, u, k, v)
        obj = m(owner=u.id, **v)
        db.add(obj)
        integrity(db, u)
        commit(db)
        return public(obj)

    def update(i: str, x: schema, u=U, db=DB):
        obj = owned(db, u, k, i, True)
        v = x.model_dump()
        validate(db, u, k, v, i)
        for key, val in v.items():
            setattr(obj, key, val)
        integrity(db, u)
        commit(db)
        return public(obj)

    def delete(i: str, u=U, db=DB):
        db.delete(owned(db, u, k, i, True))
        if k == "contributions":
            integrity(db, u)
        commit(db)
        return True

    for fn, method in [
        (listing, "GET"),
        (create, "POST"),
        (update, "PUT"),
        (delete, "DELETE"),
    ]:
        api.add_api_route(
            "/" + k + ("/{i}" if method in ("PUT", "DELETE") else ""),
            fn,
            methods=[method],
            name=fn.__name__ + "_" + k,
            status_code=201 if method == "POST" else 200,
        )


for k, m in models.items():
    crud(k, m)


def total(xs, kind):
    return sum((x.amount for x in xs if x.kind == kind), Decimal(0))


def group(xs):
    result = defaultdict(Decimal)
    for x in xs:
        if x.kind == "Expense":
            result[x.category] += x.amount
    return dict(result)


def monthly(x):
    return (
        x.amount
        * {"Weekly": 52, "Monthly": 12, "Quarterly": 4, "Annual": 1}[x.frequency]
        / 12
    )


def spending_comparison(tx, start, end, current):
    # Match the number of days even for partial months and leap years.
    days = (end - start).days + 1
    if start.toordinal() <= days:
        return None
    previous_start = start - timedelta(days=days)
    previous = group(x for x in tx if previous_start <= x.date < start)
    changes = []
    for name in current.keys() | previous.keys():
        before, now = previous.get(name, 0), current.get(name, 0)
        changes.append(dict(name=name, before=before, current=now, change=now - before))
    changes.sort(key=lambda item: (-abs(item["change"]), item["name"]))
    return dict(
        start=start, end=end, previousStart=previous_start,
        previousEnd=start - timedelta(days=1), days=days,
        previousTotal=sum(previous.values()), categories=changes,
    )


def summary(db, u, start, end, account="", compare=False):
    if end < start or (end - start).days > 3660:
        fail("Select a period of up to ten years")
    data = {k: rows(db, m, u).all() for k, m in models.items()}
    accounts = [a for a in data["accounts"] if not account or a.id == account]
    tx = [
        x
        for x in data["transactions"]
        if x.date <= end and (not account or x.account == account)
    ]
    subset = [x for x in tx if x.date >= start]
    income = total(subset, "Income")
    expense = total(subset, "Expense")
    net = income - expense

    def balance(a, d):
        items = [x for x in tx if x.account == a.id and x.date <= d]
        return (
            a.opening
            + total(items, "Income")
            - total(items, "Expense")
            + sum(
                t.amount * ((t.destination == a.id) - (t.source == a.id))
                for t in data["transfers"]
                if t.date <= d
            )
        )

    def portfolio(d):
        result = []
        for x in data["investments"]:
            if x.date > d:
                continue
            trades = [s for s in data["sales"] if s.investment == x.id and s.date <= d]
            qty = x.quantity - sum(s.quantity for s in trades)
            latest = max(
                (p for p in data["prices"] if p.investment == x.id and p.date <= d),
                key=lambda p: (p.date, p.created_at),
                default=None,
            )
            price = (
                latest.price
                if latest
                else (x.current if d >= today() and x.current else x.price)
            )
            cost = qty * x.price
            value = qty * price
            realized = sum(s.quantity * (s.price - x.price) for s in trades)
            result.append(
                dict(
                    id=x.id,
                    name=x.name,
                    kind=x.kind,
                    qty=qty,
                    cost=cost,
                    value=value,
                    realized=realized,
                    unrealized=value - cost,
                    gain=realized + value - cost,
                    percent=(realized + value - cost) * 100 / (x.quantity * x.price),
                    asof=latest.date
                    if latest
                    else x.updated_at[:10]
                    if x.current
                    else None,
                )
            )
        return result

    series = []
    cursor = start
    while cursor <= end:
        last = min(
            end,
            cursor + timedelta(days=6)
            if (end - start).days < 60
            else cursor.replace(day=1) + delta(months=1, days=-1),
        )
        items = [x for x in subset if cursor <= x.date <= last]
        inc = total(items, "Income")
        out = total(items, "Expense")
        value = sum(x["value"] for x in portfolio(last))
        cash = sum(balance(a, last) for a in accounts)
        series.append(
            dict(
                date=last,
                income=inc,
                expenses=out,
                flow=inc - out,
                savings=inc - out + (series[-1]["savings"] if series else 0),
                portfolio=value,
                worth=cash + (0 if account else value),
            )
        )
        cursor = last + timedelta(days=1)
    holdings = portfolio(end)
    ipos = [
        x
        for x in data["ipos"]
        if x.date <= end and (not account or x.account == account)
    ]
    balances = {a.id: balance(a, end) for a in accounts}
    blocked = sum(x.blocked for x in ipos)
    cash = sum(balances.values())
    budgets = []
    for b in data["budgets"]:
        if str(start)[:7] <= b.month <= str(end)[:7]:
            spent = sum(
                x.amount
                for x in subset
                if x.kind == "Expense"
                and str(x.date)[:7] == b.month
                and b.category in ("All", x.category)
            )
            budgets.append(
                dict(
                    id=b.id,
                    month=b.month,
                    name=b.category,
                    amount=b.amount,
                    spent=spent,
                    left=b.amount - spent,
                    percent=spent * 100 / b.amount,
                )
            )
    goals = []
    for g in data["goals"]:
        s = saved(db, u, g)
        goals.append(
            dict(
                id=g.id,
                name=g.name,
                amount=g.amount,
                saved=s,
                percent=s * 100 / g.amount,
                required=max(0, g.amount - s)
                / max(1, ((g.target - today()).days + 29) // 30),
                completed=g.completed or s >= g.amount,
            )
        )
    bills = sorted(
        [
            x
            for x in data["subscriptions"]
            if not x.inactive and (not account or x.account == account)
        ],
        key=lambda x: x.next,
    )
    invested = sum(x["value"] for x in holdings)
    allotted = sum(x.status in ("Allotted", "Listed") for x in ipos)
    categories = group(subset)
    return dict(
        **({"comparison": spending_comparison(tx, start, end, categories)} if compare else {}),
        income=income,
        expenses=expense,
        savings=net,
        rate=net * 100 / income if income else 0,
        balance=cash,
        available=sum(balances[a.id] for a in accounts if not a.archived)
        - sum(
            x.blocked
            for x in ipos
            if any(a.id == x.account and not a.archived for a in accounts)
        ),
        investments=invested,
        worth=cash + (0 if account else invested),
        series=series,
        balances=balances,
        categories=categories,
        budgets=budgets,
        goals=goals,
        holdings=holdings,
        blocked=blocked,
        applications=len(ipos),
        allotted=allotted,
        success=100 * allotted / max(1, len(ipos)),
        realized=sum(x.realized for x in ipos),
        bills=[public(x) for x in bills],
        monthly=sum(monthly(x) for x in bills),
        recent=[
            public(x)
            for x in sorted(subset, key=lambda x: (x.date, x.created_at), reverse=True)[
                :6
            ]
        ],
    )


@api.get("/dashboard")
@api.get("/analytics")
@api.get("/reports")
def dashboard(
    start: date | None = None, end: date | None = None, account: str = "",
    compare: bool = False, u=U, db=DB
):
    return summary(db, u, start or today().replace(day=1), end or today(), account, compare)


@api.post("/subscriptions/{i}/confirm")
def confirm(i: str, due: date, u=U, db=DB):
    x = owned(db, u, "subscriptions", i, True)
    if x.inactive or x.next != due or due > today():
        fail("Payment is not due", 409)
    db.add(
        models["transactions"](
            owner=u.id,
            account=x.account,
            description=x.name,
            date=due,
            kind="Expense",
            amount=x.amount,
            category=x.category,
            method="Bank transfer",
            notes="Confirmed recurring payment",
            tags="recurring",
        )
    )
    x.next += dict(
        Monthly=delta(months=1),
        Weekly=delta(days=7),
        Annual=delta(years=1),
        Quarterly=delta(months=3),
    )[x.frequency]
    commit(db)
    return True


class Estimate(BaseModel):
    principal: Decimal = Field(ge=0, le=10**15)
    rate: Decimal = Field(ge=0, le=100)
    days: int = Field(gt=0, le=36500)
    frequency: Literal[1, 4, 12, 365] = 4
    target: Decimal = Field(ge=0, default=0)


@api.post("/calculators")
def calculate(x: Estimate, u=U):
    p = x.principal
    r = x.rate / 100
    f = x.frequency
    n = max(1, round(x.days * 12 / 365))
    m = r / 12
    daily = p * r / 365
    factor = (1 + r / f) ** (Decimal(x.days) * f / 365)
    return {
        k: round(v, 2) if v != None else None
        for k, v in dict(
            daily=daily,
            monthly=daily * 365 / 12,
            annual=p * r,
            simple=daily * x.days,
            required=x.target * 365 / r if r else None,
            compound=p * (factor - 1),
            maturity=p * factor,
            sip=p * ((1 + m) ** n - 1) / m if r else p * n,
            emi=p * m / (1 - (1 + m) ** -n) if r else p / n,
            purchasingPower=p / (1 + r) ** (Decimal(x.days) / 365),
        ).items()
    }
