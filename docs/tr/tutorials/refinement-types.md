---
sidebar_position: 8
title: İyileştirme Türleri
description: Doğrulanmış sınırlı bir halka tampon oluşturun ve SMT çözücünün her değişmezi nasıl çözdüğünü görün.
locale: "tr"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "6c4a549a0b258355"
slug: "/tr/docs/tutorials/refinement-types"
---

# Eğitim: İyileştirme Türleri {#tutorial-refinement-types}

İyileştirme türleri (refinement types), bir türe bir **yüklem** bağlar.
O türden her değerin bu yüklemi sağlaması gerekir — çalışma zamanında
sıfır maliyetle, derleme zamanında SMT çözücü tarafından kanıtlanır.

Bu eğitimde `Int` değerlerinden oluşan **doğrulanmış bir halka tampon**
(ring buffer) oluşturacağız — değişmezleri (sınırlılık, negatif olmayan
indisler, korunan kapasite) iyileştirme türlerinin tam olarak parladığı
klasik bir veri yapısıdır. Şunları yapacaksınız:

- İyileştirmeler yazmak.
- SMT çözücünün kolay hedefleri kabul edip imkansız olanları nasıl
  reddettiğini görmek.
- `requires` ve `ensures` yan tümceleri yazmak.
- Bir döngüde `invariant` / `decreases` kullanmak.
- Bir işlevi doğrulama merdiveninde yukarı taşımak.

**Süre: 45 dakika.**

**Ön koşullar:** [Merhaba, Dünya](/tr/docs/getting-started/hello-world),
`@verify` hakkında biraz aşinalık.

## Adım 1 — İlk iyileştirmeniz {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // sıfıra bölme mümkün değil
}
```

`Int { self > 0 }`, "`self > 0` yükleminin sağlandığı bir `Int`" anlamına
gelir. Bir değer geçirdiğinizde, SMT çözücünün yüklemi kanıtlaması gerekir;
`0` veya `-5` geçirmek bir derleme hatasıdır.

```verum
fn main() {
    let n: PositiveInt = 42;                 // TAMAM — 42 > 0 kanıtlanabilir
    let result = divide(100, n);             // TAMAM
    print(f"{result}");

    // let bad: PositiveInt = -5;            // DERLEME HATASI
    // let zero: PositiveInt = 0;            // DERLEME HATASI
}
```

## Adım 2 — Halka tamponu tasarlayın {#step-2-design-the-ring-buffer}

Bir halka tampon:

- Sabit bir **kapasiteye** sahiptir (oluşturulurken belirlenir).
- Bir `List<Int>` içinde `capacity` adede kadar öğe saklar.
- Başa saran `head` ve `tail` indislerine sahiptir.
- Dolu yuvaların mevcut sayısı olan `len` değerine sahiptir.

Çekirdek tür şudur:

```verum
public type RingBuffer is {
    data:     List<Int>,           // önceden ayrılmış, her zaman data.len() == capacity
    capacity: Int { self > 0 },    // sıfır olmayan
    head:     Int { 0 <= self && self < self },   // YAPILACAK — aşağıda düzelt
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

`TODO` notları, iyileştirmelerin **diğer alanlara** atıfta bulunmasına
ihtiyacımız olduğunu gösterir — `head` değeri `< capacity`, `len` değeri
`<= capacity` olmalıdır. Verum bunu **tam kayıt iyileştirmesi**
(whole-record refinement) ile çözer.

## Adım 3 — Tam kayıt iyileştirmeleri {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // muhasebe özdeşliği:
      (self.head + self.len) % self.capacity == self.tail;
```

Her `RingBuffer` değeri her yüklemi sağlar. SMT çözücü bunu oluşturma
sırasında ve her mutasyonda doğrular.

## Adım 4 — Kurucu {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.with_capacity(capacity).fill(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

SMT çözücü döndürdüğümüz değer için **beş değişmezin tamamını**
kanıtlamalıdır:

1. `self.data.len() == self.capacity` → tam olarak böyle oluşturduk.
2. `0 <= 0 && 0 < self.capacity` → çünkü `self.capacity > 0`.
3. `tail` için aynısı.
4. `0 <= 0 && 0 <= self.capacity` → aşikar.
5. `(0 + 0) % self.capacity == 0` → aşikar.

Tümü `omega` tarafından kanıtlanabilir. Derleyici bunu kabul eder.

## Adım 5 — `requires` / `ensures` ile `push` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures        self.len == old(self.len) + 1
        ensures        self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`** — çağıran kişi ön koşulu kanıtlamalıdır. Dolu bir tamponda
  `push` çağırmak bir **derleme hatasıdır** (çağıran kişi önce tamponun
  dolu olmadığını kanıtlamadıkça).
- **`ensures`** — çağrılan kişi son koşulu kanıtlamalıdır. `old(self.len)`,
  çağrıdan **önceki** değeri ifade eder.
- SMT çözücü, mutasyondan sonra her alanın değişmezinin hala geçerli
  olduğunu doğrular:
  - `data.len() == capacity` — değişmedi.
  - `head`, `tail` — `(self.tail + 1) % self.capacity` hala
    `< self.capacity`.
  - `len` — `< capacity` idi, şimdi `+1`, dolayısıyla hala `<= capacity`.
  - Muhasebe özdeşliği — modüler aritmetik değişmedi.

## Adım 6 — `push` yöntemini güvenli bir şekilde çağırın {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // HATA: `self.len < self.capacity` kanıtlanamıyor
}
```

`push` yöntemini çağırmak için ön koşulu kanıtlamamız gerekir. Bunu bir
denetimle yapabiliriz:

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // TAMAM — kanıt kapsam içinde
    }
}
```

