---
sidebar_position: 9
title: "Kanıt Dışa Aktarma"
description: "Desteklenen dışa aktarma biçimleri, yabancı kanıt hedeflerinin reddi, çıktı yolları, köken yan dosyaları ve verum export kabul gereksinimleri."
locale: "tr"
canonicalId: "verification/proof-export"
canonicalSha256: "681cae3cb141cef7"
slug: "/tr/docs/verification/proof-export"
---

# Kanıt Dışa Aktarma {#proof-export}

`verum export` (ve takma adı `verum export-proofs`), iki etkinleştirilmiş
dışa aktarma hedefi — **sürümlendirilmiş türlenmiş IR** (`typed-ir`) ve
**OWL 2 İşlevsel Biçim Sözdizimi** (`owl2-fs`) — sağlarken, yabancı kanıt
hedeflerini (`lean`, `coq`, `dedukti`, `agda` ve `metamath`) herhangi bir
çıktı dosyası keşfetmeden veya oluşturmadan önce kapalı-hata (fail-closed)
biçiminde **reddeder**.

:::warning{title="Yabancı kanıt hedefleri dosya G/Ç öncesinde reddedilir"}
Proje dışa aktarıcısı henüz tam türlenmiş kaynak ifadeyi dış kanıt
yardımcısı işleyicilerine kadar korumamaktadır. `axiom name : Prop`,
`sorry`, `Admitted`, `postulate` veya `$= ? $.` yazdırmak kaynak ifadeyi
kanıtlamaz ve bir kaynak atfı ya da köken yan dosyası eksik bir çeviriyi
onaramaz. `lean`, `coq`, `dedukti`, `agda` veya `metamath` istemek `106`
(`FeatureNotImplemented`) çıkış koduyla sonlanır ve kullanıcının seçtiği
mevcut çıktılara dokunmaz.
:::

## Hızlı başlangıç {#quick-start}

Türlenmiş kanıt IR'sini `verum export --to typed-ir` (veya takma adı `verum export-proofs`) ile dışa aktarmadan önce temiz bir aritmetik teoremi yerel olarak doğrulayın:

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## Komut özeti {#command-synopsis}

Hem `verum export` hem de `verum export-proofs`,
`crates/verum_cli/src/commands/export.rs` içindeki aynı uygulama üzerinden
yönlendirilir:

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| Bayrak / Argüman | Zorunlu | Davranış |
|---|---|---|
| `--to <FORMAT>` | Evet | Hedef biçimi seçer (aşağıdaki hedef tablosuna bakın). |
| `[FILE]` | Yalnızca `typed-ir` için | Tür denetiminden geçirilip dışa aktarılacak tek `.vr` kaynak dosyası. Kökü `Verum.toml` olan projeyi dolaşan `owl2-fs` tarafından kullanılmaz. |
| `-o`, `--output <PATH>` | Hayır | Hedef dosya yolu. `typed-ir` için varsayılan `<source>.vtir`, `owl2-fs` için `certificates/owl2-fs/export.ofn` yoludur. Üst dizinler otomatik olarak oluşturulur. |
| `--with-provenance` | Hayır | `owl2-fs` için `<output>.provenance.json` konumuna bir atıf yan dosyası yazar. `typed-ir` tarafından yok sayılır. Reddedilen yabancı kanıt hedeflerini etkinleştirmez ve kanıt yetkisi taşımaz. |

## Hedef biçimler {#target-formats}

