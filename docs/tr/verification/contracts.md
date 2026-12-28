---
sidebar_position: 4
title: Sözleşmeler
description: "Verum belgeleri: Sözleşmeler."
locale: "tr"
canonicalId: "verification/contracts"
canonicalSha256: "a36631c539087c01"
slug: "/tr/docs/verification/contracts"
---

# Sözleşmeler {#contracts}

Sözleşmeler, işlevlere ve döngülere ön koşullar, son koşullar ve değişmezler ekler. "Bunun geçerli olduğunu düşünüyorum" ile "derleyici bunun geçerli olduğunu kanıtladı" arasındaki köprüdür.

:::note{title="verum check SMT yükümlülüğü geçişini çalıştırmaz"}
`verum check` tür denetimi yapar ve statik olarak çözemediği her şey için çalışma zamanı iddiasına (runtime assertion) geri döner — çözücüyü çağırmaz, dolayısıyla herhangi bir türden sözleşme hatası bildiremez. `requires`/`ensures`/iyileştirme yükümlülüklerini SMT aracılığıyla çözen ve bunlar üzerinde hata verebilen özel giriş noktası `verum verify` komutudur. Bir sözleşme ihlalini görmeye çalışıyor ve `verum check` hiçbir şey bildirmiyorsa, bu beklenen bir durumdur — `verum verify` komutuna başvurun.
:::

## Sözleşme biçimi seçimi {#choosing-a-contract-form}

| Biçim | Eklendiği yer | En uygun kullanım alanı |
|---|---|---|
| İyileştirme türü (`Int { self != 0 }`) | Tür tanımı veya parametre | Değerin geçirildiği veya saklandığı her yerde onunla birlikte taşınan değişmezler |
| `requires` | İşlev imzası | Birden fazla argümanı ilişkilendiren ön koşullar (ör. `lo <= hi`, `idx < xs.len()`) |
| `ensures` | İşlev imzası | `result` üzerindeki son koşullar ve girdilerle ilişkiler |
| `old(expr)` | `ensures` içinde | Değiştirilmiş çağrı sonrası durumu çağrı öncesi durumla ilişkilendirme (ör. `self.len == old(self.len) + 1`) |
| `invariant` / `decreases` | `while` / `for` döngüleri ve özyineleme | Tümevarımlı döngü özellikleri ve iyi-kurulu sonlanma ölçüleri |

## Hızlı başlangıç — geçiş ve karşı örnek {#quick-start}

Bir ön koşul ve son koşulla bir işlev yazın, ardından SMT çözücünün
yükümlülüğü kanıtlaması (veya çürütmesi) için `verum verify` çalıştırın:

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

`verum verify` çalıştırmak, `hi >= 0` koşulunu sağlayan tüm girdiler
üzerinde son koşulu kapatır:

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

`else if` dalını bozarsanız (`if x < 0 { 0 } else { x }`), çözücü
sessiz bir çalışma zamanı hatası yerine somut bir karşı örnek üretir:

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### Çalıştırılabilir sözleşme denetimi {#runnable-contract-check}

Doğrulayıcının çalıştırmadan önce denetlediği `requires` ve `ensures` tümcecikleriyle korunan bir işlevi çalıştırın:

```verum
/// Function contracts with `requires`, `ensures`, and a verified integer bound.
fn withdraw(balance: Int, amount: Int) -> Int
    requires balance >= 0 && amount >= 0 && amount <= balance
    ensures result >= 0 && result == balance - amount
{
    balance - amount
}

fn main() {
    let left = withdraw(500, 125);
    assert_eq(left, 375);
    print(f"contract verified: remaining balance = {left}");
}
```

## Bir bakışta tümcecik sözdizimi {#clause-syntax-at-a-glance}

Verum, sözleşme tümceciklerini eşdeğer iki biçimde kabul eder.

**Yalın biçim** — her tümcecik anahtar sözcüğü virgülle ayrılmış bir veya daha
fazla yüklem (`grammar/verum.ebnf` içinde `requires_clause` / `ensures_clause`)
başlatır. Anahtar sözcüğü kendi satırında yinelemek, standart kitaplık boyunca
ve `vcs/specs/L1-core/proof/contracts/` altındaki VCS uyumluluk belirtimlerinde
kullanılan gelenektir:

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

Tek bir `requires` veya `ensures` tümceciği üzerinde virgülle ayrılmış listeler
(ör. `requires pre1, pre2` veya `ensures post1, post2`) aynı kural tarafından
ayrıştırılır ve aynı biçimde mantıksal birleştirilir (conjoined).

**`where` biçimi** — son koşullar (`where ensures expr`) için kabul edilir:

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

`where requires` ifadesinin ayrıştırılmadığını unutmayın — ön koşulları her
zaman imzada yalın `requires` anahtar sözcüğüyle yazın.

## `requires` — ön koşullar {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Birden fazla ön koşul için `requires` anahtar sözcüğü yinelenebilir ya da tek bir
`requires` tümceciği üzerinde yüklemler virgülle ayrılabilir:

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Anlambilimsel olarak `requires` tümcecikleri çağrılan gövdesi doğrulanırken
hipotez olarak varsayılır ve çağıranlardan beklenen ön koşulu ifade eder.

