---
sidebar_position: 6
title: Taktik DSL
description: "Verum belgeleri: Taktik DSL."
locale: "tr"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/tr/docs/verification/tactic-dsl"
---

# Taktik DSL {#tactic-dsl}

> Bir taktik, bir kanıt hedefini alıp bir çekirdek terimi — ya da sıfır
> veya daha fazla daha küçük hedef — üreten küçük bir programdır.
> Verum'un taktik DSL'i birinci sınıf ve yansımalıdır: taktikler
> doğrudan Verum içinde (`@tactic meta fn` olarak) yazılır, hedefleri
> içebakış (introspectable) yapılabilir veri olarak görür ve çekirdeğin
> doğruladığı `CoreTerm` değerleri yayar.

[Kanıtlar](./proofs.md) belgesinde açıklanan yerleşik taktikler DSL'in
yalnızca çekirdeğidir; kullanıcının yazabileceği her şeyi stdlib de
yazabilir. Bu sayfa özel taktik yazarları — kütüphane geliştiricileri,
çatı bütünleştiricileri ve standart kümede olmayan bir kanıt örüntüsüne
gereksinim duyan herkes — içindir.

:::note
Taktik DSL birden çok taneciklik düzeyinde birleştirilebilir: yüzey
taktik ifadeleri (`auto; simp`), yeniden kullanılabilir adlandırılmış
taktikler için `@tactic` bildirimleri ve hedef biçimini inceleyip
değiştiren meta-programlanmış taktikler için `@tactic meta fn`.
Önermesel ve birinci dereceden terimler için quote/unquote gidiş-dönüşü
yapısal olarak zorunlu kılınır; bağımlı (Π/Σ/Path) terimler için daha
zengin alıntılama doğal uzantıdır.
:::

---

## 1. Yürütme modeli {#1-the-execution-model}

Bir taktik **aşama 1'de** — meta-programlama aşamasında — çalışır.
Tür denetleyicisi teoremin bildirimini işledikten sonra ve çekirdek
kanıt terimini doğrulamadan önce, `verum verify` komutunun kanıt
arama evresi sırasında yürütülür.

```mermaid
flowchart LR
    A["Teorem bildirimi<br/>detaylandırılmış AST"] --> B["Kanıt arama düzenleyicisi"]
    B --> C["Taktik DSL çalışma zamanı"]
    C --> D{"Taktik çıktısı"}
    D -->|bir alt hedef| B
    D -->|çoklu alt hedef| B
    D -->|kapandı| E["CoreTerm değeri"]
    E --> F["Çekirdek doğrulaması"]
    F --> G["Teorem kabul edildi"]
```

Taktik çalışma zamanı her taktiğe şunları sağlar:

- **Hedef.** Mevcut kanıt yükümlülüğü: bir `Proposition` artı bir
  `Hypothesis` varsayımları listesi.
- **Bağlam.** Kapsam bilgisi — kapsamdaki tür parametreleri, kullanılabilir
  yansıtılmış yüklemler, numaralandırılabilir çatı aksiyomları.
- **Önbellek.** Daha önce kanıtlanmış alt hedefler için bir memo tablosu
  (bu kanıt aramasına özgü kapsamda).

Taktik dört sonuçtan birini döndürür:

| Sonuç         | Semantik                                                       |
|---------------|----------------------------------------------------------------|
| `Closed(ct)`  | Taktik bir kanıt buldu. `ct`, çekirdeğin doğruladığı bir `CoreTerm`'dir. |
| `Subgoals(g)` | Taktik hedefi sıfır veya daha fazla alt hedefe ayrıştırdı.     |
| `Unknown`     | Taktik bu hedefe uygulanmaz. Bir sonrakini deneyin.            |
| `Failed(r)`   | Taktik uygulanır ancak ilerleyemez. `r` bir tanıdır.           |

---

