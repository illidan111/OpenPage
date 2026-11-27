"""Rebuild the bundled studio with Git, Python 3.11+, Node, and Bun 1.4.4."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent
REVISION = "8524f1aa181aa7b28d8e5a3f5b3637b009af2d5f"


def package(source):
    destination = ROOT / "vendor" / "studio-0.17.0.zip"
    destination.parent.mkdir(exist_ok=True)
    temporary = destination.with_suffix(".tmp")
    dist = source / "dist"
    files = {
        path.relative_to(dist).as_posix(): path
        for path in dist.rglob("*")
        if path.is_file() and path.name != "_redirects" and ".vite" not in path.parts
    }
    files["LICENSE-OpenPencil.txt"] = source / "LICENSE"
    files["licenses/html-engine.txt"] = source / "packages/html-engine/wasm/THIRD-PARTY-NOTICES.md"
    for license in (source / "packages/core/assets").glob("*OFL.txt"):
        files["licenses/" + license.name] = license
    for required in ("index.html", "sw.js", "demo.fig", "ridge-notes.fig", "plugins/quickjs.mjs", "plugins/LICENSE.txt", "THIRD-PARTY-NOTICES.md"):
        if required not in files:
            raise ValueError("Studio build is missing " + required)
    with ZipFile(temporary, "w") as archive:
        for name, path in sorted(files.items()):
            archive.writestr(
                ZipInfo(name), path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=8
            )
    temporary.replace(destination)


def rebuild(source):
    env = {
        **os.environ,
        "GIT_LFS_SKIP_SMUDGE": "1",
        "VITE_OPENPENCIL_CLOUD": "off",
        "PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD": "1",
    }

    def run(*command):
        subprocess.run(command, cwd=source, env=env, check=True)

    run(
        "git", "-c", "core.longpaths=true", "-c", "core.autocrlf=false", "clone", "--depth", "1",
        "--branch", "v0.17.0", "https://github.com/open-pencil/open-pencil.git", ".",
    )
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=source, text=True).strip()
    if revision != REVISION:
        raise ValueError("Unexpected upstream revision")
    run("bun", "install", "--frozen-lockfile")
    run(sys.executable, str(ROOT / "registry-builds.py"))
    run("git", "apply", "--ignore-space-change", str(ROOT / "openpencil.patch"))
    addon = source / "src/openpage"
    addon.mkdir()
    for extension in ("*.ts", "*.vue", "*.js"):
        for file in ROOT.glob(extension):
            shutil.copyfile(file, addon / file.name)
    runtime = source / "openpage-runtime"
    shutil.copytree(ROOT / "runtime", runtime, ignore=shutil.ignore_patterns("node_modules"))
    run(shutil.which("npm.cmd") or "npm", "ci", "--prefix", str(runtime))
    run("node", str(runtime / "build.mjs"), str(source / "public/plugins"))
    navigation = source / "packages/fig/src/node-change/export/openpage-navigation.ts"
    shutil.copyfile(ROOT / "nativeNavigation.ts", navigation)
    shutil.copyfile(ROOT.parent / "src/studioTransfer.ts", addon / "studioTransfer.ts")
    shutil.copyfile(ROOT / "ridge-example.mjs", source / "openpage-example.mjs")
    run(
        "bun", "./openpage-example.mjs",
        str(ROOT.parent / "examples/ridge/assets/cover.jpg"), "./public/ridge-notes.fig",
    )
    run("bun", "run", "vite", "build")
    package(source)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="openpage-studio-") as workspace:
        rebuild(Path(workspace))
