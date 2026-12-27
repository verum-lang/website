---
sidebar_position: 9
title: Özellik tabanlı test
description: "Verum belgeleri: Özellik tabanlı test."
locale: "tr"
canonicalId: "tooling/property-testing"
canonicalSha256: "2f7b9043da9ce408"
slug: "/tr/docs/tooling/property-testing"
---

# Özellik tabanlı test {#property-based-testing}

Verum, birinci sınıf özellik tabanlı test (property-based testing)
özelliğiyle birlikte gelir. Bir işlevi `@property` ile işaretleyin,
ona türlendirilmiş parametreler verin; test koşum takımı işleve
varsayılan olarak 256 adet rastgele girdi (`[test].proptest_cases = 256`) besler ve başarısızlık
durumunda tümleşik küçültme (shrinking) gerçekleştirir. Harici bir
paket yok. `Arbitrary` basmakalıp kodu yok. İyileştirme türleri
aynı zamanda üreteç belirtimi işlevi görür: `Int{ it > 0 && it <= 100 }`
hiçbir ek çaba olmadan sınırlar içinde üretilir.

:::tip{title="Bu sayfadaki tüm kod parçacıkları verum checkten geçer"}
Bu sayfadaki örnekler `verum check` ve `verum test` tarafından
desteklenen öznitelikleri, üreteçleri ve doğrulamaları kullanır
(`@property`, `@property(runs = N, seed = 0x…)`, yerleşik üreteçler,
iyileştirme güdümlü `Int{…}` sınırları ve `core.base.panic`
içindeki doğrulamalar). Bunlardan herhangi birini doğrudan
çalıştırmak için `tests/*.vr` içine kopyalayabilirsiniz.
:::

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}
```

## Hızlı başlangıç {#quick-start}

Bir evrilim (involution) özelliğini (`reverse(reverse(xs)) == xs`) `verum test`
altında rastgeleleştirilmiş bir `@property` testine yükseltmeden önce doğrudan
`fn main()` içinde doğrulayın:

```verum
fn reverse_list(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i -= 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    // Involution property: reverse(reverse(xs)) == xs
    let xs = List.from([1, 2, 3, 4, 5]);
    let twice = reverse_list(&reverse_list(&xs));
    assert_eq(twice.len(), xs.len());
    for i in 0..xs.len() {
        assert_eq(twice[i], xs[i]);
    }
    print(f"property-testing ok: len={twice.len()}");
}
```

## Çalışan bir örnek {#a-working-example}

```verum
// tests/arith.vr

@property
fn sign_is_preserved_on_doubling(x: Int{ it != 0 }) {
    let doubled = x * 2;
    assert((x < 0) == (doubled < 0));
}

