---
sidebar_position: 9
title: cog
description: "Cog bildirimleri (verum.toml), derlenmiş .vbca arşivi incelemesi, Ed25519 imza zarfları ve PubGrub bağımlılık çözümlemesi için Verum kütüphane API'leri."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core.cog.{manifest,sign,resolve} genelinde geçmektedir (bildirim ayrıştırma ve TOML gidiş-dönüşleri, Ed25519 imzalama/doğrulama ve CogSignature erişicileri ile Dependency içeren PubGrub VersionRange/Term/PartialSolution cebiri). Yorumlayıcıda tam .vbca read_header çözümü ve eşzamansız resolve() döngüsü ayrıca izlenmeye devam etmektedir ve bu kütüphane API'leri konak CLI'ın Rust uygulamalarından ayrı kalmaktadır."
locale: "tr"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/tr/docs/stdlib/cog"
---

# `core.cog` — Cog araçları alt sistemi {#core-cog-cog-tooling-subsystem}

**Katman:** Ring 4 (`language-services`) · **Bağlama:** `mount core.cog.*;` veya alt modül başına `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog`; cog bildirimlerini ayrıştırmak ve biçimlendirmek, derlenmiş `.vbca` bayt kodu arşivlerini incelemek, bildirimler ve kaynak arşivleri üzerinde Ed25519 imza zarfları oluşturup doğrulamak ve PubGrub tarzı bir bağımlılık çözücüsü çalıştırmak için saf Verum kütüphane API'leri sunar.

Konak paket CLI'ı [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli) içindeki Rust uygulamalarını kullanır ve kaynak tarball'larını [paket iş akışı](../tooling/cog-packages.md) üzerinden yayımlar. Bu kütüphane API'lerinin bağımsız şemaları ve entegrasyon sınırları vardır; varlıkları, bir CLI komutunun veya kayıt defteri hizmetinin bunları doğrudan çağırdığı anlamına gelmez.

## Bir cog API'si seçme {#choosing-a-cog-api}

| Gereksinim | Kullanılacak | Modül |
| --- | --- | --- |
| Saf Verum içinde `verum.toml` `[cog]` bildirimlerini ayrıştırma, doğrulama ve biçimlendirme | `CogManifest`, `parse_text`, `format_text`, `is_valid_cog_name` | `core.cog.manifest` |
| Derlenmiş `.vbca` arşiv başlıklarını, modül tablolarını ve bağımlılık çizgelerini inceleme | `ArchiveHeader`, `ModuleEntry`, `.vbca` okuyucuları | `core.cog.archive` |
| Bildirim ve kaynak arşivi SHA-256 özetleri üzerinde Ed25519 zarflarını imzalama veya doğrulama | `CogSignature`, imzalama ve doğrulama yardımcıları | `core.cog.sign` |
| PubGrub aralık cebiri ve çakışma açıklamalarıyla sürüm kısıtlarını çözme | `VersionRange`, `Term`, `PartialSolution`, `Dependency` | `core.cog.resolve` |
| Komut satırından paketleri derleme, test etme ve yayımlama | Konak `verum` CLI ([paket iş akışı](../tooling/cog-packages.md)) | Konak araç zinciri (`verum_cli`) |

## Hızlı başlangıç {#quick-start}

```verum
mount core.cog.manifest.{parse_text, format_text, is_valid_cog_name};

fn inspect_manifest(source: &Text) -> Result<Text, core.cog.manifest.ManifestError> {
    let manifest = parse_text(source)?;
    assert(is_valid_cog_name(&manifest.cog.name));
    format_text(&manifest)
}

fn main() {
    let toml = "[cog]\nname = \"demo_service\"\nversion = \"1.2.3\"\n";
    let rendered = inspect_manifest(&toml).unwrap();
    assert(rendered.contains(&"demo_service"));
    print("cog manifest round-trip ok\n");
}
```

## Modül düzeni {#module-layout}

