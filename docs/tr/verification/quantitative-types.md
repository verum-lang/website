---
sidebar_position: 22
title: "Nicel Türler (Atkey QTT)"
description: "Verum dokümantasyonu: Nicel Türler (Atkey QTT)."
locale: "tr"
canonicalId: "verification/quantitative-types"
canonicalSha256: "1d5cce058c71187d"
slug: "/tr/docs/verification/quantitative-types"
---

# Nicel Türler — Verum’da Atkey QTT {#quantitative-types-atkey-qtt-in-verum}

> Verum’daki her bağlayıcı, gövdesinin bağlı değişkeni kaç kez
> kullanabileceğini denetleyen bir **nicelik (quantity)** `q ∈ {0, 1, ω}`
> bildirebilir. Üç düzey — *silinmiş* (0), *doğrusal* (1), *kısıtsız* (ω) —
> hayalet indisleri, yetki izlemeyi, dosya tanıtıcısı doğrusallığını ve
> sıfır maliyetli hayalet durumunu kapsayan tek bir tür sistemi sunar.


---

## Hızlı başlangıç {#quick-start}

Tek tüketimli kaynak sahipliğini, bir değeri yeni bir makbuz döndüren tüketici bir işleve taşıyarak modelleyin:

```verum
/// Linear-style single-consumption token: consuming `Ticket` yields a receipt once.
type Ticket is { id: Int };
type Receipt is { ticket_id: Int };

fn redeem(ticket: Ticket) -> Receipt {
    Receipt { ticket_id: ticket.id }
}

fn main() {
    let t = Ticket { id: 701 };
    let r = redeem(t);
    assert_eq(r.ticket_id, 701);
    print(f"quantitative token redeemed: receipt #{r.ticket_id}");
}
```

## 1. Üç nicelik {#1-the-three-quantities}

Atkey 2018 / McBride 2016 Nicel Tür Kuramı (Quantitative Type Theory),
bağlayıcıları üç **kaynak sınıfına** ayırır:

| Nicelik | Yüzey | Kullanım sayısı | Çalışma zamanı varlığı | Kullanım alanı |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | tam olarak 0 | silinmiş | hayalet indisler, hayalet durum, yalnızca belirtim parametreleri |
| `One` | `@quantity(1)` | tam olarak 1 | çalışma zamanında mevcut | dosya tanıtıcıları, muteksler, yetkiler, işlemler |
| `Many` | `@quantity(omega)` | herhangi bir (≥0) | çalışma zamanında mevcut | standart işlevsel programlama varsayılanı |

Verum’un çekirdek varsayılanı `Many`’dir — açık bir nicelik açıklaması
olmadığında bir bağlayıcı kısıtsızdır, dolayısıyla mevcut tüm kodlar
çalışmaya devam eder. Nicelik *isteğe bağlıdır*; doğrusallığa ihtiyaç
duymayan kullanıcılar hiçbir ergonomik vergi ödemez.

---

## 2. Yüzey biçimleri {#2-surface-forms}

### 2.1 `@quantity(...)` türlenmiş özniteliği {#2-1-quantity-typed-attribute}

Kanonik biçim, bir parametrenin önüne eklenen `@quantity(...)`
özniteliğidir:

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

`@quantity` öznitelik ayrıştırıcısı tarafından kabul edilen üç yüzey biçimi:

| Biçim | Örnek | İndirgeme |
|---|---|---|
| Tam sayı değişmezi | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| Yol tanımlayıcısı | `@quantity(omega)`, `@quantity(linear)`, `@quantity(erased)` | `Quantity.parse` ile ayrıştırılır |
| Dizge değişmezi | `@quantity("omega")` | `Quantity.parse` ile ayrıştırılır |

`Quantity.parse` tarafından tanınan takma adlar:

| Yazım | Şuna çözümlenir |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

Bilinmeyen yazımlar (`@quantity(2)`, `@quantity(affine)`,
`@quantity(infinity)`) sessizce başka bir niceliğe zorlanmak yerine
`QuantityAttr::from_attribute` tarafından **reddedilir** (`Maybe.None`
döndürerek).

