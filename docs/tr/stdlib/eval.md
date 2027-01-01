---
sidebar_position: 3
title: eval
description: "Call-by-push-value terim cebiri — hesaplamalı özellikler ve değerlendirme stratejileri için temeller."
status: partial
status_detail: "core-tests/eval/cbpv içindeki yorumlayıcı uyumluluk testleri CbpvTerm cebirini, tür (kind) sınıflandırmasını, kanonik değer yüklemini, yakalamadan kaçınan ikameyi, küçük adımlı indirgemeyi, bütçeli normalleştirmeyi ve alfa-eşdeğerliğini kapsar. Yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/tr/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

**Call-by-Push-Value** (CBPV) için terim cebiri ve küçük adımlı
indirgeyici — Levy'nin değerle çağrı (call-by-value) ile adla çağrı
(call-by-name) arasında yer alan birleştirici çerçevesi. Bu modül,
[`verum_types::cbpv`](/tr/docs/architecture/crate-map) içindeki CBPV
analiz çekirdeğinin kullanıcıya bakan aynasıdır; sözdizimsel cebiri,
sözdizimsel kategori sınıflandırmasını, yakalamadan kaçınan ikameyi
(capture-avoiding substitution), küçük adımlı indirgemeyi, bütçeli
normalleştirmeyi ve α-eşdeğerliğini saf Verum içinde sunar.

Bu modülü şu amaçlarla kullanın:

- Bir kalkülüs olarak CBPV'yi incelemek.
- CBV ve CBN programları arasında çeviri yapmak.
- Ertelenmiş (thunked) / zorlanan (forced) hesaplamaların ilkeli bir
  şekilde ele alınmasını gerektiren ara temsiller (IR) oluşturmak.
- Değerlendirme stratejisi çevirilerinin özelliklerini doğrulamak.

## Neden CBPV? {#why-cbpv}

CBPV, sözdizimini **değerler** ve **hesaplamalar** olarak ikiye ayırır:

- Bir **değer** saftır, kopyalanabilir ve silinebilir — değişkenler,
  lambda'lar ve ertelenmiş hesaplamalar (thunk'lar).
- Bir **hesaplama** potansiyel olarak etkili bir eylemdir. Bir değer
  üretmek için sıralanması **gerekir**; gelişigüzel çoğaltılamaz.

Bu ayrım, değerlendirme stratejisine temiz bir yuva sağlar. Değerle
çağrı (CBV) ve adla çağrı (CBN) ikisi de CBPV içinde kodlanabilir:

- CBV = argümanları önce `SeqTo` aracılığıyla değerlendir, sonra değerleri
  geç.
- CBN = argümanları `thunk (return V)` değerleri olarak askıya al ve her
  kullanım noktasında `force` uygula.

CBPV, hem tembellik hem de katılık (strictness) üzerine birlikte akıl
yürütürken tercih edilen ara temsildir; Verum derleyicisinin `pure`
işlevleri analiz etmek, aşamalı meta kodu aşağı indirmek (lower) ve
`Async` / `IO` ayrımını denetlemek için bunu kullanmasının nedeni budur.

## Değerlendirme modeli seçimi {#choosing-an-evaluation-model}

| Model | `core.eval.cbpv` içindeki gösterim | Tipik kullanım |
|---|---|---|
| **Değerle çağrı (CBV)** | Argümanları `SeqTo` aracılığıyla sırala, ardından `CbpvKind.Value` terimleri geçir | Hevesli (eager) değerlendirme anlambilimi ve katı IR aşağı indirmesi |
| **Adla çağrı (CBN)** | Argümanları `Thunk(Return(V))` ile askıya al ve her kullanım noktasında `Force` uygula | Tembel değerlendirme anlambilimi ve katı olmayan çeviri kanıtları |
| **Call-by-push-value (CBPV)** | `CbpvKind.Value` ve `CbpvKind.Computation` türlerinin açık ayrımı | Katı/tembel birleşimi, saflık ve aşamalı yürütmenin birleşik analizi |
| **Sınırlandırılmış devamlılıklar** | [`core.control.continuation`](./control.md) (`shift` / `reset`) | Etki işleyicilerini ve yüksek mertebeli denetim akışı kalkülüslerini modelleme |

## Modül yapısı {#module-shape}