| Alt modül | Amaç |
| --- | --- |
| `core.cog` (`mod.vr`) | `manifest`, `archive`, `sign` ve `resolve` modüllerinin düz yeniden dışa aktarmaları |
| `core.cog.manifest` | `CogManifest` TOML/`ConfigValue` ayrıştırıcısı, doğrulayıcısı ve biçimlendiricisi |
| `core.cog.archive` | `.vbca` başlığı, modül dizini, yük ve bağımlılık çizgesi incelemesi |
| `core.cog.sign` | Bildirim ve kaynak arşivinin SHA-256 özetleri üzerinde Ed25519 imza zarfları |
| `core.cog.resolve` | PubGrub bağımlılık çözücüsü, sürüm aralığı küme cebiri ve çakışma açıklamaları |

## Bildirim {#manifest}

Kimlik tablosu `[cog]` (değil `[package]`) şeklindedir ve bağımlılıklar paket adından `DependencySpec` türüne eşlemlerdir. Üst düzeyde `build`, `publish` veya `workspace` alanı yoktur.

```verum
public type CogName is Text { is_valid_cog_name(&self) };

public type LanguageProfile is Application | Systems | Research;

public type GitRevision is Branch(Text) | Tag(Text) | Commit(Text) | Default;

public type DependencySource is
    | Registry { public registry_url: Maybe<Text> }
    | Path     { public rel_path: Text }
    | Git      { public url: Text, public revision: GitRevision }
    | Workspace;

public type DependencySpec is {
    public constraint:       Maybe<SemVerConstraint>,
    public source:           DependencySource,
    public features:         List<Text>,
    public optional:         Bool,
    public default_features: Bool,
};

public type LanguageConfig is { public profile: LanguageProfile };

public type CogIdentity is {
    public name:          CogName,
    public version:       SemVer,
    public authors:       List<Text>,
    public description:   Maybe<Text>,
    public license:       Maybe<Text>,
    public repository:    Maybe<Text>,
    public homepage:      Maybe<Text>,
    public documentation: Maybe<Text>,
    public keywords:      List<Text>,
    public categories:    List<Text>,
    public edition:       Text,
};

public type CogManifest is {
    public cog:                CogIdentity,
    public language:           LanguageConfig,
    public dependencies:       Map<Text, DependencySpec>,
    public dev_dependencies:   Map<Text, DependencySpec>,
    public build_dependencies: Map<Text, DependencySpec>,
    public features:           Map<Text, List<Text>>,
    public default_features:   List<Text>,
    public meta:               ConfigValue,
};
```

### Bildirim işlevleri ve hataları {#manifest-functions-and-errors}

