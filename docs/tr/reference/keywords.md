---
sidebar_position: 2
title: Anahtar Sözcükler
description: "Verum'un ayrılmış, bağlanamaz ve bağlamsal anahtar sözcüklerinin eksiksiz 3 katmanlı başvurusu."
locale: "tr"
canonicalId: "reference/keywords"
canonicalSha256: "d34372ffb1a2f2de"
slug: "/tr/docs/reference/keywords"
---

# Anahtar Sözcükler {#keywords}

Verum çekirdek dilbilgisini kompakt tutarken günlük tanımlayıcılara nefes
alacak alan bırakır. Hangi sözcükleri değişken adı olarak kullanabileceğinizi
anlamak **üç katmana** dayanır:

1. **Çekirdek ayrılmış anahtar sözcükler (3)** — `let`, `fn`, `is`. Her yerde ayrılmıştır.
2. **Bağlama konumunda reddedilenler (51 ek; toplam 54 bağlanamaz)** —
   `let <name> = ...`, fonksiyon parametreleri veya desen bağlamalarında düz
   bir değişken olarak bağlanamayan belirteçler (`45` ek `E071` anahtar
   sözcüğü artı `mut`, `ref`, `true`, `false`, `self`, `Self`).
3. **Bağlamsal anahtar sözcükler** — yalnızca belirli dilbilgisi yuvalarında
   özel anlam taşıyan ve başka yerlerde geçerli tanımlayıcı olarak kalan sözcükler.

```verum
// Katman 1 ve Katman 2 — bağlama konumunda reddedilir
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// Katman 3 — sıradan değişken olarak kullanılabilen bağlamsal anahtar sözcükler
let protocol = 6;        // geçerli
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="Tam belirteç eşleşmesi"}
Anahtar sözcükler tam belirteç olarak eşleştirilir. Bir anahtar sözcükle
başlayan herhangi bir daha uzun tanımlayıcı — örneğin `fn_pointer`,
`is_valid`, `view_id` veya `match_count` — her yerde sıradan bir tanımlayıcıdır.
:::

---

## Hızlı Başlangıç {#quick-start}

Verum'un üç çekirdek ayrılmış anahtar sözcüğünü (`let`, `fn`, `is`)
birleşik tür eşleme ve bağlamsal tanımlayıcılarla (`status`, `ready`) birlikte görün:

```verum
type Status is Ready | Busy(Int);

fn describe(s: &Status) -> Text {
    match s {
        Status.Ready => "ready",
        Status.Busy(n) => f"busy:{n}",
    }
}