## 2. Bir taktik yazma {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // introspect; emit Subgoals or Closed
}
```

`meta fn`, işlevi aşama-1 meta-programı olarak işaretler. `@tactic`, onu
kanıt-arama düzenleyicisine kaydeder; böylece `proof by my_tactic`
içinde adıyla erişilebilir hale gelir.

### 2.1 Hedef içebakışı {#2-1-goal-introspection}

Bir `Goal` üç erişimciye sahiptir:

```verum
// Source: `core/math/tactics.vr`.
public type Goal is {
    /// The proposition to be proved.
    proposition: TacticProp,
    /// Local hypotheses in scope, keyed by name.
    hypotheses:  List<Hypothesis>,
    /// An optional display hint used by the interactive mode.
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="Bu blok kütüphaneyle hiçbir alanda eşleşmiyordu"}
Eski halinde `prop: Proposition`, `hyps: List<Hypothesis>` ve `scope:
ScopeInfo` yazıyordu. Bildirilen adlar `proposition`, `hypotheses` ve
`label`'dır; bildirilen tür `TacticProp`'tur (aşağıda açıklanan zengin
`Proposition` toplam türü değil, `Int` üzerinde bir newtype); ve
**`ScopeInfo` hiçbir yerde bildirilmemiştir** — ne `core/` içinde ne de
bu sayfada — bu yüzden bloğu kopyalayan bir okuyucu var olmayan bir türe
atıfta bulunan bir alana sahip oluyordu. `Hypothesis` de benzer biçimde
üç değil iki alana (`name`, `hyp`) sahiptir ve `HypSource` diye bir şey
yoktur.

Bir sonraki blokta gösterilen `Proposition` toplam türü, `Goal`'ün şu
anda taşıdığı tür değil, daha zengin bir önerme görünümünün TASARIM
TASLAĞIDIR. Bunu DSL'in yöneldiği biçim olarak okuyun; bugün bir
taktiğin aldığı şey `TacticProp`'tur.
:::

`Proposition`, `CoreTerm` üzerinde ayrımlı bir görünümdür:

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // propositional equality
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // escape hatch
```

`@quote`, bir Verum ifadesini bir `CoreTerm`'e yükseltir:

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }`, `?{…}` ara yerleştirmeleri yerine konmuş biçimde
`expr` ifadesini temsil eden bir `CoreTerm` oluşturur. `prop_eq`,
Önermeler üzerinde yapısal eşitlik için bir stdlib yardımcısıdır.

### 2.2 Alt hedef yayımı {#2-2-subgoal-emission}

Yapısal taktikler hedefi ayrıştırır:

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

Alt hedef listesi düzenleyici tarafından tüketilir; ardından her alt
hedef kalan taktik betiği tarafından kanıtlanır.

### 2.3 Bileşim {#2-3-composition}

Taktikler birleştiriciler (combinators) aracılığıyla birleşir:

```verum
// Try each tactic in turn; first success wins.
proof by first(refl_if_identical, split_conjunction, smt)

// Apply first, then apply second to each resulting subgoal.
proof by split_conjunction; auto

// Apply until no further progress.
proof by repeat(split_conjunction)

// Apply at most N times.
proof by repeat(n: 5, simp)
```

Birleştiricilerin kendileri de taktiktir. Yerleşik küme
(bkz. [Kanıtlar](./proofs.md) §"Birleştiriciler") genişletilebilir.

### 2.4 Yeniden yazma {#2-4-rewriting}

Bir yeniden yazma taktiği, bir yardımcı savı soldan sağa yeniden yazma
olarak uygular:

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // Look up the lemma's statement.
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // Expect it to be an equality l == r.
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // Find occurrences of lhs in the goal; replace with rhs.
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // nothing to rewrite
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

Verum'un yerleşik `rewrite` taktiği bu örüntünün bir özelleşmesidir;
kullanıcı tanımlı varyantlar (tek yönlü, sınırlı derinlik, koşullu)
aynı tarifi izler.

---

## 3. Taktik birleştiricileri: cebir {#3-tactic-combinators-the-algebra}

Düzenleyici, taktiklere küçük bir cebire sahip `Tactic` türü değerleri
olarak davranır:

