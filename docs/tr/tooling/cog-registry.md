---
sidebar_position: 21
title: "Yerel cog bildirim kayıt defteri"
description: "Verum dokümantasyonu: Yerel cog bildirim kayıt defteri."
locale: "tr"
canonicalId: "tooling/cog-registry"
canonicalSha256: "3cb99af0238db98d"
slug: "/tr/docs/tooling/cog-registry"
---

# Yerel cog bildirim kayıt defteri {#local-cog-manifest-registry}

`verum cog-registry`, doğrulanmış matematik içeriği için JSON bildirimlerini
yerel dizinlerde depolar ve arar. Her bildirim bir cog’u, bildirilen
bağımlılıklarını, bir yeniden üretilebilirlik zarfını, onaylamaları ve keşif
etiketlerini tanımlar.

Bir ağ kayıt defterine kaynak paketleri yayımlamak ve proje bağımlılıklarını
yönetmek için [cog paket komutlarını](/tr/docs/tooling/cog-packages) kullanın.
Yerel bildirim kataloğunun kendi JSON biçimi ve depolaması vardır. Kaynak
arşivleri yüklemez, bağımlılıkları kurmaz veya bir bağımlılık kapanışını
doğrulamaz.

## Hızlı başlangıç {#quick-start}

Küçük sürüm yükseltmeleri arasında uyumluluğu doğrulamak için yayımlanmış cog
sürümlerini `core.base.semver.SemVer` sıralamasını kullanarak karşılaştırın:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let min_v = SemVer.parse(&"1.2.0").unwrap();
    let cur_v = SemVer.parse(&"1.5.0").unwrap();
    assert(cur_v >= min_v);
    assert_eq(cur_v.major, min_v.major);
    print(f"cog-registry ok: {cur_v} >= {min_v}");
}
```

## Komutların doğruladıkları {#what-the-commands-verify}

`publish` ve `verify`, zarfın kayıtlı zincir hash’inin üç bileşen hash
dizesinden yeniden hesaplanabildiğini denetler. Bu bileşen hash’lerini kaynak
dosyalardan, derleme ortamlarından veya derlenmiş yapıtlardan yeniden
hesaplamazlar. Dolayısıyla tutarlı bir zarf, yeniden üretilebilirliği veya
matematiksel doğruluğu kanıtlamaksızın depolanan değerler arasında içsel bir
ilişki kurar.

Onaylamalar sağlanan üst veri olarak saklanır. CLI onaylama türüne göre
raporlama veya filtreleme yapabilir, ancak imzalayanların kimliğini doğrulamaz,
Ed25519 imzalarını denetlemez, kanıt denetimi çalıştırmaz veya sertifikaları
yeniden oynatmaz. Hiçbir onaylama içermeyen bir bildirim hem `publish` hem de
`verify` komutlarından geçebilir.

## Komutlar ve depolama {#commands-and-storage}

Tüm alt komutlar `--output plain|json|markdown` kabul eder; varsayılan `plain`
biçimidir. İsteğe bağlı argümanların köşeli parantezle gösterildiği komut
sözdizimi aşağıdadır:

```text
verum cog-registry publish --manifest FILE
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry lookup --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry search [--name SUBSTRING] [--paper-doi DOI]
  [--framework TAG] [--theorem NAME] [--require-attestation KIND]
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry verify --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry consensus --name NAME --version VERSION
  --mirror DIR [--mirror DIR ...] [--output FORMAT]

verum cog-registry seed-demo [--output FORMAT]
```

`--root` bir dosya sistemi dizini seçer. Bu seçenek olmadan CLI, geçerli
dizinde ve üst dizinlerinde `Verum.toml` (eski `verum.toml` kabul edilerek)
arar ve `<project>/target/.verum_cache/cog-registry` yolunu kullanır. Bir
projenin dışında açık bir kök sağlayın. Bir kökün açılması, arama (`lookup`)
ve yansı (`mirror`) komutları dahil olmak üzere dizin mevcut değilse dizini
oluşturur.

`--registry-id` varsayılan olarak `local` değerini alır. Yerel kayıt defterini
etiketler; bir ağ hizmeti seçmez, bir yayıncının kimliğini doğrulamaz veya
depolama yolunu değiştirmez. Bildirimler `<root>/<sanitized-name>/<version>.json`
altında saklanır; burada ASCII alfanümerik karakterler, `.`, `-` ve `_`
dışındaki karakterler `_` ile değiştirilir.

`--version`, isteğe bağlı boş olmayan bir `-prerelease` son ekiyle
`major.minor.patch` biçimini alır. Üç sayısal bileşen işaretsiz 32-bit tam
sayılara sığmalıdır. Bu komutlar bir bağımlılık sürüm aralığı değil, kesin bir
sürüm alır.

### `publish` {#publish}

Bir `CogManifest` JSON dosyasını okur ve seçilen kök altında saklar:

```bash
verum cog-registry publish --manifest cog.json --root ./manifest-registry
```

Komut, tutarsız bir zarfı reddeder. Aynı depolama yolunda mevcut bir bildirim
bulunursa, farklı bir zincir hash’i `VersionConflict` ve sıfır olmayan bir çıkış
kodu üretir. Aynı zincir hash’i işlem yapmadan (no-op) kabul edilir:
açıklaması, etiketleri ve onaylamaları dahil olmak üzere depolanan bildirimi
değişmemiş bırakır.

Bu karşılaştırma kayıtlı zarf hash’ini ilgilendirir. Kaynak arşivlerini
karşılaştırmaz veya tüm bildirimin hash’ini almaz ve JSON dosyaları diskte
olağan düzenlenebilir dosyalar olarak kalır. Publish, bildirilen bağımlılıkları
çözümlemez veya doğrulamaz.

### `lookup` {#lookup}

Kesin bir ad ve sürümdeki bildirimi okur:

```bash
verum cog-registry lookup --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Eksik bir girdi, okunamayan dosya veya geçersiz JSON sıfır olmayan bir çıkış
kodu üretir. Başarılı JSON çıktısı, `publish --manifest` için uygun yalın bir
bildirim değil, `"kind": "Found"` ve iç içe geçmiş bir `"manifest"` içeren bir
arama sonucudur. Lookup, geçerli bir zarf gerektirmez veya depolanan ad ve
sürümün istenen yolla eşleşip eşleşmediğini denetlemez.