| Dosya | İçindekiler |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, `CbpvStep`, akıllı kurucular, `cbpv_kind_of`, `cbpv_is_canonical`, `cbpv_occurs_free`, `cbpv_substitute`, `cbpv_step`, `cbpv_normalise`, `cbpv_alpha_eq` |

## Hızlı başlangıç {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)), tek adımda return x terimine indirgenir
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. Sıralı bağlama (sequence-bind): (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## Türler (Kinds) {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

Her CBPV teriminin benzersiz bir sözdizimsel kategorisi vardır
(`CbpvKind.Value` veya `CbpvKind.Computation`). `CbpvKind`;
`PartialEq`, `Eq`, `Display` ve `Debug` protokollerini gerçekler.

## Terimler {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

`core.eval.cbpv` birleşik kodlamasında her iki sözdizimsel kategori de
`cbpv_kind_of` ile sınıflandırılan tek bir cebirsel veri türünü (ADT)
paylaşır:

- `Var` — değişken referansı (**değer**).
- `Lam` — gövdesi bir hesaplama olan lambda **değeri**.
- `Thunk` — bir **değer** olarak paketlenmiş, askıya alınmış hesaplama.
- `Return` — bir değeri önemsiz (trivial) bir **hesaplamaya** yükseltir.
- `SeqTo` — sıralama **hesaplaması**: üreticiyi çalıştırır, döndürülen
  değerini `binder` adına bağlar, `body` ile devam eder.
- `Force` — thunk'lanmış bir hesaplamayı çalıştıran **hesaplama**.
- `App` — bir işlev terimini bir değer argümanına uygulayan **hesaplama**.

`CbpvTerm`; `PartialEq`, `Eq`, `Display` ve `Debug` protokollerini
gerçekler. `PartialEq` / `Eq` sözdizimsel eşitliği denetler;
α-eşdeğerliği için `cbpv_alpha_eq` kullanın.

## Akıllı kurucular {#smart-constructors}

Ham varyant kurucuları yerine bunları tercih edin — alt öğeleri
`Heap<T>` içine sararlar:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## Yüklemler {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

`t` teriminin sözdizimsel kategorisini döndürür. Asla başarısız olmaz —
iyi biçimlendirilmiş her terimin benzersiz bir türü vardır (`Var`, `Lam`,
`Thunk` → `CbpvKind.Value`; `Return`, `SeqTo`, `Force`, `App` →
`CbpvKind.Computation`).

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

`t` bir **kanonik değer** ise — özellikle `Lam` veya `Thunk` ise (örneklendirilmemiş
bir `Var` değilse ve `Return`, `SeqTo`, `Force` veya `App` gibi bir
hesaplama düğümü değilse) — `true` döndürür.

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## İndirgeme kuralları {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

Bu üç kural saf CBPV için tamdır. `cbpv_step` bunları en üst düzeyde
ve uyumluluklar (congruences) altında (`Force` altında, `SeqTo` üreticisi
altında, `App` işlenenleri altında ve `Return` altında) uygular.

## İkame + indirgeme yüzeyi {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

`CbpvStep`; `PartialEq`, `Eq`, `Display` ve `Debug` protokollerini
gerçekler.

- `cbpv_occurs_free`, `name` adının `t` içinde serbest geçip geçmediğini
  denetler (çevreleyen bir `Lam.param` veya `SeqTo.binder` tarafından
  bağlanmamışsa).
- `cbpv_substitute` **yakalamadan kaçınır (capture-avoiding)**: yerine
  koyulan ifadenin serbest bir değişkenini yakalayacak bir bağlayıcı
  altına inerken, bağlayıcı yeni (taze) bir ada α-yeniden adlandırılır.
- `cbpv_step`, yinelemenin klonlama gerektirmemesi için her iki dalda da
  (`Stepped` / `Normal`) terimi geri döndürür — ADT `Heap<CbpvTerm>`
  alt öğeleri taşır ve sahiplik döngü boyunca geçirilir.
- `cbpv_normalise(t, gas)`, küçük adımlı indirgeyiciyi katı bir adım
  bütçesiyle sabit bir noktaya kadar yürütür. `(final_term, steps_used)`
  döndürür; `steps_used < gas` normal bir biçime ulaşıldığı,
  `steps_used == gas` ise sonlanmayan bir indirgemede (örneğin
  `ω = thunk (force x)`) bütçenin tükendiği anlamına gelir.
- `cbpv_alpha_eq`, paralel bir kapsam yığını kullanarak bağlı
  değişkenlerin tutarlı yeniden adlandırılmasına kadar iki terimi
  karşılaştırır.

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Çalışılmış örnek — CBV ve CBN kodlaması {#worked-example-cbv-vs-cbn-encoding}

Bir `f` işlevini bir `arg` argüman hesaplamasına uygulamayı ele alalım.

### CBV kodlaması (önce `SeqTo` ile `arg`'yi değerlendir) {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

Argüman üreticisi **önce** çalışır, döndürülen değerini `y` adına bağlar
ve ardından `y`'yi `fn_val` işlevine geçirir.

### CBN kodlaması (`arg`'yi bir `Thunk` olarak askıya al) {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

CBN altında argüman bir thunk olarak askıya alınır; işlev gövdesi
içindeki her `cbpv_force` çağrısı, askıya alınmış hesaplamayı yeniden
çalıştırır.

CBPV, analizlerin katı ve tembel değerlendirmeyi tekdüze bir şekilde
inceleyip dönüştürebilmesi için her iki biçimi de sözdizimsel olarak
açık hale getirir.

## Verum derleyicisi tarafından kullanımı {#use-by-the-verum-compiler}

Derleyici, değerlendirme sırası analizi için kullanıcı düzeyindeki
yapıları `verum_types::cbpv` içinde CBPV'ye eşler:

- `pure fn` gövdesi → saf bir CBPV hesaplaması.
- `async fn` gövdesi → `IO`/`Async` hesaplama özelliklerine sahip bir CBPV hesaplaması.
- `@const` ifadeleri → derleme zamanında değerlendirilen CBPV hesaplamaları.
- `fn*` üreteç (generator) yield'leri → sürdürülabilir bağlayıcılı CBPV `SeqTo`.

Derleyicinin içsel aşağı indirmesi (lowering) kullanıcı API'si olarak
sunulmaz — bu modül, eşleşen kullanıcı alanı terim cebirini ve
indirgeyicisini sağlar.

## Sınırlamalar {#limitations}

Modül bilinçli olarak odaklanmıştır:

- Statik tür/tip yargı denetleyicisi yoktur — `cbpv_kind_of` tekil
  düğümleri sınıflandırırken, tam tür ve tip doğrulaması `verum_types::cbpv`
  içinde yer alır.
- Cebirsel etkiler katmanı yoktur — Verum yan etkileri CBPV etki
  operatörleriyle veya bir cebirsel etki sistemiyle değil, koddan
  çıkarsanan **hesaplama özellikleri** ile izler.

## `core.control` ile ilişkisi {#relationship-to-core-control}

Her iki modül de denetim akışı ve değerlendirme çalışmaları için terim
cebirleri ve küçük adımlı indirgeyiciler sunar:

| Modül | Kalkülüs |
|---|---|
| `core.control` | Sınırlandırılmış devamlılıklar (`shift`/`reset`). |
| `core.eval` | Call-by-push-value (CBPV). |

Bunlar birbirine **dik (ortogonal)** modüllerdir — her biri farklı bir
anlambilim çalışması türüne uygundur. CBPV, monadik anlambilim ve
değerlendirme sırası analizi için kanonik yuvadır; shift/reset ise
ifade gücü yüksek sınırlandırılmış denetim (eşyordamlar, geri izleme,
işleyiciler) için kanonik yuvadır.

## Durum {#status}

| Dosya | Durum | Uyumluluk paketi |
|---|---|---|
| `mod.vr` | **partial** | — (şemsiye yeniden dışa aktarmalar) |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## Ayrıca bkz. {#see-also}

- **[`stdlib/control`](/tr/docs/stdlib/control)** — sınırlandırılmış
  devamlılıklar.
- **[İşlevler → niteleyiciler](/tr/docs/language/functions#function-modifiers)**
  — `pure`, CBPV saf parçasını kullanır.
- **[Mimari → derleme hattı](/tr/docs/architecture/compilation-pipeline)**
  — CBPV'nin aşağı indirme sürecindeki yeri.
- Makale: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy,
  2003).