fn main() {
    // Only let, fn, and is are core vocabulary; contextual names remain usable
    let status = Status.Busy(3);
    let ready = status is Status.Ready;
    assert(!ready);
    assert_eq(describe(&status), "busy:3");
    print(f"keywords ok: {describe(&status)}");
}
```

## Katman 1 — Çekirdek ayrılmış anahtar sözcükler (3) {#tier-1-core-reserved-keywords-3}

Bu üç belirteç Verum sözdiziminin yapısal omurgasını oluşturur ve **hiçbir**
konumda tanımlayıcı olarak kullanılamaz:

| Anahtar sözcük | Rol |
|---|---|
| `let` | Değişken ve desen bağlama (`let x = ...;`). |
| `fn` | Fonksiyon ve üreteç (generator) tanımı (`fn foo() { ... }`, `fn* gen() { ... }`). |
| `is` | Birleşik tür tanımı ayırıcısı (`type T is ...;`) ve desen sınama operatörü (`x is Some(v)`). |

```verum
let fn_pointer = compute;   // geçerli — yalnızca tam belirteç eşleşmesi
let is_ready = true;        // geçerli
```

---

## Katman 2 — Bağlama konumunda reddedilenler (51 ek; toplam 54 bağlanamaz) {#tier-2-refused-in-binding-position-51-additional-54-total-unbindable}

`let`, `fn` ve `is` ile birlikte, etkin ayrıştırıcı
(`crates/verum_fast_parser/src/pattern.rs`) değişken bağlama konumunda
(`let <name> = ...`, fonksiyon parametreleri ve yapıbozumlu desen bağlamaları)
**51 ek belirteci** reddeder; böylece **toplam 54 bağlanamaz tanımlayıcı** oluşur.

### 45 ek `E071` anahtar sözcüğü {#45-additional-e071-keywords}

Aşağıdaki 45 sözcükten (veya yukarıdaki 3 Katman 1 anahtar sözcüğünden —
**toplamda 48 `E071` sözcüğü**) herhangi birini bağlamaya çalışmak
`error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here`
hatasıyla başarısız olur:

| Kategori | Anahtar sözcükler |
|---|---|
| **Denetim akışı (9)** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Bağlamalar, tür dönüşümleri ve desenler (6)** | `as`, `in`, `move`, `checked`, `view`, `with` |
| **Bildirimler ve görünürlük (8)** | `type`, `where`, `mount`, `const`, `static`, `pub`, `public`, `private` |
| **Eşzamansızlık, hatalar ve temizlik (7)** | `async`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally` |
| **Güvenlik, FFI ve enjeksiyon (4)** | `unsafe`, `ffi`, `extern`, `inject` |
| **Türler, doğrusallık ve özyineleme (8)** | `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `unknown`, `typeof` |
| **Doğrulama ve aşamalandırma (3)** | `decreases`, `quote`, `lift` |

:::warning{title="E071 hatasını tetikleyen günlük İngilizce sözcükler"}
Değişken veya döngü bağlamalarını adlandırırken yukarıdaki tabloda yer alan
kısa İngilizce adlara ve sıfatlara dikkat edin: `view`, `checked`, `match`,
`in`, `as`, `async`, `move`, `type`, `where`, `with`, `try`, `mount`, `lift`,
`quote`, `linear`, `unknown` ve tüm denetim akışı anahtar sözcükleri (`if`,
`else`, `for`, `while`, `loop`, `break`, `continue`, `return`) bağlama
konumunda `E071` hatası verir. Bunları açıklayıcı bir ad veya son ek ile
yeniden adlandırın (örneğin `view_slice`, `is_checked`, `entry`, `kind`).
:::

### 6 özel bağlama, hazır değer ve alıcı belirteci {#6-special-binding-literal-and-receiver-tokens}

Altı ek sözcük çözümleyici belirteci, kendilerine özgü desen, hazır değer veya
alıcı anlamlarına sahip oldukları için düz değişken olarak bağlanamaz:

| Belirteç | Neden düz bir değişken bağlayamaz |
|---|---|
| `mut` | Değiştirilebilir bağlama niteleyicisi (`let mut x = 1;`); kendisinden sonra bir tanımlayıcı bekler. |
| `ref` | Referansla bağlama niteleyicisi (`let ref x = v;`); kendisinden sonra bir tanımlayıcı bekler. |
| `true` | Mantıksal hazır değer; değişken bağlaması yerine hazır değer deseni olarak ayrıştırılır. |
| `false` | Mantıksal hazır değer; değişken bağlaması yerine hazır değer deseni olarak ayrıştırılır. |
| `self` | Metot alıcı değeri ve geçerli modül yolu bölümü; bir `let` bağlama deseni değildir. |
| `Self` | `protocol` ve `implement` blokları içinde gerçekleyen tür; bir `let` bağlama deseni değildir. |

```verum
// 6 belirtecin tamamı düz `let` bağlama konumunda başarısız olur:
// let mut = 1;     // `mut` sonrasında bağlama adı bekler
// let ref = 1;     // `ref` sonrasında bağlama adı bekler
// let true = 1;    // çürütülebilir hazır değer deseni (E429)
// let self = 1;    // desende beklenmeyen `self`
// let Self = 1;    // desende beklenmeyen `Self`
```

---

## Katman 3 — Bağlamsal anahtar sözcükler {#tier-3-contextual-keywords}

Bağlamsal anahtar sözcükler, anahtar sözcük anlamlarını yalnızca kendilerini
bekleyen dilbilgisi yuvalarında alırlar. İki gruba ayrılırlar: desen
ayrıştırıcısının bağlama adı olarak kabul ettiği özel sözcük çözümleyici
belirteçleri ve sözcük çözümleyici için sıradan `Ident` belirteçleri olan,
yalnızca ayrıştırıcıya özgü bağlamsal tanımlayıcılar.

### Bağlamsal sözcük çözümleyici anahtar sözcükleri (58 belirteç) {#contextual-lexer-keywords-58-tokens}

Bu 58 belirteç `crates/verum_lexer/src/token.rs` içinde tanımlanmıştır ve
`crates/verum_fast_parser/src/pattern.rs` tarafından bağlama konumunda kabul
edilir:

| Grup | Anahtar sözcükler |
|---|---|
| **Görünürlük (2)** | `internal`, `protected` |
| **Modüller ve bildirimler (12)** | `module`, `link`, `implement`, `protocol`, `extends`, `context`, `using`, `provide`, `layer`, `pattern`, `cog`, `super` |
| **Niteleyiciler ve aşamalandırma (4)** | `pure`, `volatile`, `meta`, `stage` |
| **Eşzamansızlık, akışlar ve liste kavramları (9)** | `await`, `spawn`, `select`, `nursery`, `recover`, `yield`, `stream`, `set`, `gen` |
| **Sözleşmeler ve doğrulama (4)** | `requires`, `ensures`, `invariant`, `result` |
| **Kanıt DSL'i ve niceleyiciler (18)** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies` |
| **Yerleşik kanıt taktikleri (9)** | `auto`, `blast`, `simp`, `smt`, `ring`, `field`, `omega`, `trivial`, `assumption` |