### `search` {#search}

İsteğe bağlı filtrelerden herhangi birini birleştirin. Sağlanan her filtre
eşleşmelidir:

| Seçenek | Eşleşme |
|---|---|
| `--name` | Bildirim adının büyük/küçük harfe duyarlı alt dizesi |
| `--paper-doi` | `tags.paper_doi` içinde kesin girdi |
| `--framework` | `tags.framework_lineage` içinde kesin girdi |
| `--theorem` | `tags.theorem_catalogue` içinde kesin girdi |
| `--require-attestation` | Belirtilen onaylama türünün varlığı |

```bash
verum cog-registry search --name math --require-attestation verified_ci \
  --root ./manifest-registry
```

Filtre verilmediğinde search okuyabildiği bildirimleri listeler. Okunamayan
veya hatalı biçimlendirilmiş girdiler atlanır. Search bir keşif işlemidir: bir
eşleşme zarf geçerliliğini veya bir onaylamanın doğruluğunu kanıtlamaz.

### `verify` {#verify}

Zincir hash’ini yeniden hesaplar ve hangi onaylama türlerinin mevcut olduğunu
raporlar:

```bash
verum cog-registry verify --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Arama (`lookup`) başarısız olursa veya zarf tutarsızsa komut başarısız olur.
Eksik onaylamalar komutun başarısız olmasına neden olmaz. JSON `attestations`
değerleri imza doğrulama veya kanıt denetimi sonuçları değil, varlık mantıksal
değerleridir.

### `consensus` {#consensus}

Yerel dizin kökleri genelinde kayıtlı zincir hash’lerini karşılaştırır. En az
bir `--mirror` sağlayın; her biri bir URL değil, bir dosya sistemi yoludur:

```bash
verum cog-registry consensus --name math.algebra --version 1.2.3 \
  --mirror ./mirror-a --mirror ./mirror-b --output json