@property(runs = 10_000)
fn bytes_round_trip(b: Int{ 0 <= it && it <= 255 }) {
    assert_eq(decode_byte(encode_byte(b)), b);
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Bunları çalıştırdığınızda:

```text
$ verum test --interp
running 3 tests (tier=interpret, parallel=false)
test arith.sign_is_preserved_on_doubling ... ok (0.24ms)
test arith.bytes_round_trip              ... ok (1.83ms)
test arith.title_case_idempotent         ... ok (0.52ms)
test result: ok. 3 passed; 0 failed; 0 ignored
```

`ok (N.NNms)` süresi, yineleme başına değil, tüm N yineleme
boyunca birikimli duvar saati süresidir; normal bir `@test`
çıktısında göreceğinizle aynıdır.

## Bir özelliğin çalıştırılma şekli {#how-a-property-is-run}

Test koşum takımı işlevin parametre AST türlerini inceler, her
parametre için bir üreteç seçer ve süreç içinde VBC (Verum bayt
kodu) yorumlayıcısını sürer:

```
@property keşfedildi   →   AST'den parametre türlerini oku
                       →   her parametre için Generator seç
                       →   N kez döngü (varsayılan 256):
                             ├─  yineleme başına yeni SplitMix64 tohumu
                             ├─  her parametreyi bağımsız örnekle
                             ├─  kodla → VBC Value, işlevi çağır
                             └─  Panic / AssertionFailed yakala
                       →   başarısızlıkta:
                             ├─  küçült (açgözlü, sınırlara saygılı)
                             ├─  yeniden oynatma tohumu + en küçük argümanları yazdır
                             └─  tohumu target/test/pbt-regressions.json içine kaydet
```

Özellik testleri `--aot` verilse bile her zaman Katman 0
yorumlayıcısı üzerinden yönlendirilir. Yineleme başına argüman
enjeksiyonu süreç içi `Value` inşası gerektirir; yerel ikililer ise
her yinelemede tüm süreci yeniden başlatmadan bunu sunamaz — bu da
PBT'nin ihtiyaç duyduğu kıyaslama kalitesindeki sayıları gölgede
bırakacak bir ek yük olurdu.

## Desteklenen türler (üreteç kayıt defteri) {#supported-types-generator-registry}

| Tür | Üreteç | Uç durum yanlılığı |
|-----|--------|-------------------|
| `Bool` | adil yazı-tura | — |
| `Int`, `Int64`, `ISize` | küçük büyüklüklere yanlı, dışa doğru üstel | zamanın %15'inde `{0, 1, -1, MIN, MAX, 2, -2, 100, -100}` |
| `Int8`, `Int16`, `Int32` (ve `I8`, `I16`, `I32`) | işaretli genişliğin tam aralığında tekdüze | — |
| `UInt8`/`Byte`, `UInt16`, `UInt32` (ve `U8`, `U16`, `U32`) | işaretsiz genişliğin tam aralığında tekdüze | — |
| `UInt64`, `U64`, `USize`, `Nat` | negatif olmayan işaretli 64-bit aralığı `[0, 2^63 - 1]` | — |
| `Int{ lo <= it && it <= hi }` (veya `> 0`, `< N` vb.) | sınır içinde tekdüze | — |
| `Float`, `F32`, `F64` | IEEE 754 f64 | zamanın %15'inde `{±0, ±1, ±∞, NaN, MIN_POSITIVE, EPSILON, MAX, MIN}` |
| `Text` | uzunluk ∈ `[0..32]`, %80 yazdırılabilir ASCII, %20 egzotik (NUL, DEL, birleştirici işaretler, CJK, emoji, Ek Düzlem) | boş dize ucuz bir küçültme hedefidir |
| `Ordering` | `Less`, `Equal`, `Greater` üzerinde tekdüze | `Equal` değerine doğru küçülür |
| `Unit` / `()` | birim değer `()` | — |
| `Maybe<T>` | `None` veya `Some(gen(T))` | `Some(v)` değerini `None`a doğru küçültür ve iç değeri küçültür |
| `Result<T, E>` | `Ok(gen(T))` veya `Err(gen(E))` | iç yükü küçültür |
| `List<T>` | `gen(T)` öğeleriyle uzunluk ∈ `[0..8]` | öğeleri düşürür, uzunluğu yarılar, öğeleri küçültür |
| `(T1, T2, …)` | her bileşenin üretecinden öğe bazlı demet | her konumu bağımsız olarak küçültür |
| `&T`, `&mut T`, `&checked T`, `&unsafe T`, `Heap<T>`, `Shared<T>` | `gen(T)` üzerinde şeffaf sarmalayıcı | iç küçültme davranışını devralır |

Bu kayıt defteri dışındaki türler (kullanıcı tanımlı kayıtlar veya
özel toplam türleri gibi) bir uyarı günlüğü yazar ve yapısal
alanlar sentezlemek yerine birim değer `()`ye geri düşer.

## İyileştirme güdümlü üreteçler {#refinement-driven-generators}

Verum'un iyileştirme türleri, geçerli tanım kümelerini tür
düzeyinde betimler. PBT koşum takımı bu yüklemleri okur ve
yalnızca sınırlar içinde üretim yapar — ekstra bir strateji gerekmez:

```verum
@property
fn tiny_positive(x: Int{ it > 0 && it <= 100 }) {
    // Her çağrı 1 ≤ x ≤ 100 alır. Kesin.
    assert(x * x >= 1);
}
```

Arka planda `extract_bounds`, yüklem AST'sini dolaşır ve örtük
`it` bağlayıcısına karşı basit tamsayı karşılaştırmalarını toplar.
Tanınan biçimler şunlardır:

| Biçim | Yorumlama |
|-------|-----------|
| `it == N` | tam eşitlik — üreteç her seferinde `N` yayar |
| `it < N`, `it <= N` | üst sınır |
| `it > N`, `it >= N` | alt sınır |
| `N < it`, `N <= it`, `N > it`, `N >= it` | aynı, ters çevrilmiş |
| `P1 && P2 && …` | yukarıdakilerin kesişimi |

Daha egzotik herhangi bir şey (`it` dışı bağlamalar, çağrılar,
sigma türleri) o temel tür için sınırsız üretece geri düşer. Bu
tasarım gereğidir: Verum'un iyileştirme yüzeyi, PBT koşum takımının
yararlı biçimde ayrıklaştırabileceğinin bir üst kümesidir ve geri
düşüş davranışı öngörülebilir kılar.

## Tümleşik küçültme (Hedgehog tarzı) {#integrated-shrinking-hedgehog-style}

Bir özellik başarısız olduğunda koşum takımı, en küçük bir karşı
örnek bulmak için açgözlü küçültme gerçekleştirir. Üretilen her
değer, **altında üretildiği sınırlar da dahil olmak üzere** kendi
küçültme tarifini taşır — böylece küçültmeler asla iyileştirme
tanım kümesinin dışına çıkmaz:

- `Int { value, lo, hi }`, yarılayarak ve yakın değerlerle 0'a
  doğru küçülür, ancak `[lo, hi]` dışındaki adayları atlar.
- `Text { value, max_len }`, `max_len` sınırına saygı duyarak
  karakterleri düşürerek ve uzunluğu yarılayarak küçülür.
- `Float(x)`, önce 0'a, sonra `trunc(x)`e, sonra `x/2`ye doğru
  küçülür.
- `Bool(true)`, `false`a küçülür; `false` en küçüktür.
- `Ordering`, `Less` ve `Greater`ı `Equal`a küçültür.
- `Maybe<T>`, `Result<T, E>`, `List<T>` ve demetler yapısal olarak
  küçülür (`None` veya daha kısa listeleri yeğler) ve iç değerleri
  özyinelemeli olarak küçültür.

Küçültücü her girdi konumunu bağımsız olarak yürür, her adayı
dener ve hala başarısız olan ilk adayı kabul eder. Bir konum artık
küçültülemediğinde sonrakine geçer; başarısız olan özellik başına
sabit 500 küçültme denemesi bütçesine kadar çalışır.

Patolojik bir örnek — kasıtlı olarak yanlış bir özdeşlik:

```verum
@property
fn bogus(x: Int) {
    assert_eq(x + 1, x);    // x != ∞ için her zaman yanlış
}
```

İlk çalıştırma şunu üretir:

```text
test bogus ... FAILED (4ms)

failures:

  --- bogus ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "assertion failed", pc: 15 }
    replay: verum test --filter 'bogus' -Z test.property_seed=0x22e0bfe6f2e1b043
```

Koşum takımı devasa bir keyfi tamsayıyı, özelliği hala bozan en
küçük değer olan `0`a — tek bir küçültme adımında — indirgedi.

## Deterministik yeniden oynatma ve gerileme veritabanı {#deterministic-replay-the-regression-db}

Başarısız olan her tohum `target/test/pbt-regressions.json` içine
gider:

```json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "arith::bogus",
      "seed": "0x22e0bfe6f2e1b043",
      "first_seen": "2026-04-24T20:46:01.466413Z",
      "shrunk_input": "(0)"
    }
  ]
}
```

Sonraki her `verum test` çalıştırmasında bu tohumlar **önce
yeniden oynatılır** (`pinned_seed = true, runs = 1`). Üç sonuç:

1. **Milyonda bir görülen hatalar kalıcı hale gelir.** Çalıştırıcı
   kötü bir tohuma ilk kez rastladığında, sonsuza dek — ya da siz
   hatayı düzeltene kadar — sabitlenir.
2. **Düzeltmeler otomatik temizlenir.** Yeniden oynatılan bir
   tohum artık geçtiğinde, yakaladığı hata gitmiş demektir. Girdi
   anında veritabanından kaldırılır.
3. **Veritabanı commit etmeye güvenlidir.** Dosya küçüktür,
   insan tarafından okunabilirdir ve sürümler arasında kararlıdır
   (`schema: verum-pbt-regressions/v1`).

Veritabanını commit edin. Yeni bir klon üzerinde CI'nız, rastgele
üretime geçmeden önce geçmişteki tüm başarısız tohumları yeniden
çalıştırır — test paketi geçmiş hataları *bilir*.

## `@property` özniteliği {#the-property-attribute}

Öznitelik adlandırılmış argümanlar kabul eder:

```verum
@property(runs = 10_000, seed = 0x0123456789abcdef)
fn thorough(x: Int) { ... }
```

| Anahtar | Tür | Varsayılan | Anlam |
|---------|-----|------------|-------|
| `runs` | `Int` | `256` | Pozitif yineleme sayısı. Yalnızca o tek özelliğe uygulanan özellik başına geçersiz kılma (varsayılanı `[test].proptest_cases`). |
| `seed` | `Int` | rastgele | Yürütmeyi tek bir tohuma sabitle. Bu ayarlandığında koşum takımı tam olarak bir yineleme gerçekleştirir ve özelliği etkili biçimde sabit kodlanmış girdili bir `@test`e dönüştürür. CI gerileme kilitlemesi için kullanılır. |

Tıpkı normal bir `@test` gibi atlamak için bir özelliğin üzerine
`@ignore` koyun:

```verum
@ignore(reason = "slow on CI")
@property(runs = 1_000_000)
fn exhaustive(x: Int) { ... }
```

## Reçeteler {#recipes}

### Kodlayıcı-kod çözücü gidiş-dönüşü {#encoder-decoder-round-trip}

```verum
@property
fn json_round_trip(v: Int) {
    let text = json.encode(v);
    let decoded = json.decode<Int>(&text).unwrap();
    assert_eq(decoded, v);
}
```

### Değişme, birleşme ve birim eleman özellikleri {#commutativity-associativity-identities}

```verum
@property fn add_commutative(a: Int, b: Int) { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int) { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                     { assert_eq(a + 0, a); }
```

### Bir referans modele karşı {#against-a-reference-model}

```verum
@property
fn my_sort_matches_stdlib(xs: List<Int>) {
    let mine = my_sort(&xs);
    let ref_ = xs.clone().sort();     // stdlib — güvenilir
    assert_eq(mine, ref_);
}
```

*"Kodumu bir modele karşı test et"* tarzı, birim testlerinin
kaçırdığı hataları yakalar — model belirtimi kapsar, üreteç girdi
uzayını kapsar ve sapma hatanın kendisidir.

### Sınırlı veriler {#bounded-data}

```verum
@property
fn buffer_fits(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = alloc_buffer(len);
    assert_eq(buf.len(), len);
}
```

İyileştirme sınırına dayalı üreteç yalnızca geçerli boyut
aralığını denememizi garanti eder — özel bir
`gen_len_in_range(0, 8192)` yardımcısı gerekmez.

## Tasarım gerekçesi {#design-rationale}

Verum'un PBT uygulaması onlarca yıllık önceki çalışmalardan beslenir:

| Çatı | Ödünç aldığımız şey |
|------|---------------------|
| **QuickCheck** (Haskell, 2000) | Temel fikir: özellikler + rastgele girdiler + küçültme. |
| **Hypothesis** (Python) | Gerileme veritabanı, önce-yeniden-oynat anlambilimi, uç durum yanlılığı, düzeltmede otomatik temizleme. |
| **Hedgehog** (Haskell/F#) | Tümleşik küçültme — küçültmeler ayrı bir `Shrink` tür sınıfı değil, üretilen değerin parçasıdır. "Küçültücü üreteçten saptı" hata sınıfını ortadan kaldırır. |
| **PropTest** (Rust) | Dosya destekli gerileme veritabanı kuralları, gürültü eşiği gerileme algılama. |
| **FastCheck** (JS) | Kısa dize aracılığıyla yeniden oynatma — `-Z test.property_seed=0x…` yeniden oynatma bayrağımız. |

Her satır, bir Verum kullanıcısının *ücretsiz* olarak devraldığı
bir şeydir: üreteç alt sistemi, gerileme veritabanı ve başarısızlık
yeniden oynatma ergonomisi sonradan eklenen kütüphaneler değildir —
doğrudan `verum test` içine yerleşiktir.

## Dikkat edilmesi gerekenler {#gotchas}

- **Yorumlayıcının 100M işlem sınırı PBT çalıştırıcısı içinde
  devre dışı bırakılır.** Sıkı bir iç döngü çalıştıran bir
  kıyaslama veya özellik aksi halde Katman 0 güvenlik sınırına
  takılırdı. CLI çalıştırıcısı bu sınırı hem `verum bench` hem de
  `@property` yürütmesi için kaldırır.
- **`@property` her zaman yorumlayıcıyı kullanır.** CLI'daki `--aot`
  bunu değiştirmez: yerel ikililer yeniden başlatma olmadan yineleme
  başına argüman enjeksiyonunu kabul edemez. Aynı dosyada `@property`
  ve `@test` karıştırmak sorun değildir — `@test` normal şekilde
  `--tier` bayrağına uyar.
- **Yalnızca AST'de görünür sınırlar.** Adlandırılmış bir `N`
  sabitiyle `Int{ it > 0 && it <= N }`, sabit ayrıştırma sırasında
  satır içi açılırsa (inlined) çalışır; aksi halde koşum takımı
  sınırsıza geri düşer. `@property` tarafından kullanılan
  iyileştirmeler için satır içi sabit değerleri (literals) yeğleyin.
- **Küçültmeler açgözlüdür, en iyi (optimal) değil.** Çok büyük
  girdi ağaçları için açgözlü yürüyüş, gerçekten en küçük durumdan
  hala iki küçültme uzakta olan yerel bir minimumda sonlanabilir.
  Küçültme bütçesi başarısız olan özellik başına 500 deneme olarak
  sabitlenmiştir ve `verum test` bunu geçersiz kılmak için bir CLI
  bayrağı kabul etmez.

## İlgili konular {#related}

- **[Araçlar → Test etme](/tr/docs/tooling/testing)** — genel test kılavuzu.
- **[Dil → İyileştirme türleri](/tr/docs/language/refinement-types)** — üretecin okuduğu türler.
- **[Başvuru → Öznitelik kayıt defteri](/tr/docs/reference/attribute-registry)** — `@property` dahil tam öznitelik anlambilimi.
- **[Başvuru → CLI komutları](/tr/docs/reference/cli-commands)** — her `verum test` bayrağı.
