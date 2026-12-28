---
title: "Mevcut bir işleve @verify(formal) ekleme"
description: "Düz bir işlevi doğrulama basamaklarında yukarı taşıyın."
locale: "tr"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/tr/docs/cookbook/adding-verification"
---

# `@verify(formal)` ekleme {#adding-verify-formal}

Mevcut kod halihazırda `@verify(static)` alır — veri akışı + CBGR (yetki tabanlı nesil referansları) +
temel iyileştirmeler. Bir işlevi SMT düzeyine nasıl yükselteceğiniz aşağıda açıklanmıştır.

## Hızlı Başlangıç {#quick-start}

Bir `clamp` yardımcı işlevini parametre iyileştirmesi (`hi: Int { self >= lo }`)
ve sonkoşul tümcecikleri (`where ensures ...`) ile `@verify(formal)` düzeyine
yükseltin:

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## Doğrulama düzeyleri ve döngü tümcecikleri {#verification-levels-summary}

| Ek açıklama / tümcecik | Neyi denetler | Tipik maliyet | Ne zaman tercih edilmeli |
|---|---|---|---|
| `@verify(runtime)` | Yalnızca çalışma zamanı doğrulamaları üretir (SMT çağrısı yok) | 0 ms derleme | Erken prototipleme ve dinamik sınırlar |
| `@verify(static)` | Veri akışı, CBGR ve yapısal tür denetimleri | &lt; 1 ms | Günlük işlevler (varsayılan hızlı yol) |
| `@verify(fast)` | Kısa zaman aşımıyla yetenek yönlendirmeli SMT (bilinmeyenler engellemez) | ~1–10 ms | Geri bildirimli hızlı yinelemeli düzenleme |
| `@verify(formal)` | `requires`, `ensures` ve iyileştirmelerin tam SMT kanıtı | ~5–100 ms | Üretim değişmezleri ve iş mantığı |
| `@verify(thorough)` / `reliable` / `certified` | Portföy yarışı, çapraz çözücü uzlaşması ve çekirdek onaylı sertifikalar | 50 ms – saniyeler | Güvenlik kritik ayrıştırıcılar, kripto ve ayırıcılar |
| `invariant <pred>` / `decreases <expr>` | Döngü tümevarımsal değişmezi + kesin sonlanma ölçütü | `@verify(formal)`+ ile birlikte kanıtlanır | Biçimsel olarak doğrulanan bir işlevdeki her döngü |

### Başlangıç noktası {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Adım 1 — parametreler arası değişmezi belirtin {#step-1-state-the-cross-parameter-invariant}

`clamp` işlevinin anlamlı olabilmesi için `hi >= lo` gerekir. Bunu kodlayın:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

`hi >= lo` koşulunu kanıtlayamayan çağırıcılar artık bir derleme hatası alır.

### Adım 2 — sonkoşul (postcondition) ekleyin {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Adım 3 — SMT'yi etkinleştirin {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

Derleyin ve doğrulayın:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

Tamamlandı — yetenek yönlendiricisi (capability router) SMT katmanına yönlendirdi ve sonkoşul
her dalda kanıtlandı.

### Bir döngüyü yükseltme — değişmezler ekleyin {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

Üç bileşen:

- **`invariant`** döngü girişinde ve her yinelemeden sonra sağlanır.
- **`decreases`** her yinelemede kesin olarak azalır — sonlanmayı kanıtlar.
- Değişmez + döngü çıkış koşulu `!(i < n)`, sonkoşulu ima eder.

### Kapsamlı ve çapraz çözücü doğrulamasına yükseltme {#graduating-to-thorough-and-cross-solver-verification}

Kodunuzun kritik %1'lik kısmı için `@verify(formal)` ötesine geçin:

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`**, tam SMT doğrulamasını daha derin döngü ve tür
  değişmezi denetimiyle eşleştirir.
- **`@verify(reliable)`**, yükümlülüğü birden fazla çözücü bağdaştırıcısı
  üzerinden denetler ve uzlaşmalarını gerektirir; uyuşmazlık doğrulamayı
  tanılama çıktısıyla başarısız kılar.

### SMT başarısız olduğunda {#when-smt-fails}

Yaygın başarısızlık biçimleri ve çözümleri:

**"Timeout after 10000ms (limit 10000ms)"** (varsayılan zaman aşımı `10_000` ms'dir): sınırsız niceleyici, yoğun
doğrusalsızlık veya çözücünün ayrıştıramadığı bir yüklem (predicate).

- Bir ara doğrulama ekleyin: `assert(helper_lemma());` — kanıtı
  böler.
- Karmaşık bir yüklemi, çözücünün yeniden kullanabileceği adlandırılmış
  yansıtılmış (reflected) bir işleve taşıyın.
- `@verify(thorough)` (biçimsel doğrulama + tam değişmez denetimi) veya
  `@verify(reliable)` (çapraz çözücü mutabakatı) düzeyine yükseltin ya da
  `@verify(proof)` aracılığıyla açık `lemma` ipuçları ve taktik kanıtları
  sağlayın.
- Niceleyicileri sınırlayın: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: çözücü sözleşmeyi ihlal eden bir girdi
buldu.

- Karşı örneği dikkatlice okuyun — bazen yanlış olan kod değil,
  sözleşmedir.
- Ya da kod, hesaba katmadığınız bir durum için hatalıdır.

**"Cannot prove termination"**: eksik veya hatalı `decreases`.

- Her iyi-temelli (well-founded) ölçüt çalışır: `n - i`, `xs.len()` veya sözlük sırasıyla
  virgülle ayrılmış ölçütler (`decreases xs.len(), ys.len()`).
- Alışılmadık özyinelemeler için bir `decreases measure_fn(&inputs)` sağlayın.

### İş akışı ipucu {#workflow-tip}

Katı başlayın, gerekirse gevşetin:

```
@verify(runtime)      →   prototip; yalnızca çalışma zamanı assert'leri
@verify(static)       →   varsayılan; tutucu veri akışı analizi
@verify(fast)         →   sınırlı SMT
@verify(formal)       →   tam SMT portföyü
@verify(proof)        →   kullanıcı taktik kanıtı
@verify(thorough)     →   biçimsel + tam değişmezler
@verify(reliable)     →   çapraz çözücü mutabakatı
@verify(certified)    →   çekirdek tarafından yeniden denetlenen kanıt sertifikası
```

Ve kod olgunlaştıkça öğeleri listede aşağı doğru taşımaya devam edin.

### Ayrıca bakınız {#see-also}

- **[Kademeli doğrulama](/tr/docs/verification/gradual-verification)**
- **[SMT yönlendirme](/tr/docs/verification/smt-routing)** — çözücü bağdaştırıcılarının nasıl seçildiği.
- **[Doğrulanmış veri yapısı eğitimi](/tr/docs/tutorials/verified-data-structure)**
  — döngü değişmezleriyle eksiksiz anlatım.
