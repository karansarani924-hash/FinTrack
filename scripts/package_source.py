"""Build a source-only portfolio archive without relying on a local Git install."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
import re

ROOT = Path(__file__).resolve().parents[1]
PATTERNS = (
    ".env.example", ".gitignore", "LICENSE", "README.md", "PROJECT_PROGRESS.md",
    "docker-compose.yml", "render.yaml", ".github/workflows/*.yml",
    "docs/flows.md", "docs/dashboard.png", "docs/mobile.png", "docs/scenario.png",
    "scripts/start.ps1", "scripts/package_source.py",
    "backend/.dockerignore", "backend/Dockerfile", "backend/requirements.lock",
    "backend/requirements.txt",
    "backend/alembic.ini", "backend/alembic/**/*.py", "backend/app/*.py",
    "backend/app/fields.json", "backend/tests/*.py", "backend/smoke.py",
    "frontend/.dockerignore", "frontend/Dockerfile", "frontend/package.json",
    "frontend/package-lock.json", "frontend/tsconfig.json", "frontend/vercel.json",
    "frontend/*.mjs", "frontend/vitest.config.ts", "frontend/app/**/*.tsx",
    "frontend/app/style.css", "frontend/components/**/*.tsx",
    "frontend/lib/*.ts", "frontend/tests/*.tsx",
)


def package():
    files = set()
    for pattern in PATTERNS:
        matches = list(ROOT.glob(pattern))
        if not matches:
            raise FileNotFoundError(pattern)
        for path in matches:
            if not path.resolve().is_relative_to(ROOT) or path.is_symlink():
                raise ValueError(path)
            files.add(path.relative_to(ROOT).as_posix())
    for link in re.findall(r"\]\(([^)]+)\)", (ROOT / "README.md").read_text("utf8")):
        if not link.startswith(("http:", "https:", "#")) and link not in files:
            raise ValueError(f"Missing README target {link}")
    output = ROOT / "FinTrack-source.zip"
    temp = output.with_suffix(".zip.tmp")
    with ZipFile(temp, "w", ZIP_DEFLATED) as archive:
        for name in sorted(files):
            archive.write(ROOT / name, name)
    with ZipFile(temp) as archive:
        broken = archive.testzip()
        if broken:
            raise ValueError(broken)
    temp.replace(output)
    print(f"Verified {len(files)} files in {output.name}")


if __name__ == "__main__":
    package()
