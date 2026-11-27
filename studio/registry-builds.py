"""Hydrate the workspace dist and WASM files the upstream Vite configuration imports."""
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import tarfile
from urllib.request import urlopen


def hydrate(manifest):
    package = json.loads(manifest.read_text(encoding="utf-8"))
    name = package["name"]
    if package.get("private") or name in {"@open-pencil/canvaskit", "@open-pencil/taffy"}:
        return

    registry_url = f"https://registry.npmjs.org/{name}/{package['version']}"
    with urlopen(registry_url, timeout=60) as response:
        distribution = json.load(response)["dist"]
    with urlopen(distribution["tarball"], timeout=90) as response:
        data = response.read()
    checksum = base64.b64encode(hashlib.sha512(data).digest()).decode()
    if "sha512-" + checksum != distribution["integrity"]:
        raise ValueError("Integrity mismatch for " + name)

    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
        for member in archive:
            path = PurePosixPath(member.name)
            if not member.isfile() or ".." in path.parts:
                continue
            if path.parts[:2] not in {("package", "dist"), ("package", "wasm")}:
                continue
            destination = manifest.parent.joinpath(*path.parts[1:])
            destination.parent.mkdir(parents=True, exist_ok=True)
            with archive.extractfile(member) as body:
                destination.write_bytes(body.read())
    print(name, flush=True)


if __name__ == "__main__":
    with ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(hydrate, Path("packages").glob("*/package.json")))