```text
Tactic ::= atomic        -- any @tactic meta fn
        |  Tactic ; Tactic     -- sequence
        |  Tactic | Tactic     -- choice (first success wins)
        |  repeat(Tactic)
        |  try(Tactic)         -- never fails; Unknown on Failed
        |  all(Tactic)         -- apply to every subgoal
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → try second
        |  fail(msg: Text)     -- never succeeds
```

On iki semantik yasa geçerlidir. Bunlar yalnızca bir kez,
sadeleştiricinin, `verum tactic laws` CLI komutunun ve
`verum_verification::tactic_combinator` modülünün tamamının okuduğu
tek doğruluk kaynağı olan `crates/verum_smt/src/tactic_laws.rs`
dosyasından üretilen [taktik kataloğu](/tr/docs/tooling/tactic-catalogue#the-12-algebraic-laws)
sayfasında listelenmiştir.

Burada bir taktiği okurken önemli olan iki nokta:

- Özdeşlik elemanı `ok` değil **`skip`**'tir. `skip`, özdeşlik
  sadeleştirmesinin 0 yinelemeli tekrarıdır.
- Sıralı bileşim ve `orelse` birer monoid oluşturur: `;` özdeşlik
  elemanı `skip` ile, `||` özdeşlik elemanı `fail` ile. Düzenleyicinin
  ortak ön ekleri yukarı taşımasına ve almaşma zincirlerini
  düzleştirmesine olanak tanıyan şey budur.

`tactic_laws::normalize()`, `SIMPLIFIER_APPLIES` içindeki her yasayı
uygulayan bir sabit nokta yeniden yazmasıdır ve her kullanıcı taktiği
derleme zamanında bunun üzerinden normalleştirilir — böylece çalışan şey,
yazdığınız biçim değil kanonik biçimdir.

---

## 4. Stdlib taktikleri {#4-stdlib-tactics}

Stdlib birkaç taktik ailesiyle birlikte gelir. Hepsi `core.proof.tactics`
içindedir:

| Aile                  | Dosya                        | Amaç                                         |
|-----------------------|------------------------------|----------------------------------------------|
| `basic`               | `basic.vr`                   | refl, assumption, intro, split, left, right. |
| `decision`            | `decision.vr`                | auto, smt, omega, ring, field, simp, blast.  |
| `structural`          | `structural.vr`              | exists, witness, case, induction.            |
| `cubical`             | `cubical.vr`                 | transport, path, glue, hcomp.                |
| `combinators`         | `combinators.vr`             | first, repeat, try, all, fail, orelse.       |
| `scaffolding`         | `scaffolding.vr`             | have, show, suffices, let, obtain, calc.     |
| `unfolding`           | `unfolding.vr`               | rewrite, unfold, reduce.                     |

Her dosya bağımsız olarak gözden geçirilebilir. Kullanıcı tarafından
yazılan taktikler kullanıcı cog'larına gider; «standart» olmayı hak eden
taktikler stdlib RFC sürecinden geçer.

---

## 5. Çatı aksiyomlarına duyarlı taktikler {#5-framework-axiom-aware-tactics}

Bir taktik, kapanış adımı olarak bir `@framework` aksiyomuna atıfta
bulunabilir:

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // Emits the Baez-Dolan theorem as an asserted axiom.
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

Bir taktik üzerindeki `@framework` özniteliği, taktiğin kapattığı her
teorem tarafından **devralınır** — yani `proof by g2_symmetry` ile
sonlanan herhangi bir teorem, sertifikasında `baez_dolan` çatı
bağımlılığını taşır. `verum audit --framework-axioms --cone <mod>`
bunu otomatik olarak yakalar.

Güven modeli için [Çatı aksiyomları](./framework-axioms.md) belgesine
bakın.

---

## 6. Tanılar {#6-diagnostics}

### 6.1 Taktik başarısızlık tanısı {#6-1-tactic-failure-diagnostic}

`Failed(reason)` en üste yayıldığında, derleme hatası başarısız olan
taktiği ve kalan hedefini içerir:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }

Tactic stack:
    1. split               (produced 3 subgoals)
    2. all                 (applied induction_on_length to each)
    3. induction_on_length (failed at subgoal 2)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (from forall)
    * x: Int                (from forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (base + step manually)
    - proof by smt                           (brute force; may timeout)
    - proof by rewrite(insert_sorted_length); auto
```

«Önerilen sonraki taktikler» (`Suggested next tactics`),
`tactic_heuristics.rs` içinden gelen sezgisel önerilerdir; hedefi
kapatacakları garanti edilmez — insan için başlangıç noktalarıdır.

### 6.2 Telemetri {#6-2-telemetry}

`verum smt-stats --tactics` taktik başına kullanımı dökümler:

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

Hangi taktiklerin optimizasyon çabasını hak ettiğine karar vermek veya
yeni bir taktiğin kullanımının yaygın benimsenmeyi gösterdiğini fark
etmek için yararlıdır.

---

## 7. Düzenleyiciyi genişletme {#7-extending-the-orchestrator}

Tek bir `@tactic meta fn` işlevinin yeterli olmadığı nadir durumlarda
(örn. geri izleme gerektiren eşgüdümlü çok adımlı arama), derleme
zamanında birden çok taktik kaydeden bir aşama-1 meta işlevi olan bir
**taktik sağlayıcı** (tactic provider) kaydedebilirsiniz:

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

Sağlayıcı, kanıt-arama başlatma evresi sırasında çalışır ve kayıtları
sonraki taktik betikleri tarafından görülebilir. Aşama semantiği için
[Metaprogramlama → aşamalandırma](../language/meta/staging.md) belgesine
bakın.

---

## 8. Taktikleri test etme {#8-testing-tactics}

Taktikler diğer her Verum kodu gibi test edilebilir:

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

Taktik testleri `verum test --meta` aracılığıyla aşama 1'de (meta
yürütme) çalışır; çalışma zamanı ikilileri üretmezler.

---

## 9. Karşı-örüntüler {#9-anti-patterns}

Taktik yazarken kaçınılması gereken beş örüntü.

:::caution{title="Bugün hiçbir linter bunları işaretlemez"}
`verum_smt` veya `verum_verification` içinde bir taktik ağacını bu
biçimler açısından inceleyen hiçbir şey yoktur ve `W501` hiçbir hata
kodu kayıt defterinde yer almaz. Derleyicide bu dizenin her geçişi tek
bir dosyadaki bir belge yorumudur ve tamamen farklı bir tanıyı —
yumuşak-başarısızlık geri dönüş uyarısını — adlandırır:

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — all three are ///
```
Listeyi derleyicinin sizin için yakalayacağı bir şey olarak değil,
yazarlık rehberliği olarak okuyun.
:::

1. **İlerleme denetimi olmadan sınırsız `repeat`** — `repeat(smt)`
   bilinmeyen hedeflerde sonsuza kadar dönebilir. Her zaman
   `repeat(n: 10, smt)` ile sınırlayın veya `try(repeat(smt))`
   kullanın.
2. **Mutlak hipotez adlarına dayanan taktik** — kullanıcılar hipotezleri
   yeniden adlandırır; taktik sessizce bozulur. Bunun yerine
   `hyps.find(|h| h.ty == expected_ty)` kullanın.
3. **`@tactic meta fn` içinden yan etkiler** — meta işlevler tanım
   gereği saf olmalıdır; herhangi bir G/Ç veya mutasyon bir
   aşamalandırma ihlalidir. Aşama denetleyicisi saf olmayan taktik
   gövdelerini reddeder.
4. **`Failed` üzerinde tanısı olmayan taktik** — her zaman bir neden
   dizesi ekleyin; tek başına «failed» yardımcı değildir.
5. **Atıfsız `@framework` özniteliği** — boş atıf, güven sınırının
   numaralandırılamadığı anlamına gelir; `verum audit` bunu bir
   gerileme olarak işaretler.

---

## 10. Meta-programlama ilkelleri {#10-meta-programming-primitives}

Üç meta-programlama taktik-ifadesi varyantı, Ltac2 tarzı kanıt betiği
üretiminin derleme zamanı temelini oluşturur:

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

Ters tırnak kısayolu yoktur: `` `(auto; simp) `` sözcük çözümleyicinin
bildiği bir belirteç değildir; dilbilgisinin tanımladığı ve `core/`'un
105 dosyada kullandığı biçim `quote { … }`'tur.

`Quote(t)`, `t`'yi yürütmeden *temsil eden* birinci sınıf bir değer
döndürür. Tutamaç kullanıcı tanımlı bir taktiğe argüman olarak
geçirilebilir, başka tutamaçlarla birleştirilebilir veya daha sonra
`Unquote` aracılığıyla çağrılabilir. Derleme sırasında Quote düğümü
bir `skip_strategy()` birleştiricisine derlenir — eşleşen bir Unquote
çalışana kadar iç taktiğin yan etkileri ateşlenmez.

Semantik sözleşme: `Quote(t)`, `t`-etkisizdir. Çözücü, Unquote'a kadar
`t`'nin etkilerini gözlemlemez.

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)`, iç taktiği mevcut kanıt bağlamına ekler ve yürütür.
`Unquote(Quote(t)) ≡ t` gidiş-dönüş değişmezi yapısal olarak zorunlu
kılınır — `compile_tactic`, `Unquote(Quote(_))` örüntüsünü eşleştirir
ve ara sarmalamayı soyarak doğrudan `t`'yi derlemekle özdeş bir
birleştirici katmanı çıktısı üretir.

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()` mevcut hedefin ifadesinin anlık bir görüntüsünü yakalar
ve meta-taktiklerin yapıbozumuna uğratabileceği, inceleyebileceği veya
başka bir meta-taktiğe geçirebileceği bir tutamaç döndürür. Hedefi
değiştiren sonraki taktikler anlık görüntüyü geriye dönük olarak
güncellemez — bu bir görünüm değil, bir değerdir.

---

## 11. Cebirsel yasalar ve normalleştirme {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws`, her birleştiricinin uyduğu cebirsel yasaları
ve sıcak yolda `compile_tactic` üzerinden geçirilen bir `normalize()`
sabit nokta sadeleştiricisini sağlar. Derlenen her taktik, yürütücüye
ulaştığında kanonik biçimdedir.

### 11.1 Yasalar {#11-1-the-laws}

| Yasa | İfade |
|------|-------|
| L1 AndThen sol özdeşlik  | `skip ; t ≡ t` |
| L2 AndThen sağ özdeşlik  | `t ; skip ≡ t` |
| L3 AndThen birleşme özelliği | `(a;b);c ≡ a;(b;c)` (kanonik biçim: sağa birleşmeli) |
| L4 OrElse sol özdeşlik   | `fail \| t ≡ t` |
| L5 OrElse sağ özdeşlik   | `t \| fail ≡ t` |
| L7 Repeat sıfır açılım   | `Repeat(t, 0) ≡ skip` |
| L8 Repeat bir açılım     | `Repeat(t, 1) ≡ t` |
| L9 OrElse-eşgüçlü (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Uygulanmayan**: `t ; t ≡ t`. Çözücü izleme yan etkileri çağrı
başına farklılık gösterebilir, dolayısıyla AndThen-eşgüçlülüğü güvenli
değildir. L9 yalnızca pratikte ikinci çağrının asla çalışamayacağı
yaprak Single'lara uygulanır (OrElse başarıda kısa devre yapar).

### 11.2 Normalleştirme neden önemlidir {#11-2-why-normalization-matters}

Kullanıcı tarafından yazılmış `Seq(GoalIntro, body)` taktiği yama öncesi
`AndThen(skip, body)` olarak derlenir ve yürütücü `body`'den önce
işlemsiz bir skip adımı dağıtır. Normalleştirme bağlandığında, her
derleme çıktısı skip/fail özdeşlikleri kaldırılmış biçimde sağa
birleşmelidir — yürütücünün gördüğü biçim, kullanıcının yazdığı
biçimdir.

### 11.3 Özdeşlik elemanları {#11-3-identity-elements}

  * `skip()` — Simplify'ın sıfır yinelemeli Repeat'i (başarılı olur, etkisizdir)
  * `fail()` — `Single(Custom("fail"))` (her zaman başarısız olur)

`skip` ve `fail` bilerek farklı biçimlerdedir çünkü *farklı* monoidlerin
yutan elemanlarıdır (sırasıyla AndThen ve OrElse).

---

## 12. Stdlib taktik kütüphanesi yerleşimi {#12-stdlib-tactic-library-layout}

Standart taktik kütüphanesi, `core.proof.tactics` altında konuya özgü
yedi dosyada düzenlenmiştir:

| Dosya | Taktikler | Sayı |
|-------|-----------|------|
| `basic.vr`       | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr`  | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr`     | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr`  | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr`     | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic` | 10 |
| `meta.vr`        | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Toplam: 51 bildirilmiş taktik. `mount core.proof.tactics.*` tüm
kütüphaneyi çeker; yalnızca bir alt kümesini istediğinizde konuya özgü
`mount core.proof.tactics.arithmetic.*` kullanımı deyimseldir.

---

## 13. Taktik paketi kayıt defteri {#13-tactic-package-registry}

Cog düzeyindeki taktik paketi kayıt defteri, taktik adlarını içsel
katman yerine bağımlılık katmanında bağlar. Dört tüketici sınıfı:

  1. **stdlib** (`Stdlib` kapsamı) — `core.proof.tactics.*`
  2. **kullanıcı projesi** (`Project` kapsamı) — yerel `@tactic`
     bildirimleri
  3. **içe aktarılan cog'lar** (`ImportedCog` kapsamı) — üçüncü taraf
     taktik paketleri
  4. **verify CLI** — her DSL referansı için ad arama

### 13.1 Gölgeleme {#13-1-shadowing}

Arama sırası:

```
Project > ImportedCog (kayıt sırası) > Stdlib
```

İlk eşleşme kazanır. Proje-yerel bir taktik her zaman aynı ada sahip
stdlib'i veya içe aktarılan bir cog'u gölgeler. Gölgeleme örtük değil
açıktır — ikisi de `auto` tanımlayan iki içe aktarılan cog çatışmaz;
daha önce kaydedilen cog belirlenimci olarak kazanır.

### 13.2 Yinelenen kayıt {#13-2-duplicate-registration}

Aynı `(package, name)` çiftini iki kez kaydetmek
`E701 duplicate_tactic_registration` ile başarısız olur. Bir paketi
iki farklı kapsam altında kaydetmek (örn. bir kez `Project`, bir kez
`Stdlib` olarak) `E702 package_scope_conflict` ile başarısız olur —
genellikle bir manifest birleştirme hatasıdır.

---

## 14. Genişletme noktaları {#14-extension-points}

- **Cog manifestleri aracılığıyla taktik paketleri**: `cog add
  @math/ring-proofs` içe aktarılan bir taktik paketini otomatik olarak
  `ImportedCog` kapsamına bağlar.
- **SyGuS güdümlü taktik sentezi**: `synthesize` stratejisi, işlev
  gövdesi sentezinden tüm taktik bileşimlerini önermeye doğru uzanır.
- **Bağımlı türler için quote/unquote**: mevcut alıntılama önermeleri
  ve birinci dereceden terimleri destekler; Π / Σ / Path terimleri için
  daha zengin alıntılama doğal uzantıdır.
- **Taktik profilleme**: bir kanıt çalıştırmasından taktik başına
  alev grafiği (flamegraph), hangi taktiklerin kanıt arama süresine
  egemen olduğunu belirler.

---

## 11. Ayrıca bkz. {#11-see-also}

- [Kanıtlar](./proofs.md) — yerleşik taktik başvurusu.
- [Güvenilir çekirdek](./trusted-kernel.md) — her taktiğin nihai olarak
  ürettiği şey.
- [Çatı aksiyomları](./framework-axioms.md) — taktiklerin devraldığı
  güven etiketi sistemi.
- [Metaprogramlama](../language/meta/overview.md) — taktikleri
  çalıştıran aşama-1 yürütme modeli.
- [Başvuru → taktikler](../reference/tactics.md) — `proof by …`
  blokları için sözdizimsel başvuru.