```

CLI, yalnızca `Found` olarak döndürülen bildirimleri karşılaştıran kütüphanenin
varsayılan ilkesini kullanır. Sonucu şu sınırlara sahiptir:

| Yansı arama sonuçları | `consensus` | `agreed_chain_hash` |
|---|---|---|
| Bulunan bildirimlerin tümü aynı zincir hash’ini taşır | `true` | O hash |
| Bulunan bildirimler farklı zincir hash’leri taşır | `false` | `null` |
| Hiçbir bildirim bulunmaz | `true` | `null` |

`NotFound` ve yansı başına arama hataları bulunan bildirimler arasındaki uyumu
bozmaz. Açılamayan bir kök, karşılaştırmadan önce komutu başarısız kılar.
Komut `consensus` yanlış olduğunda sıfır olmayan bir çıkış kodu döndürür, ancak
tümünün eksik olduğu bir arama bile başarıyla çıkabilir. Çıktıyı kullanılabilirlik
kanıtı olarak değerlendirmeden önce `per_mirror` alanını inceleyin ve beklenen
`Found` sonuçlarını zorunlu tutun.

Karşılaştırma zarf geçerliliğini, depolanan ad/sürüm kimliğini, imzaları veya
asgari başarılı yansı sayısını denetlemez. Eşleşen hash’ler tek başına her
yansının pakete sahip olduğunu veya içeriğinin güvenilir olduğunu kanıtlamaz.
Yeter sayı (quorum) veya güvenilir yayıncı anahtarları için hiçbir CLI bayrağı
yoktur.

### `seed-demo` {#seed-demo}

```bash
verum cog-registry seed-demo --output json
```

Bellek içi bir örnek oluşturur ve arama sonucunu yazdırır. Yerel bir kayıt
defteri köküne hiçbir şey yazılmaz. Örnek, sentetik içerik ve yer tutucu
onaylama verileri kullanır; bu bir üst veri gösterimidir. `lookup` komutunda
olduğu gibi, JSON bildirimi bir `Found` sonucunun içine sarar.

## Yeniden üretilebilirlik zarfı {#reproducibility-envelope}

Üretici `input_hash`, `build_env_hash` ve `output_hash` tarafından temsil edilen
baytları sağlar. Bu alanlar sırasıyla girdileri, derleme ortamını ve çıktıları
tanımlamayı amaçlar. Kütüphanenin `CogReproEnvelope::compute` yardımcısı,
sağlanan her bayt dizisini BLAKE3 ile özetler ve sonucu küçük harfli onaltılık
biçimde kodlar. Dosyaları keşfetmez veya bir araç zinciri kaydı birleştirmez.

Zincir hash’i, sondaki yeni satır olmadan yeni satır ayırıcılarıyla UTF-8
bileşen dizeleri üzerinden hesaplanır:

```text
chain_hash = hex(BLAKE3(
  UTF8(input_hash) || "\n" || UTF8(build_env_hash) || "\n" || UTF8(output_hash)
))
```

CLI’nın zarf denetimi bu formülü bildirimdeki dizelere uygular. Onaltılık
biçimlerini ayrı olarak doğrulamaz veya altta yatan baytlarını yeniden
hesaplamaz. Bağımlılıklar ve onaylamalar dahil diğer bildirim alanları bu
formüle doğrudan dahil edilmez.

## Bildirim JSON’u {#manifest-json}

Aşağıda açıklayıcı hash ve imza yer tutucuları içeren bildirim yapısı yer
almaktadır. Dosyayı `publish` ile kullanmadan önce bunları içeriğiniz için
üretilen değerlerle değiştirin.

```json
{
  "name": "math.algebra",
  "version": { "major": 1, "minor": 2, "patch": 3, "prerelease": null },
  "description": "Commutative ring algebra",
  "authors": ["maintainer@example.org"],
  "license": "Apache-2.0",
  "dependencies": [
    { "name": "core.proof", "version_constraint": ">=1.0,<2.0" }
  ],
  "envelope": {
    "input_hash": "<input hash>",
    "build_env_hash": "<build environment hash>",
    "output_hash": "<output hash>",
    "chain_hash": "<chain hash derived with newline separators>"
  },
  "attestations": [
    {
      "kind": "verified_ci",
      "signer": "ci@example.org",
      "signature": "<hex Ed25519 signature>",
      "timestamp": 1714478400
    }
  ],
  "tags": {
    "paper_doi": [],
    "framework_lineage": [],
    "theorem_catalogue": ["ring_identity"]
  },
  "published_at": 1714478400
}
```

Zaman damgaları bildirimde sağlanan Unix saniyeleridir. Bağımlılık kısıtları
depolanan dizelerdir; bu ailedeki hiçbir komut bunları çözümlemez,
bağımlılıkları dolaşmaz veya bir bağımlılık kapanışını denetlemez.

### Onaylama türleri {#attestation-kinds}

Kabul edilen tür adları yayıncının bildirdiği kanıtı tanımlar:

| Tür | Bildirilen kanıt kategorisi |
|---|---|
| `verified_ci` | CI’da doğrulama |
| `honesty` | Kanıt dürüstlüğü denetimi |
| `coord` | Doğrulama/çerçeve ek açıklaması tutarlılığı |
| `cross_format` | Biçimler arası doğrulama veya dışa aktarım denetimleri |
| `framework_soundness` | Çerçeve sağlamlığı denetimi |

Tür, imzalayan etiketi, imza ve zaman damgası depolanan değerlerdir. Bu
kayıtlardan birini yayımlamak adlandırılan denetimi yürütmez.
`--require-attestation` arama filtresi yalnızca türü denetler.

Rust kütüphanesini tümleştiren çağrıcılar için `sign_attestation` ve
`verify_attestation`, açıkça sağlanan anahtarlarla Ed25519 işlemleri sunar.
`MultiMirrorClient::lookup_with_consensus_policy` ayrıca açık yeter sayı, kimlik
ve onaylama anahtarı gereksinimlerini kabul eder. Bunlar ayrı kütüphane
API’leridir; yukarıdaki CLI komutları bu denetimleri etkinleştirmez.

## İlgili araçlar ve gerçekleştirim {#related-tools-and-implementation}

- [Cog paketleri](/tr/docs/tooling/cog-packages) kaynak paket komutlarını ve
  proje bağımlılıklarını açıklar.
- [SMT sertifika incelemesi](/tr/docs/tooling/cert-replay) ayrı sertifika
  inceleme araçlarını belgeler; yerel bildirim kataloğu bunları çağırmaz.
- [CLI işleyicileri](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/cog_registry.rs)
  komut doğrulamasını, çıktıyı ve çıkış davranışını tanımlar.
- [Kayıt defteri kütüphanesi](https://github.com/verum-lang/verum/blob/main/crates/verum_verification/src/cog_registry.rs)
  `CogManifest`, zarf hesaplamasını, yerel depolamayı ve yansı ilkelerini
  tanımlar.