:::note{title="Deyim ve yan tümce başlatıcıları için ifade konumu uyarısı"}
Yukarıdaki 58 belirtecin tamamı `pattern.rs` içindeki desen ayrıştırmasını
geçse de, bir dizi bildirim ve yan tümce başlatıcısı — `await`, `axiom`,
`corollary`, `implement`, `lemma`, `module`, `provide`, `pure`, `theorem` ve
`using` — yalın birincil ifadeler olarak **ayrıştırılmaz**; `spawn`, `yield`,
`forall` ve `exists` ise bir ifadenin başında göründüklerinde kendi ifade
biçimlerini başlatırlar. Bu 14 sözcüğü yerel değişken adı olarak kullanmaktan
kaçının; `protocol`, `context`, `meta`, `result`, `layer`, `pattern`, `field`,
`stage`, `link`, `set`, `gen`, `stream`, `select`, `nursery`, `recover`,
`internal`, `protected`, `volatile`, `cases`, `proof`, `ring`, `auto` ve
`requires` gibi günlük bağlamsal adlar hem bağlama hem de ifade olarak sorunsuz
çalışır.
:::

Önemli bağlamsal belirteçler hakkında notlar:

- **`cog`**: kurallı (canonical) kök modül anahtar sözcüğü (`cog.math.Vector`,
  `public(cog)`). Sözcük çözümleyici, aynı `TokenKind::Cog` belirtecini üreten
  bir uyumluluk takma adı olarak `crate` sözcüğünü de kabul eder; ancak
  kurallı Verum yazımı `cog`'dur.
- **`link`**: `mount_stmt` içinde `mount` için kabul edilen eşanlamlıdır; yeni
  kodda `mount` tercih edin.
- **`layer`**: `provide` deyimlerini birleştirilebilir bağlam katmanları halinde
  gruplar (`layer AppLayer { provide Db = db; }`, `layer Full = DbLayer + LogLayer;`).
- **`volatile`**: bellek eşlemeli G/Ç (memory-mapped I/O) için işaretçi türü
  niteleyicisi (`*volatile UInt32`, `*volatile mut UInt32`).
- **`set`, `gen`, `stream`**: kavrama (comprehension) ve akış önekleri
  (`set{x for x in xs}`, `gen{x for x in xs}`, `stream[0..100]`); arkalarından
  `{` veya `[` gelmediği sürece sıradan tanımlayıcı olarak kullanılabilirler.
- **`select`, `nursery`, `calc`**: arkalarından `{` (veya seçenekler ve `{`)
  geldiğinde ifade biçimi, aksi durumda ise sıradan tanımlayıcıdırlar (örneğin
  `select(fd)`).
- **`result`**: `ensures` son koşulları içinde dönüş değerini ifade eder ve
  başka yerlerde yasal bir yerel değişken adı olmayı sürdürür.

### Yalnızca ayrıştırıcıya özgü bağlamsal tanımlayıcılar {#parser-only-contextual-identifiers}

Bu sözcükler sözcük çözümleyici için **sıradan tanımlayıcılardır** (`TokenKind::Ident`).
Ayrıştırıcı bunları yazılışlarına göre yalnızca tek bir belirli sözdizimsel
konumda denetler; bu nedenle başka her yerde tamamen kısıtlamasız değişken,
parametre ve fonksiyon adlarıdır:

