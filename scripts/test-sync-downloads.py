#!/usr/bin/env python3
"""Offline fixtures for the Verum release importer. Never publish fixture output."""

import hashlib
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path


spec = importlib.util.spec_from_file_location("sync_downloads", Path(__file__).with_name("sync-downloads.py"))
sync = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync)

TARGETS = (
    "aarch64-apple-darwin", "aarch64-pc-windows-msvc", "aarch64-unknown-linux-gnu",
    "x86_64-apple-darwin", "x86_64-pc-windows-msvc", "x86_64-unknown-linux-gnu",
)
BASE = "https://github.com/verum-lang/verum/releases"
TAG = "v1.2.10"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def write_release(directory, tag=TAG, variant=b""):
    """Create metadata only, for use in a disposable copy without a real receipt."""
    directory.mkdir(parents=True, exist_ok=True)
    assets = []
    rows = []

    def asset(name, raw):
        assets.append({
            "id": len(assets) + 1, "name": name, "state": "uploaded",
            "size": len(raw), "digest": "sha256:" + sha(raw),
            "browser_download_url": f"{BASE}/download/{tag}/{name}",
            "uploader": {"login": "test-fixture"},
        })

    for triple in TARGETS:
        ext = ".zip" if triple.endswith("msvc") else ".tar.gz"
        name = "verum-" + tag + "-" + triple + ext
        payload = b"fixture:" + name.encode() + variant
        asset(name + ".sha256", f"{sha(payload)}  {name}\n".encode())
        asset(name + ".stdlib.json", json.dumps({"archive_sha256": sha(b"stdlib:" + payload)}).encode())
        asset(name + ".host-dependencies.json", json.dumps({"asset": name}).encode())
        asset(name, payload)
        rows.append({
            "triple": triple, "experimental": triple == "aarch64-pc-windows-msvc",
            "bytes": len(payload), "filename": name, "sha256": sha(payload),
            "stdlib_sha256": sha(b"stdlib:" + payload),
        })
    index = {"schema": 1, "tag": tag, "channel": "stable", "downloads": rows}
    metadata = {
        "downloads.json": (json.dumps(index, sort_keys=True, indent=2) + "\n").encode(),
        "SHA256SUMS": "".join(row["sha256"] + "  " + row["filename"] + "\n" for row in rows).encode(),
    }
    for name, raw in metadata.items():
        (directory / name).write_bytes(raw)
        asset(name, raw)
    release = {
        "id": 100, "tag_name": tag, "draft": False, "prerelease": False,
        "html_url": f"{BASE}/tag/{tag}", "published_at": "2025-03-05T06:07:08Z",
        "assets": list(reversed(assets)),
    }
    (directory / "release.json").write_text(json.dumps(release), encoding="utf-8")


