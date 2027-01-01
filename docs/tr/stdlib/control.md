---
sidebar_position: 4
title: control
description: "Sınırlı devamlılıklar — shift / reset terim cebiri."
status: partial
status_detail: "core-tests/control/continuation içindeki yorumlayıcı uyumluluk testleri CcTerm oluşturma, serbest değişken çözümlemesi, yakalamadan kaçınan yerine koyma, küçük adımlı indirgeme, bütçeli normalleştirme ve alfa-denklik konularını kapsar. Genel değerlendirme bağlamında shift yükseltme ve yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/tr/docs/stdlib/control"
---

# `core.control` — Sınırlı Devamlılıklar {#core-control-delimited-continuations}

`shift` ve `reset` aracılığıyla **sınırlı devamlılıklar** (delimited
continuations) için terim cebiri ve küçük adımlı indirgeyici.

Modül; devamlılık kalkülüsünü serbest değişken çözümlemesi, yakalamadan kaçınan
yerine koyma, küçük adımlı indirgeme, bütçeli normalleştirme ve α-denklik ile
birlikte bir veri yapısı olarak sunar. Verum'un kendi eşzamanlılık temel
öğeleri — `async fn`, üreteç işlevleri (`fn*`) ve `Result` hata merdiveni —
birinci sınıf devamlılıkları kullanmaz; doğrudan derlenirler. Bu modülün size
sunduğu şey, shift/reset kullanan dillerden gelen kodu **modellemek**,
**özelliklerini kanıtlamak** veya **çevirmek** için bir yoldur: OCaml efekt
işleyicileri, Scheme'in sınırlı `call/cc`'si, Racket'in sınırlı istemleri,
F\#'in hesaplama ifadeleri ve cebirsel efekt sistemleri.

Bu modülü şu durumlarda kullanın:

- Sınırlı devamlılık kalkülüsünü işlemsel olarak incelemek.
- Bir efekt işleyici programını çalışma zamanı shift/reset'i olmadan Verum
  koduna çevirmek.
- Yüksek dereceli denetim akışı programlarının özelliklerini doğrulamak.

## Bir denetim akışı mekanizması seçme {#choosing-a-control-flow-mechanism}

| İhtiyaç | Kullanın | Neden |
|---|---|---|
| Kurtarılabilir hatalar ve erken dönüş | `Result<T, E>` + `?` ([`core.base`](./base.md)) | Sıfır devamlılık ayırmasıyla doğrudan derlenir |
| İşbirlikli eşzamanlılık ve yapılandırılmış iptal | `async fn` + `Nursery` ([`core.async`](./async.md)) | Yürütücüyle bütünleşik durum makinesi indirmesi |
| Tembel çekme akışları ve eşyordamlar | Üreteç işlevleri (`fn*`) + `Iterator` | Sıfır heap yakalamasıyla doğrudan durum makinesi indirmesi |
| `shift` / `reset` kalkülüslerini modelleme, kanıtlama veya çevirme | `core.control.continuation` | Saf Verum `CcTerm` AST'si, yakalamadan kaçınan yerine koyma ve bütçeli küçük adımlı indirgeyici |

## Modül biçimi {#module-shape}

| Dosya | İçeriği |
|---|---|
| `continuation.vr` | `CcTerm`, `CcStep`, akıllı yapıcılar, `cc_is_value`, `cc_occurs_free`, `cc_substitute`, `cc_step`, `cc_normalise`, `cc_alpha_eq` |

`core.control.continuation`, derleyicinin `verum_types::continuation_calculus`
çözümleme çekirdeğinin kaynak düzeyindeki yansımasıdır ve hem terim cebirini
hem de çalıştırılabilir küçük adımlı bir indirgeyiciyi saf Verum ile sunar.

## Hızlı başlangıç {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. reset içinde bir β-redex indirge: reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. Tek atımlık shift yakalama: reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## Terimler {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // atomik değer
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — atomik bir değer yükü. `Text` alanı serbest biçimli bir etikettir;
  kalkülüs değer tanım kümesi üzerinde çok biçimlidir.
- `Var`, `Lam`, `App` — olağan lambda kalkülüsü çekirdeği.
- `Reset` — bir **sınırlayıcı**. `reset M` değerlendirilirken `M` tamamen
  değerlendirilir ve `M` içindeki herhangi bir `shift` bu sınıra kadar yakalar.
- `Shift` — **devamlılık yakalama**. `reset` içinde `shift k. M`, çevreleyen
  hesaplamayı `k` (bir devamlılık değeri) olarak yakalar ve `k` bağlı iken
  `M`'yi değerlendirir.

