---
sidebar_position: 9
title: cog
description: "Bildirimler, derlenmiş arşiv incelemesi, imzalar ve bağımlılık çözümlemesi için Verum kütüphane API'leri."
status: regression-only
locale: "tr"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/tr/docs/stdlib/cog"
---

# `core.cog` — Cog araçları alt sistemi {#core-cog-cog-tooling-subsystem}

`core.cog`, bildirimleri ayrıştırmak, derlenmiş `.vbca` arşivlerini
incelemek, bildirim ve kaynak baytlarını imzalamak ve bağımlılıkları
çözümlemek için Verum kütüphane API'leri sağlar.

Konak paket CLI'ı [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli)
içindeki Rust uygulamalarını kullanır. Kaynak tarball'larını
[paket iş akışı](/tr/docs/tooling/cog-packages) üzerinden yayımlar. Bu
kütüphane API'lerinin ayrı şemaları ve entegrasyon sınırları vardır;
varlıkları, bir CLI komutunun veya kayıt defteri hizmetinin bunları
kullandığını kanıtlamaz.

## Düzen {#layout}

| Dosya | İçinde ne var |
|---|---|
| `mod.vr` | yeniden dışa aktarmalar |
| `manifest.vr` | `CogManifest` ayrıştırıcı ve biçimlendirici |
| `archive.vr` | `.vbca` başlık, modül dizini ve yük incelemesi |
| `sign.vr` | Bildirim ve kaynak özetleri (hash) üzerinde Ed25519 imzaları |
| `resolve.vr` | Pubgrub tarzı bağımlılık çözümlemesi |

## Bildirim {#manifest}

Kimlik tablosu `[package]` değil `[cog]` şeklindedir ve bağımlılıklar,
kendi adını taşıyan bir liste yerine addan belirtime bir EŞLEMEDİR (`Map`).
`build`, `publish` veya `workspace` alanı yoktur.

```verum
public type CogManifest is {
    cog:                CogIdentity,               // `[cog]` tablosu
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // serbest biçimli `[meta]`
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // SPDX ifadesi
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // ör. "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// Ad MAP ANAHTARI olduğu için belirtim bunu yinelemez ve bir
// yol/git/çalışma alanı kaynağı sürümünü örtük olarak taşıdığından
// sürüm kısıtı isteğe bağlıdır.
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` TOML'ı `Result<CogManifest, ManifestError>` içine
ayrıştırır; `parse_value(&value)` mevcut bir `ConfigValue` kabul eder.
`format_text(&manifest)` `Result<Text, ManifestError>` döndürür ve
`format_value(&manifest)` bir `ConfigValue` üretir. Eksik zorunlu alanlar
`ManifestError.MissingField` döndürür. `default_features`, `[features]`
içindeki `"default"` anahtarından doldurulur; atlanan veya tanınmayan
`[language].profile` değerleri varsayılan olarak
`LanguageProfile.Application` olur ve `is_valid_cog_name(&name)` `CogName`
sözdizimini açıkça denetler (`parse_text` bunu ayrıştırılan adlar üzerinde
çalıştırmaz).