class Downloads(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.directory = self.root / "incoming"
        self.snapshot = self.root / sync.SNAPSHOT
        self.snapshot.parent.mkdir(parents=True)
        self.guides = {}
        self.expected_locales = (
            "en", "ru", "uk", "es", "fr", "de", "ja", "zh",
            "pt-br", "ko", "zh-tw", "pl", "it", "tr", "vi", "id",
        )
        for lang in self.expected_locales:
            guide = self.root / "docs" / (lang if lang != "en" else "") / "getting-started/installation.md"
            guide.parent.mkdir(parents=True)
            self.guides[lang] = guide
            header = "title: Test" if lang == "en" else f'canonicalSha256: "{canonical}"'
            text = (f"---\n{header}\n---\n\n# Title\n\n" + sync.section(lang, None)
                    + "## Dev {#quick-install-30-seconds}\n\n[dev](https://github.com/verum-lang/verum/releases/tag/dev)\n"
                    + "\n## Source {#build-from-source}\n")
            guide.write_bytes(text.encode())
            if lang == "en":
                canonical = sha(guide.read_bytes())[:16]
        write_release(self.directory)

    def state(self):
        return [guide.read_bytes() for guide in self.guides.values()] + [
            self.snapshot.read_bytes() if self.snapshot.is_file() else None,
        ]

    def apply(self, tag=TAG, check=False):
        return sync.sync(self.root, self.directory, tag, check)

    def test_absent_then_verified_then_upgrade(self):
        before = self.state()
        sync.sync(self.root, check=True)
        self.assertFalse(self.snapshot.exists())
        with self.assertRaises(ValueError):
            self.apply(check=True)
        self.assertEqual(before, self.state())
        self.apply()
        published = self.state()
        self.assertNotIn(b"uploader", published[-1])
        self.assertEqual(self.apply(check=True), TAG)
        self.apply()
        self.assertEqual(self.state(), published)
        self.assertEqual(set(sync.COPY), set(self.expected_locales))
        self.assertEqual(len(sync.COPY), 16)
        decimal_comma = {"ru", "uk", "de", "es", "fr", "pt-br", "pl", "it", "tr", "vi", "id"}
        for lang, guide in self.guides.items():
            text = guide.read_text(encoding="utf-8")
            self.assertIn("/releases/tag/dev", text)
            self.assertIn(sync.COPY[lang].experimental, text)
            self.assertIn("0,0 MiB" if lang in decimal_comma else "0.0 MiB", text)
            for triple in TARGETS:
                ext = ".zip" if "windows" in triple else ".tar.gz"
                url = f"{BASE}/download/{TAG}/verum-{TAG}-{triple}{ext}"
                self.assertEqual(text.count(url + ")"), 1)
                self.assertEqual(text.count(url + ".sha256)"), 1)
            self.assertEqual(text.count(f"{BASE}/download/{TAG}/"), 14)
            self.assertIn("](#dev-builds-rolling-release)", text)
            if lang != "en":
                self.assertIn(sha(published[0])[:16], text)
        write_release(self.directory, "v1.10.0")
        self.apply("v1.10.0")
        self.assertEqual(sync.sync(self.root, check=True), "v1.10.0")

    def test_reject_rollback_and_replacement(self):
        self.apply()
        before = self.state()
        for tag in ("v1.2.9", TAG):
            write_release(self.directory, tag, b"new")
            with self.assertRaises(ValueError):
                self.apply(tag)
            self.assertEqual(self.state(), before)

    def test_stable_tags_only(self):
        for tag in ("dev", "v01.2.3", "v1.2.3-rc.1", "v1.0.0+custom", "v1.0.0\n", "v1.0.0"):
            with self.subTest(tag=tag), self.assertRaises(ValueError):
                self.apply(tag)

    def test_invalid_manifest(self):
        raw = (self.directory / "downloads.json").read_bytes()
        for patch in ({"bytes": True}, {"bytes": 0}, {"experimental": 0}, {"experimental": True},
                      {"stdlib_sha256": "z" * 64}, {"sha256": "invalid"},
                      {"triple": TARGETS[1]}, {"filename": "../unexpected.zip"}):
            data = json.loads(raw)
            data["downloads"][0].update(patch)
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                sync.downloads(data)
        data = json.loads(raw)
        data["downloads"].pop()
        with self.assertRaises(ValueError):
            sync.downloads(data)
        for patch in ({"channel": "dev"}, {"schema": True}, {"schema": 2}):
            with self.assertRaises(ValueError):
                sync.downloads({**json.loads(raw), **patch})
        with self.assertRaises(ValueError):
            sync.parse(b'{"schema":1,"schema":1}')

    def test_reject_unpublished_or_incomplete_receipts(self):
        data = json.loads((self.directory / "release.json").read_bytes())
        manifest = json.loads((self.directory / "downloads.json").read_bytes())
        files = data["assets"]
        for patch in ({"draft": True}, {"prerelease": True}, {"tag_name": "dev"},
                      {"published_at": None}, {"html_url": "https://example.org/"},
                      {"assets": files[:-1]}, {"assets": files[1:]}, {"assets": files + files[:1]}):
            with self.assertRaises(ValueError):
                sync.receipt(manifest, {**data, **patch})
        for index in (0, 1, 2):  # SHA256SUMS, downloads.json, binary
            for patch in ({"state": "new"}, {"size": 1}, {"digest": None}, {"digest": "sha256:" + "0" * 64},
                          {"browser_download_url": "https://example.org/payload"}):
                changed = list(files)
                changed[index] = {**files[index], **patch}
                with self.subTest(index=index, patch=patch), self.assertRaises(ValueError):
                    sync.receipt(manifest, {**data, "assets": changed})

    def test_full_sidecar_evidence_and_rejections(self):
        data = json.loads((self.directory / "release.json").read_bytes())
        manifest = json.loads((self.directory / "downloads.json").read_bytes())
        files = data["assets"]
        receipt = sync.receipt(manifest, data)
        retained = receipt["release"]["assets"]
        self.assertEqual(len(retained), 26)
        self.assertEqual({item["name"] for item in retained}, {item["name"] for item in files})
        self.assertNotIn(".stdlib.json", sync.section("en", receipt))
        extra = {"id": 500, "name": "verum-extra.zip"}
        with self.assertRaises(ValueError):
            sync.receipt(manifest, {**data, "assets": files + [extra]})
        for index, file in enumerate(files):
            if not file["name"].endswith((".sha256", ".stdlib.json", ".host-dependencies.json")):
                continue
            with self.subTest(missing=file["name"]), self.assertRaises(ValueError):
                sync.receipt(manifest, {**data, "assets": files[:index] + files[index + 1:]})
            for patch in ({"id": 0}, {"id": True}, {"id": files[0]["id"]}, {"size": 0},
                          {"size": True}, {"state": "new"}, {"name": file["name"] + ".bak"},
                          {"browser_download_url": "https://example.org/file"},
                          {"digest": None}, {"digest": "sha256:" + "f" * 63},
                          {"digest": "md5:" + "f" * 64}, {"digest": "sha256:" + "g" * 64}):
                changed = list(files)
                changed[index] = {**file, **patch}
                with self.subTest(name=file["name"], patch=patch), self.assertRaises(ValueError):
                    sync.receipt(manifest, {**data, "assets": changed})

    def test_checksum_upload_must_match_its_archive(self):
        release = json.loads((self.directory / "release.json").read_bytes())
        manifest = json.loads((self.directory / "downloads.json").read_bytes())
        for row in manifest["downloads"]:
            name = row["filename"]
            asset = next(item for item in release["assets"] if item["name"] == name + ".sha256")
            for marker in (" ", "*"):
                for newline in ("\n", "\r\n"):
                    line = f"{row['sha256']} {marker}{name}{newline}".encode()
                    asset.update(size=len(line), digest="sha256:" + sha(line))
                    sync.receipt(manifest, release)
            valid = dict(asset)
            for invalid in (line.replace(name.encode(), name.upper().encode()),
                            b"0" * 64 + line[64:], line + line, line[:-2]):
                asset.update(size=len(invalid), digest="sha256:" + sha(invalid))
                with self.subTest(archive=name), self.assertRaisesRegex(ValueError, "checksum file"):
                    sync.receipt(manifest, release)
            asset.update(valid)

    def test_same_tag_cannot_change_sidecar_digest(self):
        self.apply()
        before = self.state()
        path = self.directory / "release.json"
        release = json.loads(path.read_bytes())
        report = next(file for file in release["assets"] if file["name"].endswith(".stdlib.json"))
        report["digest"] = "sha256:" + sha(b"replaced")
        path.write_text(json.dumps(release), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "refusing replacement"):
            self.apply()
        self.assertEqual(before, self.state())

    def test_modified_local_metadata(self):
        before = self.state()
        for name in ("SHA256SUMS", "downloads.json"):
            write_release(self.directory)
            path = self.directory / name
            path.write_bytes(path.read_bytes() + b"\n")
            with self.assertRaises(ValueError):
                self.apply()
            self.assertEqual(self.state(), before)
        write_release(self.directory)
        self.apply()
        self.snapshot.write_bytes(self.snapshot.read_bytes().replace(b'"bytes": ', b'"bytes": 9', 1))
        with self.assertRaises(ValueError):
            sync.sync(self.root, check=True)

    def test_detect_drift_before_writing_any_page(self):
        for lang, field in (("zh", b"stable-downloads"), ("ru", b"canonicalSha256"),
                            ("en", b"Title"), ("uk", b"quick-install-30-seconds"), ("ja", b"build-from-source"),
                            ("pt-br", b"stable-downloads"), ("ko", b"canonicalSha256"), ("zh-tw", b"quick-install-30-seconds")):
            guide = self.guides[lang]
            original = guide.read_bytes()
            guide.write_bytes(original.replace(field, b"edited", 1))
            before = self.state()
            with self.subTest(lang=lang), self.assertRaises(ValueError):
                sync.sync(self.root, check=True)
            with self.assertRaises(ValueError):
                self.apply()
            self.assertEqual(self.state(), before)
            guide.write_bytes(original)
        self.apply()
        self.snapshot.unlink()
        with self.assertRaises(ValueError):
            sync.sync(self.root, check=True)


if __name__ == "__main__":
    unittest.main()