| Hedef (`--to`) | Kabul edilen takma adlar | Uzantı | Durum | Varsayılan çıktı yolu | Çıkış davranışı |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`, `vtir` | `.vtir` | Etkin | `<source>.vtir` | Denetlenmiş dışa aktarmada `0`; tür denetimi başarısız olursa veya `<FILE>` verilmezse sıfır dışı |
| `owl2-fs` | `owl2_fs`, `ofn` | `.ofn` | Etkin | `certificates/owl2-fs/export.ofn` | Dışa aktarmada `0`; manifesto bulunamazsa veya dosya G/Ç başarısız olursa sıfır dışı |
| `lean` | `lean4` | `.lean` | Reddedilir | Yazılmaz | `106` (`FeatureNotImplemented`) |
| `coq` | `v` | `.v` | Reddedilir | Yazılmaz | `106` (`FeatureNotImplemented`) |
| `dedukti` | `dk` | `.dk` | Reddedilir | Yazılmaz | `106` (`FeatureNotImplemented`) |
| `agda` | — | `.agda` | Reddedilir | Yazılmaz | `106` (`FeatureNotImplemented`) |
| `metamath` | `mm` | `.mm` | Reddedilir | Yazılmaz | `106` (`FeatureNotImplemented`) |

Tanınmayan herhangi bir biçim adı (örneğin `isabelle`), argüman
ayrıştırma sırasında geçersiz-argüman tanısı ve çıkış kodu `1` ile
reddedilir.

## Türlenmiş IR dışa aktarma (`--to typed-ir`) {#exporting-typed-ir-to-typed-ir}

`typed-ir`, ön yüz tür denetiminden sonra ve bayt kodu veya yerel
indirgemeden önce tek bir denetlenmiş Verum modülünün
(`verum_compiler::typed_export`, şema `verum-typed-ir` sürüm `2.0.0`)
kanonik, sürümlendirilmiş, kendi kendini açıklayan bir JSON
serileştirmesini yayar.

```bash
# Varsayılan çıktı: src/main.vtir
verum export --to typed-ir src/main.vr

# Açık çıktı yolu
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### Sözleşme ve kanonik baytlar {#contract-and-canonical-bytes}

1. **Dışa aktarma öncesi denetim.** Ön yüz, yapıtı oluşturmadan önce
   tam ayrıştırma, kayıt ve tür çıkarımını (`check_only`) çalıştırır.
   Herhangi bir tür hatası içeren dosya reddedilir ve `.vtir` dosyası
   yazmaz.
2. **Açık şema sınırı.** Kablo türleri, doğrudan iç AST yapılarından
   serileştirilmek yerine açıkça dönüştürülür.
3. **Bayt-belirlenimcilik.** Eşlemler sıralanmış anahtarlar kullanır,
   bildirimler ada göre sıralanır, iç içe öğeler kaynak sırasını korur
   ve çıktı sonunda yeni satır bulunan güzel biçimlendirilmiş JSON olur.
   Dosyaya hiçbir zaman damgası, mutlak dosya sistemi yolu veya ortam
   değeri girmez.
4. **Kayıpsız geri dönüşlü yapılandırılmış ifadeler.** Sözleşmeler
   (`requires`, `ensures`, `decreases`), öznitelikler ve gövdeler
   kapsanan yerlerde yapısal olarak yayılır; kapsanmayan biçimler için
   kanonik güzel yazıcı tarafından işlenen açık bir `Opaque { source }`
   düğümüne geri düşer.
5. **Birebir öznitelikler.** Dış arka uçların üzerlerinde anahtarlama
   yapabilmesi için öznitelikler adları ve kaynak biçiminde işlenmiş
   argümanlarıyla korunur.

Temsili üst düzey zarf:

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## OWL 2 ontolojilerini dışa aktarma (`--to owl2-fs`) {#exporting-owl-2-ontologies-to-owl2-fs}

`owl2-fs`, geçerli proje manifesto dizini altındaki tüm `.vr` dosyalarını
dolaşır (gizli dizinleri, `target/` ve `node_modules/` dizinlerini atlar),
`verum audit --owl2-classify` ile paylaşılan kanonik `Owl2Graph`
yapısını oluşturur ve belirlenimci CI farkları için sıralanmış bir W3C
OWL 2 İşlevsel Biçim Sözdizimi `.ofn` belgesi yazar.