| Sözcük | Anahtar sözcük gibi davrandığı dilbilgisi yuvası |
|---|---|
| `default` | `implement` blokları içinde geçersiz kılınabilir öğe niteleyicisi (`default fn fmt(&self) -> Text`). |
| `codata` | Kayıt biçimli koindüktif tür tanımı (`type Str<A> is codata { head: A, tail: Str<A> };`). |
| `impl` | Statik protokol türlerinde `implement` için bağlamsal takma ad (`fn f(x: impl Display)`). |
| `biased` | Öncelik sıralı `select` ifadesi (`select biased { ... }`). |
| `on_cancel` | Bir `nursery` bloğuna eklenen iptal işleyicisi (`nursery { ... } on_cancel { ... }`). |
| `tactic` | Özel kanıt taktiği bildirimi (`tactic my_tactic(...) { ... }`). |
| `from` | `obtain`, `corollary` ve teorem sözleşmelerinde öncül veya tanık kaynağı. |
| `given` | `theorem` ve `lemma` bildirimlerinde hipotez yan tümcesi. |
| `ghost` | `theorem` ve `lemma` bildirimlerinde yalnızca kanıta özgü silinen sözleşme yan tümcesi öneki. |
| `some` | Varoluşsal tür öneki (`some I: Iterator<Item = Int>`). |
| `dyn` | Dinamik protokol nesnesi tür öneki (`dyn Display`). |
| `universe` | Genel türlerde evren düzeyi parametresi (`fn retain_at<universe u>(value: Type(u)) -> Type(u)`). |
| `Type` | Tür evreni (`Type`, `Type(0)`, `Type(u)`) ve cins (kind) ek açıklaması (`F: Type -> Type`). |
| `Prop` | Kanıttan bağımsız önermeler evreni (`Prop : Type(1)`). |
| `Level` | Evren düzeyi cins ek açıklaması (`u: Level`). |
| `max` | Evren düzeyi maksimumu (`Type(max(u, v))`). |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // `implement` dışında sıradan tanımlayıcı
let tactic = "greedy";  // taktik bildirimleri dışında sıradan tanımlayıcı
let from = 0;           // kanıt yan tümceleri dışında sıradan tanımlayıcı
```

---

## Yerleşik prelude varyant belirteçleri (4) {#built-in-prelude-variant-tokens-4}

`Maybe<T>` ve `Result<T, E>` desenleri ile ifadelerinin belirsizlik olmadan
doğrudan ayrıştırılabilmesi için dört büyük harfli prelude varyant adı da
`crates/verum_lexer/src/token.rs` içinde özel belirteçler olarak çözümlenir:

```
Some    None    Ok    Err
```

Birlikte ele alındığında, sözcük çözümleyicinin `TokenKind` sıralı türü toplam
**116** anahtar sözcük ve varyant belirteci tanımlar: **3** çekirdek ayrılmış +
**51** ek bağlanamaz + **58** bağlamsal sözcük çözümleyici anahtar sözcüğü +
**4** prelude varyant belirteci.

---

## Anahtar sözcük olmayan belirteçler {#tokens-that-are-not-keywords}

Diğer dillerden tanıdık gelen bazı simgeler ve sözcükler Verum'da anahtar
sözcük **değildir**:

- **`!`**: ifade konumunda operatör belirteci (mantıksal DEĞİL) ve tür
  konumunda never/bottom türü (`fn diverge() -> !`). Verum'da `!` sonekli
  makrolar yoktur.
- **`null`**: anahtar sözcük değildir. Güvenli kodda `Maybe.None`, ham
  işaretçiler için ise `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()`
  kullanın.
- **`Pi`**: anahtar sözcük değildir. Bağımlı fonksiyonlar sıradan `fn`
  bildirimleri olarak yazılır (`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`).
- **`imax`**: evren düzeyi ifadelerinde desteklenmez (`max(u, v)` kullanın).
- **`struct`, `enum`, `trait`**: Verum anahtar sözcükleri değildir — Verum
  birleşik `type Name is ...;` tanımlarını kullanır (`type Point is { ... };`,
  `type Option<T> is None | Some(T);`, `type Display is protocol { ... };`).

---

## Dilbilgisi başvurusu {#grammar-reference}

Yetkili anahtar sözcük üretimleri [Dilbilgisi (EBNF)](/tr/docs/reference/grammar-ebnf)
belirtiminde yer alır:

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## Ayrıca bkz. {#see-also}

- **[Dilbilgisi (EBNF)](/tr/docs/reference/grammar-ebnf)** — tam sözlüksel ve sözdizimsel üretimler.
- **[Sözdizimi](/tr/docs/language/syntax)** — Verum sözdizimine rehberli tur.
- **[Operatörler](/tr/docs/reference/operators)** — operatör önceliği ve birleşmeliliği.
- **[Yerleşik Fonksiyonlar](/tr/docs/reference/builtins)** — `!` olmadan derleyici tarafından sağlanan fonksiyonlar.