### 2.2 Reddetme yolları {#2-2-reject-paths}

| Girdi | Sonuç |
|---|---|
| `@quantity(2)` | reddedilir — `2`, `{0, 1, omega}` içinde değil |
| `@quantity(affine)` | reddedilir — `affine` *tür düzeyi* bir değiştiricidir (bkz. §6), ancak Atkey QTT’de bağlayıcı niceliği değildir |
| `@quantity` (argümansız) | reddedilir — gerekli argüman eksik |
| `@quantity(0, 1)` | reddedilir — tam olarak bir argüman gereklidir |
| `@inline(0)` | etkisiz — öznitelik adı `quantity` olmadığı için `from_attribute` `Maybe.None` döndürür |

Yukarıdaki her reddetme yolu, derleyicinin öznitelik işleme test
paketindeki ayrıştırıcı test fikstürleriyle kapsanmaktadır; bu nedenle
yeni bir takma ad eklemek (veya yeni bir biçim kabul etmek) hem bir kod
değişikliği hem de eşlik eden bir test gerektirir.

---

## 3. Çözümlü örnekler {#3-worked-examples}

### 3.1 Dosya tanıtıcısı doğrusallığı (q=1) {#3-1-file-handle-linearity-q-1}

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f tam olarak bir kez kullanıldı — GEÇERLİ
    bytes
}

// QTT kullanım denetleyicisi tarafından işaretlenir (`ViolationKind::OverUse`):
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse — f iki kez kullanıldı
    (a, b)
}

// QTT kullanım denetleyicisi tarafından işaretlenir (`ViolationKind::UnderUse`):
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse — f'ye hiç başvurulmadı
}
```

### 3.2 Hayalet genişlik (q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width derleme zamanı `meta` parametresidir (otomatik olarak Quantity::Zero) —
    // türde kullanılır, üretilen koddan tamamen silinir.
    sha256_of(buf)
}

// QTT kullanım denetleyicisi tarafından işaretlenir (`ViolationKind::ErasedUsedAtRuntime`):
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime — Width q=0'a sahiptir
                                   // ve değer düzeyi (hesaplamalı) bir konumda
                                   // görünemez.
}
```

### 3.3 Varsayılan (q=ω) {#3-3-default-q-ω}

```verum
// Kısıtsız — hiç açıklama olmamasıyla eşdeğer.
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// Varsayılan (açıklama yok) da q=ω'dır. Mevcut işlevler yasal kalır:
public fn id<T>(x: T) -> T { x }    // x örtük q=ω'ya sahiptir
```