```bash
# Varsayılan çıktı: certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# Özel çıktı yolu artı köken yan dosyası (build/domain.ofn.provenance.json)
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

Tam öznitelikten aksiyoma eşleme, temel IRI kuralları ve
`verum import --from owl2-fs` ile gidiş-dönüş iş akışı için
[OWL 2 tümleştirmesi](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)
bölümüne bakın.

### Köken yan dosyası (`--with-provenance`) {#provenance-sidecar-with-provenance}

`--to owl2-fs` ile birlikte `--with-provenance` geçirildiğinde Verum,
`.ofn` dosyasının yanına `<output>.provenance.json`
yazar. Her girdi, proje dolaşımı sırasında keşfedilen bildirim atfını
kaydeder:

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

Eşlik eden dosya, bulunan kaynak dosyalarda en üst düzeyde tanımlanmış aksiyomları, teoremleri, lemmaları ve sonuçları kapsar. `--with-provenance` kullanıldığında dosyalar taranırken veya ayrıştırılırken bir hata oluşursa, bu bildirimlerden birindeki `@framework` işaretçisi hatalı biçimlendirilmişse ya da kaynak koddaki aralık belirsizse dışa aktarma işlemi her iki çıktı dosyası da henüz yazılmadan durur.

| Yan dosya alanı | Anlam |
|---|---|
| `schema_version` | Herhangi bir bildirimde birden fazla `@framework` işareti varsa dosyanın tamamı için sürüm `2`, aksi hâlde sürüm `1` kullanılır. |
| `target_format` | Kanonik hedef dizgesi (`"owl2-fs"`). |
| `declaration_count` | Toplanan `axiom`, `theorem`, `lemma` ve `corollary` bildirimlerinin sayısı. |
| `declarations[].name`, `kind`, `source_file` | Bildirilen tanımlayıcı, anahtar sözcük türü ve manifestoya göreli yol. |
| `declarations[].framework_name`, `framework_citation` | İki alan tek bir işareti tanımlar. Hiç işaret yoksa veya birden fazla işaret varsa iki alan da `null` olur. |
| `declarations[].frameworks` | Yalnızca sürüm `2` için geçerlidir. Her bildirimde `{name, citation}` çiftleri kaynak koddaki sırayla listelenir. Tekrarlar ve bilinmeyen adlar korunur. İşaret yoksa liste `[]` olur. |
| `declarations[].discharge_strategy` | Her zaman `"statement_only"` — indirgenmiş bir kanıt terimi olmadan atıf üst verisini belirtir. |
| `declarations[].obligation_hash`, `proof_term` | Ayrılmış alanlar (`null`); köken kanıtları sertifikalandırmaz veya yeniden oynatmaz. |

## Yabancı kanıt hedeflerinin reddi {#refusal-of-foreign-proof-targets}

`verum export` veya `verum export-proofs` komutunu `lean`, `coq`,
`dedukti`, `agda` ya da `metamath` ile çağırmak, proje dosyalarını
taramadan veya dosya sistemini değiştirmeden önce hemen başarısız olur:

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

Komutu yinelemek hiçbir zaman mevcut bir yapıtın üzerine yazmaz ve onu
kabul edilmiş (admitted) bir iskeleyle değiştirmez. Başka yerde saklanan
tarihsel iskeleler kanıt sertifikaları değil, doğrulanmamış geçiş
girdileri olarak kalır.

## Ayrık yapıtlar {#distinct-artifacts}

| Yapıt | Anlamı |
|---|---|
| `verum-native/1` yargısı | Taşınabilir denetleyici tarafından yeniden oynatılan tam yerel ifade ve sertifika |
| `verum-native-funext/1` yargısı | Açıkça seçilen bağımlı işlev uzamsallığı (extensionality) altında yerel yeniden oynatma |
| `verum-source-pi-id/1` taşıyıcısı | Açık bir mantıksal profil altında ayrıntılandırılmış gerçek kaynak artı seçilen bildirim |
| `verum-source-finite/1` taşıyıcısı | Tüm-girdili yerel bir yargıya ayrıntılandırılmış gerçek sonlu işlev gövdesi ve sözleşmeleri |
| `.vproof` | Kendi girdi sözleşmesi altında `verum check-proof` tarafından kabul edilen en küçük kapalı sertifika |
| `SmtCertificate` | Opak iz baytları ve yükümlülük özeti taşıyan güvenilmez çözücü zarfı; `replay_smt_cert` tarafından `UnsupportedSmtCertificate` ile reddedilir |
| Türlenmiş IR (`.vtir`) | Yabancı bir teorem kanıtı değil, kanonik denetlenmiş program gösterimi (`verum-typed-ir` v`2.0.0`) |
| OWL 2 çıktısı (`.ofn`) | Kaynak sözleşmelerin kanıtı değil, `@owl2_*` özniteliklerinden yayılan ontoloji gösterimi |
| Köken yan dosyası (`.provenance.json`) | Teorem sertifikası değil, kaynak ve `@framework(...)` atıf üst verisi |

## Korunan yabancı işleyiciler karşılık etkinleştirilmiş kabul yolları {#retained-foreign-renderers-vs-enabled-admission-paths}

Kod tabanında korunan iç yabancı işleyiciler, etkinleştirilmiş proje
kanıt-kabul yolları değil, işleme gerileme kontrolleri tarafından
çalıştırılan uygulama bileşenleridir. Desteklenen uygulamalar her açık
argümanı korur ve işleyiciler, yalnızca son bir sonucu kanıtlamak için
bu adımları düşürmek yerine sadık biçimde çeviremedikleri ara
önermeleri, kapsamlı bağlamaları veya jenerik örneklemeleri reddeder.

Biçimlendirme denetimleri tek başına hedef denetleyici kabulünü tesis
etmez. Hedefli bağımsız bir Lean kontrolü gerçek bir işlenmiş uygulamayı
denetler ve genel çeviri sağlamlığı iddiasında bulunmadan değiştirilmiş
argümanlı aynı uygulamayı reddeder.

Kaynak ve yerel kanıt denetimi için [bilgi-sistemi profilini](./knowledge-systems.md)
veya açık [sonlu kaynak-işlev profilini](../tooling/native-proof-replay.md#finite-source-function-contracts)
kullanın.

## Bir kanıt hedefini etkinleştirme koşulları {#conditions-for-enabling-a-proof-target}

Bir yabancı kanıt hedefini proje sertifika dışa aktarıcısı olarak
etkinleştirmek aşağıdakilerin tamamını gerektirir:

1. **Tam ifade korunumu.** Bağlayıcılar, evren düzeyleri, bağımlı
   türler, öncüller, tanımlar ve kabul edilmiş aksiyomlar, ifadeleri
   yalın `Prop` yer tutucularına çökertmeden sadık biçimde çevrilmelidir.
2. **Doldurulmuş kanıt terimleri.** Bir kanıt terimi çevrilmiş
   ifadesinin türünü doldurmalıdır (inhabit); bir önerme ifadesi kendi
   kanıtı değildir.
3. **Hedef denetleyici yeniden oynatması.** Hedef denetleyici, yayılan
   terimi bildirilmemiş varsayım veya kabul edilmiş boşluk olmadan
   yeniden oynatmalıdır.
4. **Korunan köken ve sonuçlar.** Kaynak kimlikleri, hedef kimlikleri
   ve denetleyici sonuçları sertifikanın yanında kaydedilmelidir.

Kanıt korunumu; temellerin koruyuculuğu, sadakati veya denkliğinden
daha zayıftır. Daha güçlü her metakuramsal özellik kendi kanıtını
gerektirir; bir çerçeve etiketi bunların hiçbirini tesis edemez.

## Uygulama ve ilgili belgeler {#implementation-and-related-documentation}

- Proje dışa aktarma kabul geçidi:
  [`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- Türlenmiş IR serileştiricisi:
  [`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- Bağımsız kaynak ayrıntılandırıcı:
  [`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [CLI doğrulama iş akışı](./cli-workflow.md): çıkış kodları (`101`,
  `105`, `106`) ve komut sözleşmeleri.
- [Bilgi-sistemi profili](./knowledge-systems.md): yeniden üretilebilir
  yerel ve kaynağa bağlı yeniden oynatma.
- [OWL 2 tümleştirmesi](./owl2.md): İşlevsel Biçim Sözdizimi dışa aktarma
  ve içe aktarma iş akışı.