Kütüphane `[dev-dependencies]` ve `[build-dependencies]` tablolarını okur;
[konak CLI bildirimi](/tr/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
ise alt çizgi kullanır. Kütüphane ayrıca CLI bağımlılık ayrıştırıcısının
reddettiği bağımlılık başına kayıt defteri ve çalışma alanı kaynaklarını da
temsil eder. Araçlar oluştururken bunları ayrı şemalar olarak ele alın;
aralarında dönüştürme yapmak her alanın açıkça doğrulanmasını gerektirir.

Kaynak: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Arşiv biçimi (`.vbca`) {#archive-format-vbca}

32 baytlık little-endian başlık; `VBCA` sihirli değerini, ana ve ikincil
sürümleri, bayrakları, modül sayısını, dizin ofsetini ve dizin boyutunu
içerir. Sürüm 1.0, modül yüklerini başlık ile dizin arasında saklar. Eski
1.0 yazıcıları dizin boyutunu sıfır bırakmıştır. Okuyucular bunun kapsamını
dosya uzunluğundan belirleyebilir.

Her dizin girdisi 32 bitlik bayt uzunluğuyla ön eklenmiş bir UTF-8 ad, üç
işaretsiz 64 bitlik alan (yük ofseti, saklanan boyut ve içerik özeti) ve
32 bitlik bir bağımlılık sayısının ardından gelen 32 bitlik modül
dizinlerini içerir. Yazıcı, modül özetini özgün modülün ilk sekiz BLAKE3
özet baytından little-endian `UInt64` olarak yorumlayarak hesaplar.

| Başlık bayrağı | Değer |
| --- | --- |
| Standart kütüphane | 0x01 |
| Sıkıştırılmış yükler | 0x02 |
| Hata ayıklama bilgisi | 0x04 |
| Kaynak haritası | 0x08 |
| Alan adları soyulmuş | 0x10 |
| Varyant adları soyulmuş | 0x20 |
| Kısıtlar soyulmuş | 0x40 |
| Protokol ayrıntıları soyulmuş | 0x80 |

`read_header(&bytes)`, `Result<ArchiveHeader, ArchiveError>` döndürür.
`read_archive_bytes(&bytes)` UTF-8 adları, yinelenen adları, bağımlılık
dizinlerini ve yük sınırlarını da kapsayacak şekilde dizini doğrular ve
`Result<CogArchive, ArchiveError>` döndürür. Elde edilen `CogArchive`,
`header()` ve tüm girdinin küçük harfli onaltılık SHA-256 özeti olan
`sha256()` yöntemlerini sunar. `find_module`, `Maybe<&ModuleEntry>` döndürür
ve `module_bytes`, sıkıştırılmış bir arşivdeki sıkıştırma öneki dâhil
saklanan baytlarını ödünç alan `Maybe<&List<Byte>>` döndürür.
`total_payload_size` saklanan boyutları toplar. Başlık bayrağı yardımcıları
`is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map` ve
`is_stripped`, `ArchiveHeader.flags` alanını inceler.

`dependency_graph` modül adlarını bağımlılıklarının adlarına eşler.
`topological_order`, bağımlılık-önce sırasında `Result<List<Text>, Text>`
döndürür ve çevrimleri raporlar. Eşzamansız `read_archive(&path)`,
`core.io.file.read_async` üzerinden okur. Dosya hataları özgün
`StreamError` değerini `ArchiveError.IoFailure` içinde taşır; böylece
çağıranlar onun `kind()` değerini inceleyebilir.

[Verum okuyucu](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)
ve [arşiv yazıcı](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Ed25519 imzalama {#ed25519-signing}

İmzalama modülü kanonik bildirim JSON baytlarını ve kaynak arşivi
baytlarını ayrı ayrı kabul eder:

```verum
public fn sign_cog(
    seed: &Ed25519Seed,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<CogSignature, CogSignatureError>;

public fn verify_cog(
    sig: &CogSignature,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<(), CogSignatureError>;
```

`CogSignature`, `public_key`, `signature`, `manifest_sha256`,
`source_sha256` ve `signed_at` alanlarını taşır. İmzalanan ileti, önce
bildirim özeti olmak üzere iki ham SHA-256 özetinin birleşimidir. Kanonik
JSON temsilini çağıran sağlar; imzalama işlevi JSON'ı kanonikleştirmez.
Zaman damgası zarfta kaydedilir ve imzalanan iletinin parçası değildir.

`verify_cog` her iki özeti yeniden hesaplar, bunları zarfla karşılaştırır
ve açık anahtarını kullanarak imzayı denetler. Çağıran, bu anahtarın
yetkili bir yayıncıya ait olduğunu ayrıca belirlemelidir.
`verify_cog_precomputed_hashes` mevcut iki `&[Byte; 32]` özetini kabul eder
ve girdi baytlarını özetlemeyi atlar; bu özetlerin köken sorumluluğu
çağıranındır. `signing_message`, `sign_cog` tarafından imzalanan 64 baytlık
birleştirilmiş özet yükünü hesaplar ve döndürür.

Bu kütüphane imzaları
[kaynak yayınlama protokolü](/tr/docs/tooling/cog-packages#source-archive)
tarafından kabul edilmez.

Kaynak: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Bağımlılık çözümlemesi {#dependency-resolution}

Çözümleme eşzamansızdır ve paket bilgilerini bir `DependencyProvider`
üzerinden edinir:

```verum
public async fn resolve<P: DependencyProvider>(
    provider: &P,
    root_package: PackageName,
    root_version: SemVer,
) -> Result<Lockfile, ResolveError>;

public type Lockfile is {
    packages: Map<PackageName, SemVer>,
};

public type ResolveError is
    | NoSolution { explanation: List<Text> }
    | Provider(ProviderError);
```

Sağlayıcı `list_versions` ve `get_dependencies` yöntemlerini uygular.
Ayrıca paket önceliğini ve sürüm seçimini de denetleyebilir. Çözücü, somut
sürümleri seçmek için sürüm aralıklarını, kısıt yayılımını ve çakışma
açıklamalarını kullanır. Arşiv baytlarını getirmez veya doğrulamaz.

`range_from_constraint(&requirement, available)` sağlayıcının kataloğunu
değerle alır. `matches_default` tarafından kabul edilen her ayrı sürüm
önceliği için bir tekil aralık döndürür. Katalog sırasız olabilir ve
yinelenenler içerebilir. Örneğin `1.2.*` gibi bir gereksinim için yalnızca
`1.2.1` ve `1.2.3` içeren bir katalog bu iki noktayı üretir. Sonradan
yayımlanan bir `1.2.2` sürümü, çağıran gereksinimi güncellenmiş kataloğa
karşı değerlendirdiğinde seçilebilir hâle gelir. Ön sürüm kabulü,
ayrıştırılmış gereksinimdeki her alternatifi izler.

`Dependency` kaydı yalnızca bir paket ve sürüm aralığı içerir. Özellik
etkinleştirme ve geliştirme bağımlılığı politikası bu kenarlar üretilmeden
önce ele alınmalıdır; döndürülen `Lockfile` içinde temsil edilmezler. Bu
kütüphane değeri de konak CLI'ın diskteki kilit dosyası şemasından farklıdır.

Kaynak: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Durum {#status}

| Dosya | Durum |
|---|---|
| `mod.vr` | **undocumented** — yeniden dışa aktarmalar — henüz uyumluluk paketi yok |
| `manifest.vr` | **regression-only** — bildirim ayrıştırma ve biçimlendirme — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **unverified** — arşiv okuma — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **unverified** — Ed25519 imzalama + doğrulama — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **unverified** — sağlayıcı güdümlü çözümleme; özellik ve geliştirme kenarı politikası çağıran sorumluluğudur — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## Entegrasyon sınırları {#integration-boundaries}

CLI ile çalışırken [konak bildirim başvurusu](/tr/docs/reference/verum-toml)
ve [paket komutları](/tr/docs/tooling/cog-packages) belgelerini kullanın.
Verum araçları uygularken bu kütüphanenin türlerini ve kaynak bildirimlerini
kullanın. Kendi denetimlerinden geçen bir ayrıştırıcı, arşiv okuyucu,
çözücü veya imza yardımcısı, eksiksiz bir yayımlama, kurulum ve derleme
iş akışını kanıtlamaz.