`CcTerm`; `PartialEq`, `Eq`, `Display` ve `Debug` protokollerini gerçekler.
`PartialEq` / `Eq` sözdizimsel eşitliği denetler (`λx. x` ve `λy. y` eşit
değildir); α-denkliği için `cc_alpha_eq` kullanın.

### Alan biçimi {#field-shape}

`CcTerm` özyinelemeli olduğundan `Lam`, `App`, `Reset` ve `Shift` çocukları
`Heap<T>` içinde tutulur. Yığın (heap) dolaylaması, sınırsız bir sözdizimi
ağacı için boyutlandırılmış bir gösterim sağlar.

## Akıllı yapıcılar {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // atomik sabit
public fn cc_var(name: Text) -> CcTerm;                      // serbest değişken
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // λ-soyutlama
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // uygulama
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

Ham varyant değişmezleri yerine akıllı yapıcıları kullanın: `CcTerm`
varyantlarının tüm alanları `core.control.continuation` içinde modüle
özeldir ve akıllı yapıcılar `Heap<T>` sarmalamasını sizin yerinize halleder.

## Yüklemler {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

Bir terim tek başına daha fazla indirgenemiyorsa **değerdir**. Bu kalkülüste
yalnızca `Const` ve `Lam` değerdir. Değişkenler, uygulamalar, `reset` ve
`shift` değer değildir.

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

`name`, `t` içinde serbest görünüyorsa — yani aynı ada sahip kapsayan bir `Lam`
veya `Shift` tarafından bağlanmamışsa — `true` döndürür. Yakalamadan kaçınan
yerine koyma tarafından dahili olarak, α-yeniden adlandırmanın ne zaman
gerektiğini kararlaştırmak için kullanılır.

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## Yakalamadan kaçınan yerine koyma {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

`t` içindeki `from` adlı değişkenin her **serbest** görünümü yerine `to`
koyar. Bağlayıcıların kapsamına uyar — `from`'u yeniden bağlayan bir `Lam`
veya `Shift` altındaki gölgelenmiş alt terimleri atlar ve `to`'nun serbest bir
değişkenini yakalayabilecek herhangi bir bağlayıcıyı α-yeniden adlandırır.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## İndirgeme kuralları {#reduction-rules}

shift/reset'in üç kurallı işlemsel anlambilimi:

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (V bir değer olduğunda)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-capture)
```

**β-indirgeme**, olağan işlev uygulamasıdır.

**reset-value** şunu söyler: sınırlı alt hesaplama bir değere ulaştığında
sınırlayıcı kaldırılır.

**shift-capture** ayırt edici kuraldır. `E` değerlendirme bağlamıdır — `shift`
dışında ancak `reset` içinde olan her şey. Yakalanan devamlılık
`λx. reset E[x]` biçimindedir: `x` ile çağrıldığında `x`'i `E` içindeki
boşluğa geri yerleştiren ve ortaya çıkan hesaplamayı yeniden sıfırlayan bir
işlev; böylece `E[x]` içindeki herhangi bir sonraki `shift` dıştaki bir
`reset`'e değil, *bu* `reset`'e bağlanır. `cc_step` içinde doğrudan istem
kuralı `reset (shift k. M) ↦ reset (M[k := λx. reset x])` olarak tetiklenir.

### `shift`/`reset` yapısını güçlü kılan nedir? {#what-makes-shift-reset-powerful}

Yakalanmış bir devamlılık **birinci sınıf bir değerdir**:

- **Sıfır kez çağrılabilir** (devamlılığı iptal eder).
- **Bir kez çağrılabilir** (olağan durum — `yield` tarzı davranış).
- **Birçok kez çağrılabilir** (belirlenimsiz arama, geri izleme, eşyordamlar).

Neredeyse her yüksek dereceli denetim yapısı bu örüntülerden birine indirgenir.

## Denetim işleçlerini kodlama {#encoding-control-operators}

Aşağıdaki üç örüntü terim cebirindeki standart shift/reset kodlamalarını göstermektedir. `cc_step` küçük adımlı indirgeyicisinin şu anda shift yakalamasını yalnızca doğrudan bir `Reset` altında (`reset (shift k. M) ↦ reset (M[k := λx. reset x])`) `App(Lam, arg)` üzerinde çağrı-adıyla (call-by-name) β-indirgemesiyle tetiklediğine, `shift` işlemini keyfi bir çevreleyen değerlendirme bağlamı `E[...]` boyunca yukarı kaldırmadığına dikkat edin.

### `yield` (tek atımlık yakalama) {#yield-one-shot-capture}

Doğrudan `reset` altında `shift` kullanan bir terim, üretilen bir değerle sürdürmek için `k` devamlılığını bir kez çağırır:

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

`cc_normalise(producer, 100)` altında `k`, `λx. reset x` ifadesine bağlanır ve terim temiz biçimde `cc_const("yield-value")` değerine indirgenir.

### İstisna işleme (sıfır atımlık yakalama) {#exception-handling-zero-shot-capture}

Durduran bir `shift`, yakalanan `k` devamlılığını yok sayar:

```verum
// reset (shift k. "error!")   (gövde k'yi yok sayar)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

