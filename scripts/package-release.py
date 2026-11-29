"""Package the tested web build and verify every file against its source bytes."""
from hashlib import sha256
from json import loads
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
release = root / "release"
release.mkdir(exist_ok=True)
version = loads((root / "package.json").read_text(encoding="utf-8"))["version"]
files = {p.relative_to(dist).as_posix(): p for p in dist.rglob("*") if p.is_file()}
for required in ("index.html", "studio/index.html", "studio/sw.js", "assets/studio-storage.js", "studio/ridge-notes.fig"):
    if required not in files:
        raise SystemExit(f"Build is missing {required}")
for name in ("LICENSE", "THIRD_PARTY_NOTICES.md"):
    files[name] = root / name
target = release / f"OpenPage-{version}.zip"
with ZipFile(target, "w", ZIP_DEFLATED, compresslevel=6) as archive:
    for name, file in sorted(files.items()):
        archive.write(file, name)
with ZipFile(target) as archive:
    if archive.testzip() or any(archive.read(name) != file.read_bytes() for name, file in files.items()):
        raise SystemExit("Release ZIP verification failed")
digest = sha256(target.read_bytes()).hexdigest()
(release / "SHA256SUMS").write_bytes(f"{digest}  {target.name}\n".encode())
print(f"{target.name}: {len(files)} verified files, SHA-256 {digest}")
