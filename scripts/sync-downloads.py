#!/usr/bin/env python3
"""Verify and project a published stable Verum release into the installation guides offline."""

import argparse
import hashlib
import json
import re
from datetime import datetime
from pathlib import Path
from typing import NamedTuple


ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = Path("src/data/verum-release.json")
RELEASES = "https://github.com/verum-lang/verum/releases"
NUMBER = r"(0|[1-9][0-9]*)"
TAG = re.compile(rf"v{NUMBER}\.{NUMBER}\.{NUMBER}")
HOSTS = {
    "x86_64-unknown-linux-gnu": "Linux x86-64",
    "aarch64-unknown-linux-gnu": "Linux ARM64",
    "aarch64-apple-darwin": "macOS Apple Silicon",
    "x86_64-apple-darwin": "macOS Intel",
    "x86_64-pc-windows-msvc": "Windows x64",
    "aarch64-pc-windows-msvc": "Windows ARM64",
}
EXPERIMENTAL = {"aarch64-pc-windows-msvc"}


class Copy(NamedTuple):
    heading: str
    pending: str
    verify: str
    guide: str
    experimental: str


COPY = {
    "en": Copy(
        "Stable downloads",
        "No verified stable download is listed here yet. "
        "Try a [dev build](#quick-install-30-seconds) or [build from source](#build-from-source).",
        "Before extracting the archive, compare its SHA-256 with [SHA256SUMS]({sums}).",
        "Download the archive and its SHA-256 file, then [verify and extract the archive](#dev-builds-rolling-release).",
        "experimental",
    ),
    "ru": Copy(
        "Стабильная версия",
        "Проверенных архивов стабильной версии на этой странице пока нет. "
        "Можно установить [сборку dev](#quick-install-30-seconds) или [собрать Verum из исходников](#build-from-source).",
        "Перед распаковкой сверьте SHA-256 архива со значением в [SHA256SUMS]({sums}).",
        "Скачайте архив и его файл SHA-256, затем [проверьте и распакуйте архив](#dev-builds-rolling-release).",
        "экспериментальная поддержка",
    ),
    "uk": Copy(
        "Стабільна версія",
        "Перевірених архівів стабільної версії на цій сторінці поки немає. "
        "Можна встановити [збірку dev](#quick-install-30-seconds) або [зібрати Verum із вихідного коду](#build-from-source).",
        "Перед розпакуванням звірте SHA-256 архіву зі значенням у [SHA256SUMS]({sums}).",
        "Завантажте архів і його файл SHA-256, потім [перевірте й розпакуйте архів](#dev-builds-rolling-release).",
        "експериментальна підтримка",
    ),
    "de": Copy(
        "Stabile Version",
        "Hier ist noch kein geprüftes Archiv einer stabilen Version verfügbar. "
        "Sie können einen [Dev-Build installieren](#quick-install-30-seconds) oder "
        "[Verum aus dem Quellcode kompilieren](#build-from-source).",
        "Vergleichen Sie vor dem Entpacken den SHA-256-Wert des Archivs mit dem Eintrag in [SHA256SUMS]({sums}).",
        "Laden Sie Archiv und SHA-256-Datei herunter und [prüfen und entpacken Sie das Archiv](#dev-builds-rolling-release).",
        "experimentell",
    ),
    "es": Copy(
        "Versión estable",
        "Todavía no hay descargas verificadas de una versión estable en esta página. "
        "Puedes instalar una [compilación dev](#quick-install-30-seconds) o [compilar desde el código fuente](#build-from-source).",
        "Antes de extraer el archivo, compara su SHA-256 con el valor indicado en [SHA256SUMS]({sums}).",
        "Descarga el paquete y el archivo SHA-256. [Verifica y extrae el paquete](#dev-builds-rolling-release).",
        "experimental",
    ),
    "fr": Copy(
        "Version stable",
        "Cette page ne propose pas encore d’archive vérifiée d’une version stable. "
        "Vous pouvez installer une [version dev](#quick-install-30-seconds) ou [compiler Verum à partir des sources](#build-from-source).",
        "Avant de décompresser l’archive, comparez son empreinte SHA-256 à celle indiquée dans [SHA256SUMS]({sums}).",
        "Téléchargez l’archive et son fichier SHA-256, puis [vérifiez et décompressez l’archive](#dev-builds-rolling-release).",
        "prise en charge expérimentale",
    ),
    "ja": Copy(
        "安定版のダウンロード",
        "このページには、確認済みの安定版アーカイブはまだありません。"
        "[開発版をインストールする](#quick-install-30-seconds)か、[ソースからビルド](#build-from-source)してください。",
        "展開する前に、アーカイブの SHA-256 が [SHA256SUMS]({sums}) の値と一致することを確認してください。",
        "アーカイブと SHA-256 ファイルをダウンロードし、[アーカイブを検証して展開](#dev-builds-rolling-release)してください。",
        "実験的サポート",
    ),
    "zh": Copy(
        "下载稳定版",
        "本页暂未提供经过核验的稳定版压缩包。你可以[安装开发版](#quick-install-30-seconds)或[从源码构建](#build-from-source)。",
        "解压前，请核对压缩包的 SHA-256 是否与 [SHA256SUMS]({sums}) 中的值一致。",
        "请下载压缩包及其 SHA-256 文件，然后[校验并解压](#dev-builds-rolling-release)。",
        "实验性支持",
    ),
    "pt-br": Copy(
        "Downloads estáveis",
        "Ainda não há downloads verificados de uma versão estável listados aqui. "
        "Experimente uma [compilação dev](#quick-install-30-seconds) ou [compile a partir do código-fonte](#build-from-source).",
        "Antes de extrair o arquivo, compare seu SHA-256 com [SHA256SUMS]({sums}).",
        "Baixe o arquivo e o respectivo arquivo SHA-256 e, em seguida, [verifique e extraia o arquivo](#dev-builds-rolling-release).",
        "experimental",
    ),
    "ko": Copy(
        "안정 버전 다운로드",
        "이 페이지에는 아직 검증된 안정 버전 다운로드가 없습니다. "
        "[개발 빌드](#quick-install-30-seconds)를 사용하거나 [소스에서 빌드](#build-from-source)하세요.",
        "아카이브를 압축 해제하기 전에 SHA-256 값을 [SHA256SUMS]({sums})와 비교하세요.",
        "아카이브와 해당 SHA-256 파일을 다운로드한 뒤 [아카이브를 검증하고 압축을 해제](#dev-builds-rolling-release)하세요.",
        "실험적 지원",
    ),
    "zh-tw": Copy(
        "穩定版下載",
        "本頁尚未列出經過驗證的穩定版下載。你可以試用[開發版建置](#quick-install-30-seconds)或[從原始碼建置](#build-from-source)。",
        "解壓縮前，請將壓縮檔的 SHA-256 與 [SHA256SUMS]({sums}) 中的雜湊值核對。",
        "請下載壓縮檔及其 SHA-256 檔案，然後[驗證並解壓縮檔案](#dev-builds-rolling-release)。",
        "實驗性支援",
    ),
    "pl": Copy(
        "Wersja stabilna",
        "Na tej stronie nie ma jeszcze zweryfikowanych archiwów wersji stabilnej. "
        "Możesz zainstalować [kompilację dev](#quick-install-30-seconds) lub [zbudować Verum ze źródeł](#build-from-source).",
        "Przed rozpakowaniem archiwum porównaj jego sumę SHA-256 z wpisem w [SHA256SUMS]({sums}).",
        "Pobierz archiwum i jego plik SHA-256, a następnie [zweryfikuj i rozpakuj archiwum](#dev-builds-rolling-release).",
        "wsparcie eksperymentalne",
    ),
    "it": Copy(
        "Download stabili",
        "Su questa pagina non è ancora elencato alcun download verificato di una versione stabile. "
        "Puoi provare una [build dev](#quick-install-30-seconds) oppure [compilare dai sorgenti](#build-from-source).",
        "Prima di estrarre l’archivio, confronta il suo SHA-256 con [SHA256SUMS]({sums}).",
        "Scarica l’archivio e il relativo file SHA-256, quindi [verifica ed estrai l’archivio](#dev-builds-rolling-release).",
        "sperimentale",
    ),
    "tr": Copy(
        "Kararlı sürümler",
        "Bu sayfada henüz doğrulanmış bir kararlı sürüm arşivi listelenmemektedir. "
        "Bir [dev derlemesini](#quick-install-30-seconds) deneyebilir veya [kaynak koddan derleyebilirsiniz](#build-from-source).",
        "Arşivi çıkarmadan önce SHA-256 değerini [SHA256SUMS]({sums}) ile karşılaştırın.",
        "Arşivi ve SHA-256 dosyasını indirin, ardından [arşivi doğrulayıp çıkarın](#dev-builds-rolling-release).",
        "deneysel",
    ),
    "vi": Copy(
        "Bản tải xuống ổn định",
        "Trang này hiện chưa có bản tải xuống ổn định nào được xác minh. "
        "Hãy thử [bản dựng dev](#quick-install-30-seconds) hoặc [biên dịch từ mã nguồn](#build-from-source).",
        "Trước khi giải nén tệp lưu trữ, hãy đối chiếu mã SHA-256 của tệp với [SHA256SUMS]({sums}).",
        "Tải xuống tệp lưu trữ cùng tệp SHA-256 tương ứng, sau đó [xác minh và giải nén tệp lưu trữ](#dev-builds-rolling-release).",
        "thử nghiệm",
    ),
    "id": Copy(
        "Unduhan stabil",
        "Belum ada unduhan versi stabil terverifikasi yang tercantum di sini. "
        "Coba [build dev](#quick-install-30-seconds) atau [bangun dari kode sumber](#build-from-source).",
        "Sebelum mengekstrak arsip, bandingkan SHA-256 arsip dengan [SHA256SUMS]({sums}).",
        "Unduh arsip beserta berkas SHA-256-nya, lalu [verifikasi dan ekstrak arsip](#dev-builds-rolling-release).",
        "eksperimental",
    ),
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def version(tag):
    match = TAG.fullmatch(tag) if isinstance(tag, str) else None
    require(match, f"expected a stable vX.Y.Z tag, got {tag!r}")
    return tuple(map(int, match.groups()))


def parse(data):
    def unique(pairs):
        obj = dict(pairs)
        require(len(obj) == len(pairs), "duplicate JSON key")
        return obj
    return json.loads(data.decode("utf-8"), object_pairs_hook=unique)


def encode(data):
    # The exact format published by Verum's check_release_assets.py.
    return (json.dumps(data, indent=2, sort_keys=True) + "\n").encode()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def positive(value):
    return type(value) is int and value > 0


def downloads(manifest):
    require(isinstance(manifest, dict) and set(manifest) == {"schema", "tag", "channel", "downloads"}
            and type(manifest["schema"]) is int and manifest["schema"] == 1
            and manifest["channel"] == "stable", "expected stable downloads.json schema 1")
    tag = manifest["tag"]
    version(tag)
    rows = manifest["downloads"]
    require(isinstance(rows, list) and len(rows) == len(HOSTS), "expected all six hosts")
    result = {}
    for triple, row in zip(sorted(HOSTS), rows):
        suffix = "zip" if "windows" in triple else "tar.gz"
        name = f"verum-{tag}-{triple}.{suffix}"
        require(isinstance(row, dict) and set(row) == {
            "triple", "experimental", "filename", "bytes", "sha256", "stdlib_sha256",
        } and row["triple"] == triple and row["experimental"] is (triple in EXPERIMENTAL)
            and row["filename"] == name and positive(row["bytes"])
            and all(isinstance(row[key], str) and re.fullmatch("[a-f0-9]{64}", row[key])
                    for key in ("sha256", "stdlib_sha256")), f"invalid manifest entry for {triple}")
        result[triple] = row
    return result


def sums(rows):
    return "".join(f"{row['sha256']}  {row['filename']}\n" for row in rows.values()).encode()


def checksum_metadata(row):
    """GitHub's upload digest must identify a checksum line for this exact archive."""
    # check_release_assets.py accepts both GNU file markers and normalizes CRLF.
    for marker in (" ", "*"):
        for ending in ("\n", "\r\n"):
            data = f"{row['sha256']} {marker}{row['filename']}{ending}".encode()
            yield len(data), f"sha256:{digest(data)}"


def receipt(manifest, release):
    """Check the GitHub REST response. Retain public metadata for the complete release."""
    rows = downloads(manifest)
    tag = manifest["tag"]
    require(isinstance(release, dict) and positive(release.get("id"))
            and release.get("tag_name") == tag
            and release.get("html_url") == f"{RELEASES}/tag/{tag}"
            and release.get("draft") is False and release.get("prerelease") is False
            and isinstance(release.get("published_at"), str)
            and isinstance(release.get("assets"), list), f"expected published Verum release {tag}")
    datetime.strptime(release["published_at"], "%Y-%m-%dT%H:%M:%SZ")
    expected = {row["filename"]: (row["bytes"], row["sha256"]) for row in rows.values()}
    checksums = {row["filename"] + ".sha256": row for row in rows.values()}
    sidecars = {name + suffix for name in expected
                for suffix in (".sha256", ".stdlib.json", ".host-dependencies.json")}
    for name, data in (("downloads.json", encode(manifest)), ("SHA256SUMS", sums(rows))):
        expected[name] = len(data), digest(data)

    required = expected.keys() | sidecars
    evidence = {}
    ids = set()
    for asset in release["assets"]:
        require(isinstance(asset, dict) and positive(asset.get("id"))
                and isinstance(asset.get("name"), str), "invalid GitHub asset")
        name = asset["name"]
        require(name not in evidence and asset["id"] not in ids, f"duplicate GitHub asset {name}")
        ids.add(asset["id"])
        require(name in required, f"unexpected GitHub asset {name}")
        require(asset.get("state") == "uploaded" and positive(asset.get("size"))
                and isinstance(asset.get("digest"), str) and re.fullmatch(r"sha256:[a-f0-9]{64}", asset["digest"])
                and asset.get("browser_download_url") == f"{RELEASES}/download/{tag}/{name}",
                f"invalid published metadata for {name}")
        if name in expected:
            size, sha = expected[name]
            require(asset["size"] == size and asset["digest"] == f"sha256:{sha}",
                    f"GitHub asset does not match {name}")
        if name in checksums:
            require((asset["size"], asset["digest"]) in checksum_metadata(checksums[name]),
                    f"checksum file does not match {name}")
        evidence[name] = {key: asset[key] for key in (
            "id", "name", "state", "size", "digest", "browser_download_url",
        )}
    require(evidence.keys() == required, f"missing GitHub assets {sorted(required - evidence.keys())}")
    public = {key: release[key] for key in ("id", "tag_name", "html_url", "draft", "prerelease", "published_at")}
    public["assets"] = [evidence[name] for name in sorted(evidence)]
    return {"manifest": manifest, "release": public}


def import_release(directory, tag):
    version(tag)
    raw = (directory / "downloads.json").read_bytes()
    manifest = parse(raw)
    rows = downloads(manifest)
    require(manifest["tag"] == tag and raw == encode(manifest), f"expected canonical downloads.json for {tag}")
    require((directory / "SHA256SUMS").read_bytes() == sums(rows), f"SHA256SUMS mismatch for {tag}")
    return receipt(manifest, parse((directory / "release.json").read_bytes()))


def current_release(root):
    path = root / SNAPSHOT
    if not path.exists():
        return None
    raw = path.read_bytes()
    data = parse(raw)
    require(isinstance(data, dict), f"invalid {SNAPSHOT}")
    checked = receipt(data.get("manifest"), data.get("release"))
    require(raw == encode(checked), f"unexpected data in {SNAPSHOT}")
    return checked


def section(lang, snapshot):
    copy = COPY[lang]
    heading = f"## {copy.heading} {{#stable-downloads}}\n\n"
    if snapshot is None:
        return heading + copy.pending + "\n\n"
    manifest = snapshot["manifest"]
    rows = downloads(manifest)
    tag = manifest["tag"]
    base = f"{RELEASES}/download/{tag}"
    items = []
    for triple, label in HOSTS.items():
        row = rows[triple]
        size = f"{row['bytes'] / (1024 * 1024):.1f}"
        if lang in ("ru", "uk", "de", "es", "fr", "pt-br", "pl", "it", "tr", "vi", "id"):
            size = size.replace(".", ",")
        note = f" · {copy.experimental}" if row["experimental"] else ""
        url = f"{base}/{row['filename']}"
        items.append(f"- [{label}]({url}) · {size} MiB{note} · [SHA-256 ({label})]({url}.sha256)")
    verify = copy.verify.format(sums=f"{base}/SHA256SUMS")
    return (heading + f"[Verum {tag}]({RELEASES}/tag/{tag}) · [downloads.json]({base}/downloads.json)\n\n"
            + copy.guide + "\n\n" + "\n".join(items) + "\n\n" + verify + "\n\n")


def pages(root, old, new):
    """Verify every page before editing any. Never bless stale translations on a version bump."""
    changes = {}
    for lang in COPY:  # English first, then translations of that exact source.
        path = root / "docs" / ("" if lang == "en" else lang) / "getting-started/installation.md"
        original = path.read_bytes()
        text = original.decode("utf-8")
        before = section(lang, old)
        require(text.count("{#stable-downloads}") == 1 and text.count("{#quick-install-30-seconds}") == 1
                and re.search("^" + re.escape(before) + r"## [^\n]+ \{#quick-install-30-seconds\}$",
                              text, re.MULTILINE), f"{path}: stale or edited downloads section")
        updated = text.replace(before, section(lang, new), 1)
        if lang == "en":
            old_hash = digest(original)[:16]
            new_hash = digest(updated.encode())[:16]
        else:
            field = f'canonicalSha256: "{old_hash}"'
            require(text.split("\n---\n", 1)[0].splitlines().count(field) == 1,
                    f"{path}: stale translation, expected {field}")
            updated = updated.replace(field, f'canonicalSha256: "{new_hash}"', 1)
        if updated != text:
            changes[path] = updated.encode()
    return changes


def sync(root, directory=None, tag=None, check=False):
    old = current_release(root)
    require((directory is not None) == (tag is not None), "use --from-dir and --tag together")
    require(check or directory is not None, "use --check or supply a local release directory and tag")
    new = old
    if directory is not None:
        new = import_release(directory, tag)
        if old is not None:
            previous = old["manifest"]["tag"]
            require(tag == previous or version(tag) > version(previous), f"refusing rollback from {previous}")
            require(tag != previous or old == new, f"refusing replacement of {tag}")
    changes = pages(root, old, new)
    if old != new:
        changes[root / SNAPSHOT] = encode(new)
    require(not check or not changes, "local release has not been synced")
    for path, data in changes.items():
        path.write_bytes(data)
    return new["manifest"]["tag"] if new else "no stable release listed"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify projection without writing")
    parser.add_argument("--from-dir", type=Path, help="directory containing downloads.json, SHA256SUMS and release.json")
    parser.add_argument("--tag", help="expected stable release tag vX.Y.Z")
    args = parser.parse_args()
    try:
        status = sync(ROOT, args.from_dir, args.tag, args.check)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(f"Installation guides ({len(COPY)} locales): {status}")


if __name__ == "__main__":
    main()