### 3.4 Karma nicelikler {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // silinmiş
    @quantity(1) capability:      Capability, // doğrusal
    @quantity(omega) message:     Message,    // kısıtsız
) -> NewState {
    consume(capability);                       // doğrusal: bir kez kullanılır
    log(message);                              // ω: herhangi bir sayı
    log(message);                              // (hala yasal)
    next(message)                              // (ve yeniden)
}
```

---

## 4. Uygulama ve ön yüz davranışı {#4-enforcement-current-behavior-and-design}

:::warning{title="Ön yüz kaydı ve tavsiye niteliğinde kullanım denetimi"}

`@quantity`, ayrıştırıcının bilinen öznitelikler tablosuna
(`crates/verum_fast_parser/src/attr_validation.rs`) kayıtlıdır; bu yüzden
`@quantity(...)` bilinmeyen öznitelik uyarısı (`W0400`) tetiklemez. Uygulama
sınırları şunlardır:

- **Hedef yerleşimi `attr_validation.rs` içinde kısıtsızdır.**
  `@quantity(...)` özniteliğini parametre olmayan bir öğeye yerleştirmek
  öznitelik doğrulaması tarafından reddedilmez.
- **Tanınmayan argümanlar `Quantity::Omega`’ya geri düşer.**
  `QuantityAttr::from_attribute` (`crates/verum_ast/src/attr/typed.rs`)
  bilinmeyen yazımlar veya yanlış argüman sayısı için `Maybe::None` döndürür;
  tür çıkarımı `extract_quantity_from_attrs` işlevini
  (`crates/verum_types/src/infer/helpers.rs`) çağırdığında, geçerli biçimde
  ayrıştırılmış bir `@quantity(...)` olmayan bir parametre derlemeyi
  durdurmadan varsayılan olarak kısıtsız (`Quantity::Omega`) olur.
- **Yalın sayısal biçimler ayrıştırılmaz.** `@0` ve `@1`, ayrıştırıcıda
  `error<E013>: invalid attribute: missing attribute name after @` ile
  başarısız olur; `@quantity(...)` öznitelik biçimini kullanın.
- **Gövde kullanım denetimi tavsiye niteliğinde uyarılar yayar.** İşlev
  gövdesi tür çıkarımından sonra (`crates/verum_types/src/infer/modules/function_scope.rs`),
  derleyici `meta` genel parametrelerini `Quantity::Zero` olarak ve normal
  parametreleri `@quantity(...)` üzerinden kaydeder, deyimleri ve kuyruk
  ifadelerini dolaşır (`walk_stmt_for_qtt_usage` ve `qtt_walker::walk_expr`)
  ve kullanımı `verum_types::qtt_usage::check_usage` ile doğrular. İhlaller
  (`OverUse`, `UnderUse`, `BranchDisagreement`, `ErasedUsedAtRuntime`) kesin
  derleme hataları yerine tavsiye niteliğinde izleme uyarıları olarak yayılır.
:::

Dahili olarak `verum_types::ty::Quantity`, `Type::Quantified { inner, quantity }`
yanında `Zero`, `One`, `Omega`, `AtMost(n)` ve `Graded(n)` değerlerini temsil
eder. `crates/verum_types/src/qtt_usage.rs` içindeki tek başına kullanım
izleyici McBride 2016’yı izler: sıralı birleşim gözlemlenen çalışma zamanı
sayılarını toplar, dallanmalı birleşim (`if` / `match`) kollar arasındaki en
kötü durum maksimumunu alır ve `assert_branches_agree`, doğrusal (`One`)
bağlamaların her dalda aynı sayıda tüketildiğini denetler.

---

## 5. Diğer tür sistemi özellikleriyle etkileşim {#5-interaction-with-other-type-system-features}

### 5.1 İyileştirme alt türleri {#5-1-refinement-subtypes}

Nicelik, iyileştirme alt türleriyle dikey (ortogonal) olarak birleşir —
nicelik *kullanım sayısını* izlerken iyileştirme *değer yüklemini* izler.
İkisi de aynı bağlayıcıyı süsleyebilir:

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

İyileştirme denetimi (`verum_kernel` içindeki `K-Refine`) ve QTT kullanım
dolaşımı (`verum_types::qtt_usage`), etkileşime girmeden aynı AST düğümü
üzerinde çalışır.

### 5.2 Doğrusal yetkinin iyileştirilmesi {#5-2-refinement-of-the-linear-capability}

İyileştirmeli bir `q=1` yetkisi, kullanım yerini daha da daraltır:

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

Doğrusal disiplin işlemin *tam olarak bir kez* tüketilmesini sağlar (çifte
harcama yok); iyileştirme ise girişte durumun `TxState.Open` ve çıkışta
`TxState.Closed` olmasını sağlar. Verum’un birleşimi, F\* ve Liquid
Haskell’in ayrı ayrı yaptıklarını bir arada sunar.

### 5.3 CBGR bellek güvenliği {#5-3-cbgr-memory-safety}

Nicel türler CBGR’yi farklı bir katmanda tamamlar:
CBGR *zamansal* bellek güvenliğini (serbest bırakma sonrası kullanım yok)
dayatır; nicelik ise *kaynak* disiplinini (tam olarak bir kez kullan)
dayatır. Bir işlev hem bir CBGR referansı hem de doğrusal bir değer
alabilir:

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 Bağlam sistemi {#5-4-context-system}

Nicelik, `using [...]` bağlam sisteminden **bağımsızdır**.
Doğrusal bir bağlayıcı, bağlama bağlı bir işlev çağrısından gelebilir:

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

Çalışma zamanı bağlam grafiği, bağlayıcı doğrusallık grafiğinden tamamen
ayrıdır.

---

## 6. `affine` / `linear` tür düzeyi değiştiricilerinden farkı {#6-difference-from-affine-linear-type-level-modifiers}

Verum’un doğrusallıkla ilgili, karıştırılması kolay *iki* yüzeyi vardır:

| Yüzey | Katman | Ayrıntı düzeyi | Neyi izler |
|---|---|---|---|
| `type affine Foo is { ... };` (veya `type linear`) | tür bildirimi | tür başına | `Foo` türündeki değerlerin en fazla bir kez / tam olarak bir kez tüketilebilir olduğu |
| `fn f(@quantity(1) x: T)` | bağlayıcı başına | parametre başına | `x`’in bu özgül bağlamasının tam olarak bir kez olduğu |

Tür düzeyi değiştirici (`type affine Foo` veya `type linear Foo`),
*türün yıkım sözleşmesini* kısıtlar — afin bir türün her değeri yaşam
süresi boyunca aynı "en fazla bir kez" kuralını taşır.

Bağlayıcı düzeyi nicelik (bu sayfadaki `@quantity(N)`), *bu özgül kullanım
yerini* kısıtlar — aynı işlevin farklı parametreleri, türleri özdeş olsa
bile farklı niceliklere sahip olabilir.

İki yüzey **ortogonaldir** — bir işlev, afin türlenmiş bir argümanı `q=ω` ile
alabilir (işlev değeri serbestçe kullanır; *çağıran* yine küresel olarak en
fazla bir kez kuralını sağlamak zorundadır) veya afin olmayan bir türü `q=1`
ile alabilir (bu işlevdeki bu özgül görünüm doğrusaldır; bu türdeki değerlerin
diğer çağrı yerleri kısıtlanmaz).

---

## 7. CLI iş akışı {#7-cli-workflow}

```bash
verum check                          # @quantity(...) özniteliğini ayrıştırır ve çıkarım sonrası QTT kullanım dolaşımını çalıştırır
verum verify                         # projedeki sözleşmeler ve iyileştirmeler üzerinde biçimsel doğrulama çalıştırır
verum verify src/main.vr             # tek bir .vr dosyasını doğrular
verum audit --epsilon                # @enact (Actic) nicelikten bağımsızdır
```

`verum audit --kernel-rules`, `verum_kernel` tarafından gerçekleştirilen
38 çıkarım kuralını sıralar; nicelik kullanım denetimi ayrı bir çekirdek
çıkarım kuralı değil, `verum_types::qtt_usage` içinde bir tür denetleyicisi
geçişi olarak yer alır.

---

## 8. Okuma listesi {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — Verum’un yüzeyinin izlediği QTT kalkülüsü.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — gövde düzeyi doğrusallık
  uygulamasının kullandığı `q ∈ {0, 1, ω}` işlemsel ele alışı ve örüntü
  bağlama kuralları.
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  — bağımlı türlerle etkileşim.
- Mai, Y. 2017. *On Strict Linearity.* — Verum’un varsayılan olarak
  benimsediği doğrusallık disiplini (kesin olarak q=1, afine gevşetme yok).

---

## 9. Verum hakkında ileri okuma {#9-further-verum-reading}

- [Güvenilir çekirdek](trusted-kernel.md) — gövde düzeyi nicelik
  denetimiyle tümleşen çekirdek düzeyi değişmez katmanı.
- [İyileştirme yansıtması](refinement-reflection.md) — iyileştirme alt
  türleri nicelikle ortogonal biçimde eşleşir.
- [CBGR](../language/cbgr.md) — çalışma zamanı bellek güvenliği; farklı bir
  katmanda niceliği tamamlar.