:::note{title="Mevcut çağıran tarafı yaptırım sınırı"}
`verum verify` çağrılan gövdesini denetlerken `requires` tümceciklerini varsayar;
ancak keyfi çağrı noktalarında `requires` tümceciklerinin çağıran tarafında
çözümlenmesi henüz tekdüze biçimde zorlanmamaktadır. Anında çağrı noktası reddi
gerektiğinde, doğrudan parametreye bir iyileştirme türü ekleyin (örneğin
`b: Int { self != 0 }`) veya çağrıyı açıkça koruyun.
:::

Ön koşullar, iyileştirme türleri ile doğal biçimde birleşir. Yukarıdaki örnek şununla eşdeğerdir:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Ön koşul tek bir parametreyle ilgili olduğunda iyileştirme biçimini; birden fazla parametreyi kapsadığında veya dış duruma başvurduğunda `requires` tümceciğini yeğleyin:

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — son koşullar {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Her `ensures` tümceciği virgülle ayrılmış bir veya daha fazla mantıksal
(boolean) ifade kabul eder; `ensures` anahtar sözcüğünü yinelemek tüm son
koşulları mantıksal olarak birleştirir. `result`, dönüş değerine başvurur.

## Döngü `invariant` ve `decreases` {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** girişte ve her yinelemeden sonra geçerlidir.
- **`decreases`** her yinelemede kesin olarak azalan iyi temellendirilmiş (well-founded) bir ölçüdür — sonlanmayı kanıtlar.

Açık bir `decreases` olmadığında, derleyici döngü biçiminden (`i += 1` ile `while i < n`) bir tane çıkarmaya çalışır. Çıkarım başarısız olduğunda onu siz sağlarsınız.

## `throw` ve hata çerçevesi {#throw-and-the-error-frame}

`throws(E)` içeren bir işlev, hata durumları için de bir sözleşme üstlenir:

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## Sözleşmelerde `forall` / `exists` {#forall-exists-in-contracts}

Sınırlı niceleyiciler birinci sınıf öğelerdir:

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

Sınırsız niceleyicilere (`forall i: Int. ...`) izin verilir ancak kanıt başarımını düşürebilir; çözücü çoğu zaman tetikleyicilere (trigger) gereksinim duyar.

## `old()` — önceki duruma başvurma {#old-referring-to-prior-state}

Durumu değiştiren yöntemlerin son koşullarında `old(self.field)`, alanın çağrı girişindeki değerine başvurur:

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## Sözleşme kalıtımı {#contract-inheritance}

Bir protokol sözleşmeler bildirebilir; gerçeklemeler bunları sağlamak zorundadır:

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Maybe.Some(_) => self.len() == old(self.len()) - 1,
            Maybe.None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

Her `implement Stack<T> for X` bildiriminin sözleşmeleri sağlaması zorunludur; derleyici her gerçekleme için yöntem başına bir yükümlülük üretir.

## Belge olarak sözleşmeler {#contracts-as-documentation}

Doğrulamadan geçen sözleşmeler aynı zamanda belge işlevi görür. Belge oluşturma aracı (`verum doc`) bunları üretilen başvuru belgesine çıkarır:

```verum
/// Transfers `amount` from `from` to `to`, assuming both accounts
/// are distinct and `from` has sufficient balance.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## Ayırma mantığı (seçili durumlar) {#separation-logic-selected-cases}

Ayırma iddiaları (separation assertions), yığın (heap) hücrelerinin tam sahipliğini ve ayrık birleşimini ifade eder. Açık SMT API'si `verum_smt::separation_logic::SepLogicEncoder`'dır. İddialar arasındaki gerektirmeleri denetler; tek başına bir işlev gövdesinin bellek erişimlerini kanıtlamaz veya yeniden oynatılabilir bir çekirdek sertifikası sağlamaz. Kaynak çağrıları bildirilen anlamlarını korur; bir işlev adı uzamsal (spatial) anlambilimi seçmez.

Desteklenen çekirdek; boş yığınları, tekil sahipliği, ayırıcı birleşimi (separating conjunction) ve kapsamlı skaler mantığı kapsar. Genel dizi bölümleri ve özyinelemeli yerleşimler bu kodlayıcı tarafından kurulmaz. Kesin anlambilim, desteklenmeyen durumlar ve kaynak tümleştirme sınırı için [Ayırma mantığı](./separation-logic.md) sayfasına bakın.

## Ayrıca bkz. {#see-also}

- **[Aşamalı doğrulama](/tr/docs/verification/gradual-verification)** — her sözleşmenin ne zaman denetlendiği.
- **[İyileştirme yansıtması](/tr/docs/verification/refinement-reflection)** — sözleşme sözcük dağarcığını yansıtılmış yüklemlerle genişletme.
- **[Kanıtlar](/tr/docs/verification/proofs)** — sözleşmeler elle çözümleme gerektirdiğinde.