`k` kullanılmadığı için yakalanan devamlılık atılır ve `cc_normalise(with_exception, 100)` doğrudan `cc_const("error!")` değerine indirgenir.

### Belirlenimsiz seçim (çok atımlık yakalama) {#non-deterministic-choice-multi-shot-capture}

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

Devamlılık `k`, `shift` gövdesi içinde iki kez çağrılır ve her iki dalı (`k "left"` ve `k "right"`) `pair` argümanlarına indirger.

## Verum bunu neden bir dil özelliği olarak değil, bir kütüphane olarak sunar? {#why-verum-ships-this-as-a-library-not-a-language-feature}

Verum tasarımı **küçük, uzmanlaşmış** bir denetim mekanizmaları kümesi seçer:

- Askıya alma için `async fn` (devamlılık olmadan bir durum makinesine
  indirgenir).
- Üreteçler için `fn*` / `async fn*` (devamlılık olmadan yineleyici protokolü).
- Kurtarılabilir hatalar için `Result<T, E>` + `?` (yığın geri sarması olmadan
  toplam türleri).
- Geri sarma için `panic` + `recover` (görev başına; devamlılık yakalaması
  yok).

Bu yığın **sıfır maliyetlidir**, **C ile birlikte çalışabilir** ve
**doğrulanabilirdir**. Birinci sınıf sınırlı devamlılıklar bir çalışma zamanı
maliyeti — yakalama sırasında bir çağrı yığını kopyası — ve bir doğrulama yükü
eklerdi. Verum, kalkülüsü saf bir terim cebiri ve indirgeyici olarak sunarak
dilin çalışma zamanını öngörülebilir tutarken devamlılık tabanlı programlar
üzerinde akıl yürütmenize olanak tanır.

## İndirgeme motoru {#reduction-engine}

Üç indirgeme kuralı; serbest değişken çözümlemesi, yerine koyma ve α-denklik
ile birlikte küçük adımlı bir indirgeyici olarak sunulur:

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` de `PartialEq`, `Eq`, `Display` ve `Debug` protokollerini gerçekler.

- `cc_step`; `App` tepesinde β'yı, `Reset` içinde değer ve doğrudan `Shift`
  kurallarını tetikler ve eşleşiklikler altında (`App` başı ve argümanı
  altında ve `Reset`'in gövdesi altında) indirger. Herhangi bir `Reset` dışındaki
  bir `Shift` takılı kalır — sınırlı denetimin işlemsel anlambilimiyle
  eşleşecek şekilde.
- Doğrudan shift kuralındaki yakalanan devamlılık, taze bir `x` ile
  (`body` içindeki serbest bir değişkeni gölgelemeyecek şekilde seçilir)
  `λx. reset x` olarak somutlaştırılır.
- `cc_normalise(t, gas)`, indirgemeyi sabit bir adım bütçesiyle sabit noktaya
  kadar çalıştırır ve `(final, steps_used)` döndürür. `steps_used < gas`
  olması bir normal biçime ulaşıldığını garanti eder (`gas` adımının
  kendisinde bir normal biçime ulaşmak `steps_used == gas` döndürür).
- `cc_alpha_eq`, [`cbpv_alpha_eq`](/tr/docs/stdlib/eval) gibi kapsam izleyen
  paralel dolaşım yoluyla terimleri `Lam` / `Shift` bağlayıcılarının tutarlı
  yeniden adlandırılmasına göre karşılaştırır.

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Durum {#status}

| Dosya | Durum | Uyumluluk paketi |
|---|---|---|
| `mod.vr` | **partial** | — (şemsiye yeniden dışa aktarmalar) |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## Ayrıca bakınız {#see-also}

- **[Eşzamansızlık ve Eşzamanlılık](/tr/docs/language/async-concurrency)** —
  Verum'un seçtiği askıya alma yaklaşımı.
- **[`stdlib/eval`](/tr/docs/stdlib/eval)** — Call-by-Push-Value terim cebiri
  ve küçük adımlı indirgeyici.
- **[`stdlib/logic`](/tr/docs/stdlib/logic)** — tür düzeyinde mantık, bu
  denetim cebirine diktir.
- Makale: *A Monadic Framework for Delimited Continuations* (Dybvig,
  Peyton Jones, Sabry).