| İşlev | İmza | Davranış |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | TOML metnini `core.configuration.toml` üzerinden ayrıştırır ve `parse_value` işlevine devreder |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | Mevcut bir `ConfigValue` tablosunu `CogManifest` içine çözer |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | `CogManifest` değerini okunaklı biçimlendirilmiş TOML olarak yazar (yorumlar korunmaz) |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | `CogManifest` değerini `ConfigValue` olarak serileştirir (kurallı kayıt defteri belirtimleri için kısa dizgi biçimini kullanır) |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$` desenini açıkça denetler (`parse_text` bunu otomatik çalıştırmaz) |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | `"application"`, `"systems"` veya `"research"` döndürür |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | Bir profil etiketini ayrıştırır (`parse_value`, eksik veya bilinmeyen etiketleri varsayılan olarak `LanguageProfile.Application` yapar) |

| `ManifestError` varyantı | Tetikleyici |
| --- | --- |
| `InvalidToml(Text)` | TOML sözdizimi veya serileştirme hatası |
| `MissingField(Text)` | Gerekli tablo veya alan eksik (`cog`, `cog.name`, `cog.version`) |
| `TypeMismatch { public field, public expected, public found }` | Değerin `ConfigValue` türü yanlış (`ManifestError` `Display` ve `Debug` uygular) |
| `InvalidName(Text)` | Hatalı biçimlendirilmiş cog adı |
| `InvalidVersion(Text)` | `cog.version` üzerinde `SemVer.parse` başarısızlığı |
| `InvalidConstraint(Text)` | Bir bağımlılıkta geçersiz `SemVerConstraint` |
| `InvalidLanguageProfile(Text)` | Geçersiz dil profili |
| `InvalidDependencySource(Text)` | Hatalı biçimlendirilmiş bağımlılık kaynağı |
| `InvalidLicense(Text)` | Geçersiz SPDX lisans ifadesi |

Ayrıştırma anlambilimi üzerine notlar:

- `default_features`, `[features]` içindeki `"default"` anahtarından çıkarılır.
- Tablo biçimli bağımlılık belirtimlerinde kaynak önceliği `path` > `git` (`branch` > `tag` > `rev` > `Default`) > `workspace = true` > `registry` şeklindedir.
- Kütüphane `[dev-dependencies]` ve `[build-dependencies]` tablolarını (tireli) okur; [konak CLI bildirimi](../reference/verum-toml.md#dependencies-devdependencies-builddependencies) ise alt çizgi kullanır ve bağımlılık başına kayıt defteri/çalışma alanı alanlarını reddeder. Araçlar arasında köprü kurarken bunları ayrı şemalar olarak ele alın.

Kaynak: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Arşiv biçimi (`.vbca`, `core.cog.archive`) {#archive-format-vbca-core-cog-archive}

Bir VBCA v1.0 arşivi 32 baytlık little-endian bir başlık, saklanan modül yükleri ve sondaki bir modül dizininden oluşur. Her dizin girdisi 32 bitlik UTF-8 ad uzunluğu ve ad baytları, üç adet 64 bitlik işaretsiz alan (yük ofseti, saklanan boyut, içerik özeti — ilk 8 BLAKE3 özet baytının little-endian `UInt64` olarak yorumlanması) ve 32 bitlik bir bağımlılık sayısının ardından gelen 32 bitlik modül dizinlerini saklar. Eski v1.0 yazıcıları `index_size` değerini `0` bırakmıştır; bu durumda dizin EOF'a kadar uzanır.

### Sabitler ve bayraklar {#constants-and-flags}

| Sabit | Değer | Anlam |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | Desteklenen ana biçim sürümü |
| `ARCHIVE_VERSION_MINOR` | `0` | Desteklenen ikincil biçim sürümü |
| `ARCHIVE_HEADER_SIZE` | `32` | Bayt cinsinden sabit başlık boyutu |
| `FLAG_IS_STDLIB` | `0x01` | Standart kütüphane arşivi |
| `FLAG_COMPRESSED` | `0x02` | Yükler sıkıştırma çerçevelemesi taşır |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | Hata ayıklama üst verileri dahil |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | Kaynak haritası dahil |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | Kayıt alan adları soyulmuş |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | Toplam varyant adları soyulmuş |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | Kısıtlar soyulmuş |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | Protokol ayrıntıları soyulmuş |

### Türler ve hata varyantları {#types-and-error-variants}

| Tür | Alanlar / Yöntemler |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`, `public version_major: Int { >= 0, <= 65535 }`, `public version_minor: Int { >= 0, <= 65535 }`, `public flags: Int { >= 0, <= 4294967295 }`, `public module_count: Int { >= 0 }`, `public index_offset: Int { >= 0 }`, `public index_size: Int { >= 0 }` (`Debug`, `Eq`, `Clone`) |
| `ModuleEntry` | `public name: Text`, `public data_offset: Int { >= 0 }`, `public data_size: Int { >= 0 }`, `public content_hash: UInt64`, `public dependencies: List<Int>` (`Debug`, `Eq`, `Clone`) |
| `CogArchive` | `header(&self) -> &ArchiveHeader`, `sha256(&self) -> &Text` (tüm arşivin 64 karakterlik küçük harf onaltılık SHA-256 özeti) (`Debug`, `Clone`) |
| `ArchiveError` | `InvalidMagic { public expected, public found }`, `UnsupportedVersion { public major, public minor }`, `TruncatedHeader { public expected, public found }`, `TruncatedIndex { public offset, public size, public total }`, `TruncatedModule { public module, public offset, public size, public total }`, `InvalidIndexEncoding(Text)`, `IoFailure(StreamError)` (`Display`, `Debug`, `io_error_kind(&self) -> Maybe<IoErrorKind>` yöntemi) |

### Arşiv işlevleri {#archive-functions}