Ya da kendimiz bir değişmez sürdürerek:

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## Adım 7 — `pop` ve `let else` iyileştirme akışı {#step-7-pop-and-let-else-refinement-flow}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures       result.is_some() => self.len == old(self.len) - 1
        ensures       result.is_none() => self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

`ensures` yan tümceleri *koşulludur*: "sonuç `Some` ise, `len` 1 azalmıştır;
`None` ise, `len` değişmemiştir." SMT çözücü her dalı denetler.

## Adım 8 — Bir döngü değişmezi ekleyin {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    public fn sum(&self) -> Int {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.data
                          .iter().skip(self.head).take(i).sum()
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`** — çözücünün **döngüden önce**, **her yineleme tarafından
  korunduğunu** ve **çıkışta** kanıtlaması gereken bir yüklem.
- **`decreases`** — bir sonlandırma tanığı. `self.len - i` her zaman
  negatif değildir ve kesin olarak azalır; çözücü bunu döngünün
  sonlandığını kanıtlamak için kullanır.

Değişmezler ve `decreases` birlikte toplam doğruluk (total correctness)
üzerindeki boşluğu kapatır — işlevin **sonlandığı** ve belirtilen sonucu
ürettiği kanıtlanır.

## Adım 9 — `@verify(formal)` düzeyine yükseltin {#step-9-promote-to-verify-formal}

Varsayılan olarak ek açıklaması olmayan işlevler `@verify(static)` altında
çalışır — derleyici kolay olanları denetler ve zor hedefleri çalışma zamanı
paniklerine düşürür. Tüm yükümlülükleri SMT çözücüden geçmeye zorlayın:

```verum
@verify(formal)
implement RingBuffer {
    // ... yukarıdaki tüm yöntemler
}
```

```bash
$ verum check
   compiling ring-buffer v0.1.0
   verifying  30 obligations (formal)
      ✓ 30 / 30 discharged  (median 42 ms per obligation)
    finished in 1.8s
```

30 kanıt — tümü SMT katmanı tarafından hedef başına 42 ms medyan süreyle
çözüldü.

## Adım 10 — Bir reddetme görün {#step-10-see-a-rejection}

`push` üzerinden `requires` koşulunu kaldırın:

```verum
public fn push(&mut self, value: Int)
    // kaldırıldı: requires self.len < self.capacity
    ensures       self.len == old(self.len) + 1
{
    ...
}
```

`verum check` hiçbir zaman SMT yükümlülük geçişini çalıştırmaz — bu, ayrı
bir giriş noktası olan `verum verify` işidir (`verum check`, durağan
olarak çözemediği her şey için çalışma zamanı doğrulamasına geri döner).
Çıktısı kaynak koduna sabitlenmiş bir tanı değil, işlev başına bir
rapordur. En yakın minimal eşdeğerinden (`fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`)
doğrudan (yeniden kurgulanmadan) yakalanmıştır:

```bash
$ verum verify
```
```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

`push` için `result`/`x` yerine `self.len`/`self.capacity` ile aynı
biçimi okurdunuz — kaynak satırı yok, düzeltme imleci yok; karşı örnek
(counterexample), `Counterexample:` altında düz bir bağlamalar listesidir
ve çözücünün bulduğu *en zayıf* ihlal edici girdidir; ille de özel olarak
"tampon dolu" durumu değildir. Çıktı biçiminden bağımsız olarak asıl nokta
geçerliliğini korur: türün tam kayıt değişmezi `len <= capacity` der ve
ön koşul olmadan dolu bir tamponda `push` çağırıp onu bozabilirsiniz.

## Adım 11 — İyileştirilmiş girdi için etiketli değişmezler {#step-11-tagged-literals-for-refined-input}

İyileştirmeler etiketli değişmezlerle uyum içinde çalışır:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    let n = input.parse_int()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Veya derleme zamanında doğrulanmış bir biçim aracılığıyla:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // aralık içinde olması aşikar
```

## Ne inşa ettiniz {#what-you-built}

Şu özelliklere sahip sınırlı bir halka tampon:

- **Kapasite** sıfır değildir (iyileştirme).
- **İndisler** aralık içinde kalır (tam kayıt iyileştirmesi).
- **Uzunluk** sınırlıdır (tam kayıt iyileştirmesi).
- **`push`** bir ön koşula (`requires`) ve iki son koşula sahiptir.
- **`pop`** koşullu son koşullara sahiptir.
- **`sum`** bir döngü değişmezine ve bir sonlandırma tanığına sahiptir.
- Her yükümlülük derleme zamanında SMT çözücü tarafından çözülür.
- Tümü sıfır çalışma zamanı maliyetiyle — yüklemler derlemede silinir.

## Sırada ne var {#where-to-go-next}

- **[language/refinement-types](/tr/docs/language/refinement-types)** —
  normatif başvuru.
- **[language/quantifiers](/tr/docs/language/quantifiers)** — iyileştirmelerde
  `forall` / `exists`.
- **[language/dependent-types](/tr/docs/language/dependent-types)** —
  bir türün *içinde* bir değere ihtiyaç duyduğunuzda.
- **[verification/refinement-reflection](/tr/docs/verification/refinement-reflection)** —
  SMT'ye özgü olmayan özellikler için saf yardımcı yüklemler.
- **[cookbook/refinements](/tr/docs/cookbook/refinements)** — yararlı
  iyileştirilmiş türler kataloğu.
- **[tutorials/verified-data-structure](/tr/docs/tutorials/verified-data-structure)** —
  daha büyük bir doğrulanmış veri yapısı (sıralı liste).
- **[verification/smt-routing](/tr/docs/verification/smt-routing)** —
  derleyicinin bir bağdaştırıcıyı veya portföyü nasıl seçtiği.
