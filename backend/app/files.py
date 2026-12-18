from .ledger import *
from fastapi import UploadFile
import io, csv, zipfile
from collections import Counter


def read(file):
    raw = file.file.read(5000001)
    if not raw or len(raw) > 5000000:
        fail("Choose a file up to 5 MB")
    return raw


@api.post("/receipts")
def scan(file: UploadFile, u=U, db=DB):
    from PIL import Image, ImageOps
    import pytesseract

    raw = read(file)
    try:
        im = Image.open(io.BytesIO(raw))
        if im.format not in ("JPEG", "PNG", "WEBP") or im.width * im.height > 12000000:
            raise ValueError
        img = ImageOps.autocontrast(ImageOps.grayscale(ImageOps.exif_transpose(im)))
    except Exception:
        fail("Choose JPEG, WebP or PNG under 12 MP")
    try:
        text = pytesseract.image_to_string(img, timeout=12)
    except Exception:
        text = ""

    def find(pattern):
        hits = re.findall(pattern, text, re.I)
        return hits[-1].replace(",", "") if hits else ""

    desc = next((s.strip() for s in text.splitlines() if s.strip()), "")[:150]
    blob = Receipt(owner=u.id, data=raw, mime=Image.MIME[im.format])
    db.add(blob)
    commit(db)
    day = find(r"(\d{1,4}[-/]\d{1,2}[-/]\d{2,4})")
    return dict(
        receipt=blob.id,
        description=desc,
        amount=find(r"\btotal[^\d\n]*([\d,.]+)"),
        notes="Tax " + find(r"(?:tax|gst)[^\d\n]*([\d,.]+)"),
        date=parse_day(day) if day else "",
        category=category(desc),
        warning=""
        if text
        else "OCR unavailable or unreadable. Enter details manually.",
    )


@api.get("/receipts/{i}")
def image(i: str, u=U, db=DB):
    x = owned(db, u, "receipts", i)
    return Response(
        x.data, media_type=x.mime, headers={"Cache-Control": "private, no-store"}
    )


def parse_day(s):
    for f in ["%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%d/%m/%y", "%d-%m-%y"]:
        try:
            return datetime.strptime(s, f).date()
        except ValueError:
            pass
    return ""


@api.post("/statements")
def extract(file: UploadFile, u=U):
    raw = read(file)
    stream = io.BytesIO(raw)
    try:
        if raw.startswith(b"%PDF"):
            from pypdf import PdfReader

            pdf = PdfReader(stream)
            if len(pdf.pages) > 20:
                raise ValueError
            result = [["Date", "Description", "Amount", "Type"]]
            for page in pdf.pages:
                for line in (page.extract_text() or "").splitlines():
                    match = re.fullmatch(
                        r"(\S+)\s+(.+?)\s+([\d,.]+)\s+(CR|DR)", line.strip(), re.I
                    )
                    if not match:
                        raise ValueError
                    result.append(list(match.groups()))
        elif raw.startswith(b"PK"):
            import openpyxl

            if sum(f.file_size for f in zipfile.ZipFile(stream).infolist()) > 20000000:
                raise ValueError
            sheet = openpyxl.load_workbook(
                stream, read_only=True, data_only=True
            ).active
            if sheet.max_column > 50 or sheet.max_row > 501:
                raise ValueError
            result = [
                [
                    str(v.date() if isinstance(v, datetime) else v if v != None else "")
                    for v in row
                ]
                for row in sheet.values
            ]
        else:
            text = raw.decode("utf-8-sig")
            if "\x00" in text:
                raise ValueError
            result = list(csv.reader(io.StringIO(text)))
        if (
            not 2 <= len(result) <= 501
            or len(result[0]) > 50
            or any(len(row) != len(result[0]) for row in result)
        ):
            raise ValueError
        return result
    except Exception:
        fail(
            "Use UTF-8 CSV or XLSX with headers and up to 500 rows, or text PDF with one Date Description Amount CR/DR per line. Convert scans to CSV."
        )


class MappingInput(BaseModel):
    account: str
    records: list[list[str]] = Field(min_length=1, max_length=500)
    mapping: dict[str, int]


@api.post("/statements/preview")
def preview(x: MappingInput, u=U, db=DB):
    owned(db, u, "accounts", x.account)
    existing = {
        (t.date, t.description.lower(), t.amount, t.kind)
        for t in rows(db, models["transactions"], u).filter_by(account=x.account)
    }
    result = []
    counts = Counter()
    for n, row in enumerate(x.records, 2):

        def val(k):
            i = x.mapping.get(k, -1)
            return row[i].strip() if 0 <= i < len(row) else ""

        def amt(k):
            return Decimal(val(k).replace(",", "").replace("₹", "") or "0")

        try:
            d = parse_day(val("date"))
            desc = val("description")
            a = amt("amount")
            de = amt("debit")
            cr = amt("credit")
            kind = {
                "dr": "Expense",
                "debit": "Expense",
                "expense": "Expense",
                "cr": "Income",
                "credit": "Income",
                "income": "Income",
            }.get(val("kind").lower())
            if sum(bool(z) for z in (a, de, cr)) != 1 or min(de, cr) < 0:
                raise ValueError
            if a and not kind:
                if val("kind") or a > 0:
                    raise ValueError
                kind = "Expense"
            if not a:
                kind = "Expense" if de else "Income"
            amount = abs(a or de or cr)
            v = schemas["transactions"](
                account=x.account,
                date=d,
                description=desc,
                kind=kind,
                category=category(desc),
                amount=amount,
                method="Bank transfer",
            ).model_dump()
            key = (d, desc.lower(), amount, kind)
            result.append(dict(record=v, duplicate=key in existing))
            existing.add(key)
            counts[key[1:]] += 1
        except Exception:
            fail(
                f"Check row {n}. Map date, description and either debit/credit or amount with type."
            )
    for item in result:
        t = item["record"]
        item["recurring"] = counts[t["description"].lower(), t["amount"], t["kind"]] > 1
    return result


@api.post("/statements/confirm")
def ingest(items: list[schemas["transactions"]], u=U, db=DB):
    if not 1 <= len(items) <= 500:
        fail()
    for item in items:
        v = item.model_dump()
        validate(db, u, "transactions", v)
        db.add(models["transactions"](owner=u.id, **v))
    commit(db)
    return len(items)


@api.get("/reports/{fmt}")
def export(
    fmt: Literal["csv", "xlsx"], start: date, end: date, account: str = "", u=U, db=DB
):
    q = rows(db, models["transactions"], u)
    m = models["transactions"]
    if account:
        q = q.filter_by(account=account)
    keys = list(schemas["transactions"].model_fields)
    data = [keys]
    for t in q.filter(m.date.between(start, end)).order_by(m.date):
        values = [str(getattr(t, k) or "") for k in keys]
        data.append(
            [
                "'" + s if s.lstrip().startswith(("=", "+", "-", "@")) else s
                for s in values
            ]
        )
    if fmt == "csv":
        f = io.StringIO()
        csv.writer(f).writerows(data)
        content = f.getvalue().encode("utf-8-sig")
    else:
        import openpyxl

        w = openpyxl.Workbook()
        for row in data:
            w.active.append(row)
        f = io.BytesIO()
        w.save(f)
        content = f.getvalue()
    return Response(
        content,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f"attachment; filename=fintrack.{fmt}"},
    )