| İşlev | İmza | Davranış |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | Ucuz yalnızca başlık doğrulaması (sihirli baytlar, sürüm, modül sayısı üst sınırı) |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | Tam dizini doğrular (UTF-8, yinelenen adlar, bağımlılık sınırları, yük sınırları), saklanan yükleri kopyalar, arşiv SHA-256'sını hesaplar |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | Dosyayı `core.io.file.read_async` ile eşzamansız okur ve çözer; G/Ç hataları `ArchiveError.IoFailure` içinde ortaya çıkar |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | Tam nitelikli modül adına göre doğrusal arama |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | Saklanan yük baytlarını ödünç alır (`FLAG_COMPRESSED` ayarlıysa sıkıştırma öneki dahil) |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | Tüm modül girdileri boyunca `data_size` toplamını hesaplar |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | Dizin tabanlı bağımlılıkları modül adlarına çözümler |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | Bağımlılık-önce topolojik sıralama; herhangi bir döngüyü adlandıran `Result.Err` döndürür |
| Bayrak yardımcıları | `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map`, `is_stripped` (`(&ArchiveHeader) -> Bool`) | `ArchiveHeader.flags` üzerinde bit maskesi denetimleri |

Kaynak: [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) ve [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Ed25519 imzalama (`core.cog.sign`) {#ed25519-signing-core-cog-sign}

`core.cog.sign`, bir bildirimi ve kaynak arşivini `SHA-256(manifest_canonical_json) || SHA-256(source_archive)` 64 baytlık birleşimi üzerinde tek bir Ed25519 imzasıyla birbirine bağlar. Çağıranlar kanonik JSON gösterimini sağlar; `sign_cog` JSON'ı kanonikleştirmez. `signed_at` zaman damgası zarfta saklanan üst veridir ve imzalanan iletinin parçası değildir.

### Türler {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // private; Ed25519 public key (hex)
    signature:       Text { self.len() == 128 },  // private; Ed25519 signature (hex)
    manifest_sha256: Text { self.len() == 64 },   // private; SHA-256 of canonical manifest JSON
    source_sha256:   Text { self.len() == 64 },   // private; SHA-256 of source archive
    signed_at:       Rfc3339Time,                 // private
};
```

`CogSignature` ayrıca `Clone` uygular ve salt okunur `public_key(&self) -> &Text`, `signature(&self) -> &Text`, `manifest_sha256(&self) -> &Text`, `source_sha256(&self) -> &Text` ile `signed_at(&self) -> &Rfc3339Time` erişicilerini dışa açar. `CogSignatureError` ise `Display` ve `Debug` uygular.

| `CogSignatureError` varyantı | Anlamı |
| --- | --- |
| `InvalidPublicKey(Text)` | Onaltılık anahtar yanlış uzunlukta veya geçersiz onaltılık |
| `InvalidSignature(Text)` | Onaltılık imza yanlış uzunlukta veya geçersiz onaltılık |
| `InvalidManifestHash(Text)` | Hatalı biçimlendirilmiş bildirim özeti |
| `InvalidSourceHash(Text)` | Hatalı biçimlendirilmiş kaynak özeti |
| `HashMismatch { public expected, public computed }` | Yeniden hesaplanan veya sağlanan özet zarfla eşleşmiyor |
| `SignatureFailed(Ed25519Error)` | Alttaki Ed25519 imzalama hatası |
| `VerificationFailed` | Kriptografik Ed25519 doğrulaması başarısız oldu |
| `EncodingError(Text)` | Zarf kodlama hatası |

### İşlevler {#functions}

| İşlev | İmza | Davranış |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | Her iki SHA-256 özetini hesaplar, 64 baytlık birleşimlerini imzalar ve `now_utc()` damgasını ekler |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | Her iki özeti bağımsız olarak yeniden hesaplar, `HashMismatch` denetler, onaltılık anahtar/imzayı çözer ve katı Ed25519 doğrulaması çalıştırır |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | Girdi baytlarını yeniden özetlemeden çağıran tarafından sağlanan 32 baytlık özetlere karşı zarfı doğrular |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | `sign_cog` tarafından imzalanan tam 64 baytlık birleştirilmiş özet yükünü döndürür |

Çağıranlar, kriptografik doğrulamanın yanında `sig.public_key()` değerini sabitlenmiş veya güvenilen bir yayıncı anahtarıyla karşılaştırarak yayıncı güvenini bağımsız olarak denetlemelidir. Bu kütüphane zarfları [kaynak yayınlama protokolünden](../tooling/cog-packages.md#source-archive) ayrıdır.

Kaynak: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Bağımlılık çözümlemesi (`core.cog.resolve`) {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` eşzamansız bir PubGrub kısıt çözücüsü uygular: kurallı sürüm aralığı küme cebiri, pozitif/negatif terimler, geri sıçramalı (backjumping) çakışma güdümlü uyumsuzluk türetme ve yapılandırılmış çakışma açıklamaları.

### Çekirdek türler ve protokol {#core-types-and-protocol}

| Tür | Biçim / Varyantlar | Görev |
| --- | --- | --- |
| `PackageName` | `(Text)` (`Eq`, `Hash`, `Clone`, `Debug`, `Display`) | Opak paket tanımlayıcısı (yalın veya `@scope/name`) |
| `Bound` | `Included(SemVer)`, `Excluded(SemVer)`, `Unbounded` | Aralık uç noktası |
| `Interval` | `{ lo: Bound, hi: Bound }` | Tek bitişik sürüm aralığı |
| `VersionRange` | `{ public intervals: List<Interval> }` | Ayrık, bitişik olmayan aralıkların kurallı sıralı listesi |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *(özel alanlar)* | Pozitif (`range` içinde olmalı) veya negatif (`range` dışında olmalı) kısıt |
| `Cause` | `Root`, `NoVersions { package, term }`, `DependencyOf { dependent, dependent_version }`, `Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *(özel varyant alanları)* | İnsan tarafından okunabilir çakışma açıklamaları için türetme ağacı düğümü |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *(özel alanlar)* | Çakışma cümleciği (aynı anda doğru olamayan terimlerin tümel bağlacı) |
| `Assignment` | `Decision { package, version, level }`, `Derivation { term, level, cause: Heap<Incompatibility> }` *(özel varyant alanları)* | Kısmi çözüm yığınındaki girdi |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *(özel alanlar)* | Çözücü kararlarının ve birim-yayılımlı türetmelerin çalışan kaydı |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }` (`Clone`, `Eq`, `Debug`, `Dependency.new(package, constraint)` yapıcısı) | Sağlayıcı tarafından döndürülen tek bağımlılık kenarı |
| `Dependencies` | `Available(List<Dependency>)`, `Unknown`, `Unavailable(Text)` | `package@version` için sağlayıcı yanıtı |
| `ProviderError` | `NetworkError(Text)`, `NotFound { package }`, `Internal(Text)` (`Display`, `Debug`) | `ResolveError.Provider` içinde yüzeye çıkan sağlayıcı hatası |
| `DependencyProvider` | Protokol: `async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`, `async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`, varsayılan `fn priority(&self, &PackageName, &VersionRange) -> Int` (`0`), varsayılan `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>` (izin verilen en yüksek) | Saf çözücü mantığı ile paket dizinleri/önbellekleri arasındaki sınır |
| `Lockfile` | `packages(&self) -> &Map<PackageName, SemVer>`, `version_of(&self, package: &PackageName) -> Maybe<SemVer>`, `len(&self) -> Int`, `is_empty(&self) -> Bool` erişicileri | Çözümlenen geçişli paket-sürüm eşlemi (kök hariç) |
| `ResolveError` | `NoSolution { explanation: List<Text> }`, `Provider(ProviderError)` (`Display`, `Debug`) | Karşılanamayan bağımlılık çizgesi veya sağlayıcı hatası |

### Cebir ve çözücü işlevleri {#algebra-and-solver-functions}

| Grup | İşlevler |
| --- | --- |
| Aralık kurucuları | `range_empty()`, `range_full()`, `range_exact(v)`, `range_higher_than(v)` (`>= v`), `range_strictly_higher(v)` (`> v`), `range_lower_than(v)` (`< v`), `range_at_most(v)` (`<= v`), `range_between(lo, hi)` (`[lo, hi)`), `range_from_constraint(&c, available: List<SemVer>)` |
| Aralık yüklemleri ve işlemleri | `range_to_text(&r)`, `range_is_empty(&r)`, `range_is_full(&r)`, `range_contains(&r, &v)`, `range_intersect(&a, &b)`, `range_union(&a, &b)`, `range_complement(&r)`, `range_subtract(&a, &b)` |
| Terimler | `term_positive(pkg, r)`, `term_negative(pkg, r)`, `term_negate(&t)`, `term_satisfies(&a, &b)`, `term_intersect(&a, &b) -> Maybe<Term>`, `term_allowed(&t) -> VersionRange` |
| Uyumsuzluklar | `incompat_root(t)`, `incompat_no_versions(pkg, term)`, `incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| Kısmi çözümler | `partial_solution_empty()`, `partial_solution_decide(&mut sol, pkg, ver)`, `partial_solution_derive(&mut sol, term, cause)`, `partial_solution_backtrack(&mut sol, target_level)`, `partial_solution_term(&sol, &pkg) -> Maybe<Term>`, `partial_solution_satisfies(&sol, &t)`, `partial_solution_has_decision(&sol, &pkg)` |
| Üst düzey çözücü | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)`, sağlayıcının kataloğunu değerle kabul eder (sırasız listeler ve yinelenenler normalleştirilir) ve her dal için ön sürüm kurallarını koruyarak `matches_default` tarafından kabul edilen her ayrı sürüm önceliği için bir tekil aralık üretir.

```verum
mount core.cog.resolve.{
    DependencyProvider, Dependency, Dependencies, Lockfile,
    PackageName, ProviderError, ResolveError,
    range_higher_than, range_contains, resolve,
};
mount core.base.semver.SemVer;

fn check_version_range() {
    let v1_0 = SemVer.parse(&"1.0.0").unwrap();
    let v1_2 = SemVer.parse(&"1.2.0").unwrap();
    let range = range_higher_than(v1_0);
    assert(range_contains(&range, &v1_2));
}
```

`Dependency` yalnızca bir paket adı ve `VersionRange` taşır: özellik birleştirme ve geliştirme bağımlılığı süzme işlemleri kenarlar üretilmeden önce çağıran tarafından uygulanmalıdır ve `Lockfile` arşiv baytlarını getirmez veya doğrulamaz.

Kaynak: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Durum {#status}

| Alt modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `core.cog` (`mod.vr`) | **partial** | — (doğrulanmış alt modüllerin şemsiye yeniden dışa aktarmaları) |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) ve [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — biçim sabitleri, bayraklar ve `IoFailure`/`io_error_kind` kapsanmaktadır; yorumlayıcı altında tam `.vbca` `read_header` çözümü ayrıca izlenmektedir |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — `Bound`, `VersionRange`, `Term`, `Incompatibility`, `PartialSolution` ve `Dependency` kapsanmaktadır; yorumlayıcı altında eşzamansız `resolve()` döngüsü ayrıca izlenmektedir |

## Entegrasyon sınırları {#integration-boundaries}

`verum` CLI'ını çalıştırırken [konak bildirim başvurusu](../reference/verum-toml.md) ve [paket komutları](../tooling/cog-packages.md) belgelerini kullanın. Verum'a özgü araçlar, kayıt defterleri veya doğrulayıcılar geliştirirken `core.cog` kullanın. Tekil bir ayrıştırıcı, arşiv okuyucu, imza yardımcısı veya çözücü üzerinde birim denetimlerinden geçmek uçtan uca bir yayımlama, kurulum ve derleme iş akışını kurmaz.

## Ayrıca bkz. {#see-also}

- [Cog bildirim başvurusu (`verum.toml`)](../reference/verum-toml.md) — konak CLI bildirim şeması.
- [Cog paketleri](../tooling/cog-packages.md) — CLI yayımlama ve kurulum iş akışı.
- [`core.configuration`](./configuration.md) — `core.cog.manifest` tarafından kullanılan `ConfigValue` ve TOML bağdaştırıcısı.
- [`core.security`](./security.md) — `core.cog.sign` tarafından kullanılan Ed25519 ilkelleri.
- [`core.hash`](./hash.md) — `core.cog.archive` ve `core.cog.sign` tarafından kullanılan SHA-256 özetleme.
