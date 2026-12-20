"""Private, offline preflight of the 2027 kit. No network, accounts or DB writes."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import unicodedata
import uuid
import zipfile

from PIL import Image

MAX_FILE = 8 * 1024 * 1024
SUFFIX = {"L05": " - atualizado", "L13": " - Facebook", "L28": " - Central"}


def clean(value):
    text = unicodedata.normalize("NFC", (value or "").strip())
    match = re.fullmatch(r"\[.*?\]\(mailto:([^)]+)\)", text, re.I)
    text = match[1] if match else re.sub("^mailto:", "", text, flags=re.I)
    return text.strip() if text not in ("", "—") else None


def sha(data):
    return hashlib.sha256(data).hexdigest()


def inspect_entries(archive):
    files = {}
    size = 0
    for info in archive.infolist():
        name = unicodedata.normalize("NFC", info.filename)
        path = PurePosixPath(name)
        size += info.file_size
        if (path.is_absolute() or "\\" in name or ":" in name or ".." in path.parts
                or stat.S_ISLNK(info.external_attr >> 16) or name.casefold() in files
                or info.file_size > MAX_FILE or size > 64 * 1024 * 1024):
            raise ValueError("Entrada insegura, grande demais ou duplicada no ZIP")
        files[name.casefold()] = info
    return files


def portrait(archive, files, item, root):
    ref = item["ref"]
    if ref in {"L20", "L27"}:
        return {"status": "bloqueado"}
    name = clean(item["nome"])
    photo = item["foto"]
    if not name or not photo["arquivo"]:
        return {"status": "pendente"}
    expected = "retratos/" + name + SUFFIX.get(ref, "") + ".webp"
    info = files.get(expected.casefold())
    if (not info or clean(photo["arquivo"]) != expected
            or clean(info.filename) != expected or "/" in name):
        return {"status": "conferir nome"}
    try:
        data = archive.read(info)
        if sha(data) != photo["sha256"]:
            return {"status": "hash divergente"}
        dim = 1254 if ref == "L05" else 1080
        with Image.open(io.BytesIO(data), formats=["WEBP"]) as image:
            if (image.size != (dim, dim) or image.n_frames != 1
                    or image.size != (photo["largura"], photo["altura"])):
                return {"status": "formato ou tamanho divergente"}
            image.load()
            folder = root / str(uuid.uuid4())
            folder.mkdir(mode=0o700)
            variants = {}
            for key, side in [("thumb", 160), ("detail", 640)]:
                copy = image.convert("RGB")
                copy.thumbnail((side, side), Image.Resampling.LANCZOS)
                target = folder / (key + ".webp")
                copy.save(target, format="WEBP", quality=90)
                variants[key] = sha(target.read_bytes())
            return {"status": "candidata", "sha256": sha(data), "folder": folder.name,
                    "variants": variants, "size": dim}
    except (OSError, ValueError, KeyError, zipfile.BadZipFile, Image.DecompressionBombError):
        return {"status": "falha de leitura"}


def prepare(kit, prompt, root):
    os.umask(0o077)
    root = root.resolve()
    if any(p.name in ("public", "src", "dist", ".git") or
           ((p / ".git").exists() and "artifacts.local" not in root.relative_to(p).parts)
           for p in [root, *root.parents]):
        raise ValueError("Use um novo diretório privado fora do Git ou em artifacts.local")
    with zipfile.ZipFile(kit) as archive:
        files = inspect_entries(archive)
        doc = json.loads(archive.read(files["conferencia.json"]))
        if (str(doc["edicao_alvo"]) != "2027" or
                archive.read(files[prompt.name.casefold()]) != prompt.read_bytes()):
            raise ValueError("Revisar edição ou documento")
        table = [[clean(x) for x in line.split("|")[1:5]]
                 for line in prompt.read_text(encoding="utf8").splitlines()
                 if re.match(r"^\| L\d\d \|", line)][-33:]
        rows = doc["linhas"]
        if len(rows) != 33 or len(table) != 33:
            raise ValueError("Quantidade de linhas divergente")
        for i, (row, source) in enumerate(zip(rows, table), start=1):
            triple = [clean(row[k]) for k in ("ref", "cargo_ou_comissao", "nome", "email")]
            if source != triple or triple[0] != f"L{i:02d}":
                raise ValueError(f"Revisar conteúdo ou ordem na posição {i}")
        root.mkdir(mode=0o700, parents=True, exist_ok=False)
        result = []
        for row, (ref, title, name, email) in zip(rows, table):
            key = sha(("indumoveis/organizacao/" + (name or title).casefold()).encode())
            entry = dict(ref=ref, key=key, name=name, email=email, title=title,
                         kind=row["tipo"], match=row["comparacao_catalogo"],
                         candidate=row["rotulo_catalogo_para_conferir"],
                         photo=portrait(archive, files, row, root))
            entry["hash"] = sha(json.dumps([title, name, email, entry["kind"],
                                             entry["candidate"]], ensure_ascii=False).encode())
            result.append(entry)
        counts = dict(rows=len(result), people=sum(bool(r["name"]) for r in result),
                      email=len({r["email"].casefold() for r in result if r["email"]}),
                      photos=sum(r["photo"]["status"] == "candidata" for r in result))
        manifest = dict(year=2027, version=doc["leitura_preliminar"],
                        source=sha(prompt.read_bytes()), rows=result)
        (root / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
        return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kit", type=Path)
    parser.add_argument("prompt", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    print(prepare(args.kit, args.prompt, args.output))
