---
sidebar_position: 6
title: "Taktik DSL"
description: "Verum belgeleri: Taktik DSL."
locale: "tr"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/tr/docs/verification/tactic-dsl"
---

# Taktik DSL {#tactic-dsl}

> Bir taktik, bir kanıt hedefini dönüştüren veya kapatan yapılandırılmış
> bir kanıt stratejisidir. Verum'un taktik DSL'i `tactic` anahtar
> sözcüğü aracılığıyla doğrudan dilbilgisinin içine yerleştirilmiştir,
> cebirsel bir birleştirici (combinator) katmanı üzerinden bileşir ve
> `core.proof.tactics` altında sekiz konuya özgü modüle yayılmış 56
> taktikten oluşan bir standart kütüphane sunar.

[Kanıtlar](./proofs.md) bölümünde açıklanan yerleşik taktikler DSL'in
ilkel yapılarını oluşturur; kullanıcı kütüphaneleri ve standart
kütüphane, tamamen aynı yüzey üzerinde daha üst düzey stratejiler kurar.
Bu sayfa özel `tactic` bildirimlerini, kanıt durumu türlerini,
birleştirici cebirini, meta programlama ilkellerini ve standart kütüphane
yerleşimini kapsar.

:::note{title="Yüzey biçimleri ve güven sınırı"}
Özel taktikler öznitelik olarak değil, `tactic` anahtar sözcüğüyle
(`tactic name(...) { ... }`) bildirilir. Tüm taktikler — yerleşik,
standart kütüphane ve kullanıcı tarafından yazılanlar — Verum'un
güvenilir hesaplama tabanının dışında yaşar: bir taktiğin kurduğu her
kanıt terimi `verum_kernel` tarafından yeniden denetlenir ve SMT destekli
taktikler çözücü güven sınırına tabi kalır (`replay_smt_cert`, opak
çözücü izlerini çekirdek türetimleri olarak kabul etmek yerine
`Err(KernelError.UnsupportedSmtCertificate)` döndürür).
:::

---

## Hızlı başlangıç — özel taktikler ve doğrulanmış teoremler {#quick-start}

Yerleşik taktikler (`auto`, `omega`, `cases`, `refl`, `apply`) ile
kapatılan `@verify(formal)` teoremlerinin yanında `tactic` anahtar
sözcüğüyle yeniden kullanılabilir taktik birleştiricileri bildirin:

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

Taktik bildirimini tür denetiminden geçirmek ve teoremi çözücü ile kanıt
çekirdeği aracılığıyla kapatmak için `verum verify` çalıştırın:

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="Mevcut taktik genişletme sınırı"}
Kullanıcı tanımlı `tactic` bildirimleri ayrıştırılır, tür denetiminden
geçer ve `compile_tactic` / `tactic_laws::normalize()` aracılığıyla
derlenir. `proof by custom_tactic()` biçimindeki özel adlandırılmış
taktiklerin doğrudan kanıt arama dağıtımı `verum verify` içine halen
bağlanmaktadır; bugün yükümlülükleri uçtan uca kapatmak için yerleşik
taktikleri (`auto`, `omega`, `cases`, `refl`, `apply`) kullanın.
:::

---

### Çalıştırılabilir taktik örneği {#runnable-tactic-example}

Teoremi yerleşik `auto` taktiği tarafından kapatılan ve yanında çalıştırılabilir bir `main` bulunduran bağımsız bir dosyayı çalıştırın:

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. Yürütme modeli {#1-the-execution-model}

Bir taktik, tür denetleyicisi teoremin ifadesini ayrıntılandırdıktan
sonra ve kanıt terimi doğrulamasından önce, `verum verify` komutunun
kanıt arama evresi sırasında çalışır.

```mermaid
flowchart LR
    A[Teorem ifadesi<br/>ayrıntılandırılmış AST] --> B[Taktik ayrıştırıcısı<br/>TacticExpr]
    B --> C[compile_tactic +<br/>tactic_laws::normalize]
    C --> D[TacticCombinator<br/>yürütücüsü]
    D -->|alt hedefler| D
    D -->|kanıt terimi| E[Çekirdek doğrulaması]
    E --> F[Teorem denetlendi]
```

Yüzey taktik ifadeleri (`grammar/verum.ebnf` içindeki `tactic_expr`),
`verum_ast::decl::TacticExpr` içine ayrıştırılır (iç
`verum_smt::user_tactic::TacticExpr` temsilinden farklıdır),
`compile_tactic` aracılığıyla `TacticCombinator` ağaçlarına derlenir ve
yürütmeden önce `verum_smt::tactic_laws::normalize()` üzerinden
normalleştirilir.

Verum standart kütüphanesi düzeyinde (`core.math.tactics`), taktik
yürütmesi `ProofState` ve `TacticResult` aracılığıyla modellenir:

| Varyant | Anlambilim |
|---|---|
| `TacticResult.Success { remaining_goals }` | Taktik başarılı oldu; boş bir `remaining_goals` listesi kanıtı kapatırken, boş olmayan girdiler açık alt hedefleri temsil eder. |
| `TacticResult.Failure { reason }` | Taktik hedefi kapatamadı veya ilerletemedi; `reason` tanı metnini taşır. |

---

## 2. Bir taktik yazma {#2-writing-a-tactic}

### 2.1 Bildirim dilbilgisi {#2-1-declaration-grammar}

Özel taktikler `tactic` anahtar sözcüğüyle bildirilir (`grammar/verum.ebnf`
içindeki `tactic_decl`):

```verum
tactic name<T: Bound>(param: Type = default) {
    // let bağlamaları, if/else, match, fail(...) ve taktik ifadeleri
}
```

Parametreler hem taktik DSL türlerini (`Expr`, `Type`, `Tactic`,
`Hypothesis`, `Int`, `Prop`) hem de isteğe bağlı varsayılan değerlerle
birlikte keyfi somut Verum türlerini (`Float`, `Text`, `List<Expr>`,
`Maybe<TacticProp>` gibi) kabul eder.

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

Parametreli çok biçimli taktikler tür parametrelerini kısıtlayabilir ve
başka adlandırılmış taktikleri bileştirebilir:

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

Bir teoremin kanıt bloğu içinde özel taktikleri adıyla (isteğe bağlı
tür argümanları ve parantezlerle) çağırın:

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 Kanıt durumu ve hedef türleri (`core.math.tactics`) {#2-2-proof-state-and-goal-types-core-math-tactics}

Standart kütüphane, kanıt durumu veri modelini `core/math/tactics.vr`
içinde sunar:

```verum
// Kaynak: `core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

`core.math.tactics` içindeki yardımcı işlevler doğrudan `ProofState`
üzerinde işlem yapar:

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — en üst
  düzey önermelerden başlangıç kanıt durumunu oluşturur.
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult`
  — durum dönüştüren bir taktik işlevini uygular.
- `all_solved(state: ProofState) -> Bool` — `state.goals` boş
  olduğunda `true` döndürür.
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState`
  — odaklanılan hedefin başına yerel bir hipotez ekler.
- `close_goal(state: ProofState) -> ProofState` — odaklanılan hedefi
  boşalttıktan sonra düşürür.

### 2.3 Taktik blokları içinde denetim akışı {#2-3-control-flow-inside-tactic-blocks}

Taktik blok gövdeleri (`grammar/verum.ebnf` içindeki `tactic_stmt`),
yerel `let` bağlamalarını, `if`/`else` zincirlerini, `match`
dağıtımını ve açık `fail(expr)` çıkışlarını destekler:

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle kayıtlı bir meta-işlev değildir"}
`@llm_oracle`, `verum_ast::meta_fn::REGISTRY` içinde kayıtlı değildir.
Olağan ifade konumunda bilinmeyen bir `@name(...)` çağrısı
`error<E0410>: unknown meta-function` hatasıyla reddedilir. Bir `tactic`
gövdesinin içinde gövde, ifade konumu meta-işlev denetimi olmadan ayrıştırılır;
yukarıdaki bloğu çalıştırılabilir bir çalışma zamanı kâhini yerine bir
kâhin taktiğinin amaçlanan biçimi olarak okuyun.
:::

### 2.4 Bileşim ve birleştiriciler {#2-4-composition-and-combinators}

Taktikler, `grammar/verum.ebnf` (`tactic_expr`) tarafından tanımlanan
blok ve liste birleştiricileriyle bileşir:

```verum
// Seçenekleri sırayla dene; ilk başarı kazanır (blok biçimi `;` kullanır).
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// Liste biçimi köşeli parantezler içinde `,` kullanır.
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// Sıralı bileşim: ilkini uygula, ardından ikinciyi alt hedeflere uygula.
tactic split_and_close() {
    split; auto
}

// Açık geri dönüşlü deneme.
tactic ring_or_smt() {
    try { ring } else { smt }
}

// Sabit noktaya kadar tekrarla (`repeat(n)`, grammar/verum.ebnf içinde
// ayrılmıştır ve henüz verum_fast_parser tarafından kabul edilmez).
tactic simplify_loop() {
    repeat { simp }
}

// Kalan her açık hedefe uygula veya etkin hedefe odaklan (`focus(n)`,
// grammar/verum.ebnf içinde ayrılmıştır ve henüz verum_fast_parser tarafından kabul edilmez).
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. Taktik birleştiricileri: cebir {#3-tactic-combinators-the-algebra}

Dahili olarak `compile_tactic`, yüzey taktik ifadelerini `TacticCombinator`
ağaçlarına (`Single`, `AndThen`, `OrElse`, `Repeat`, `TryFor`, `WithParams`,
`IfThenElse`, `ParOr`) indirger.

Bu birleştiricileri on iki anlamsal yasa yönetir. Tam liste,
sadeleştiricinin, `verum tactic laws` CLI komutunun ve
`verum_verification::tactic_combinator` modülünün başvurduğu tek
doğruluk kaynağı olan `crates/verum_smt/src/tactic_laws.rs` ile
desteklenen [taktik kataloğu](/tr/docs/tooling/tactic-catalogue#the-12-algebraic-laws)
sayfasında yer alır.

İki cebirsel özdeşlik özellikle önemlidir:

- Sıralı bileşimin (`;`) birim elemanı **`skip`**'tir (`Simplify`'ın
  sıfır yinelemeli tekrarı: hiçbir etki olmadan başarılı olur).
- Seçimlemenin (`|`) birim elemanı **`fail`**'dir
  (`Single(Custom("fail"))`: her zaman başarısız olur).

Sıralı bileşim `(; , skip)` ve seçimleme `(| , fail)` kendi başlarına
birer monoid oluşturur; bu da kanıt anlambilimini değiştirmeden
kanonik normalleştirmeyi mümkün kılar.

---

## 4. Cebirsel yasalar ve normalleştirme {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()`, `compile_tactic`'in her `Ok`
çıktısı üzerinde çağrılan bir sabit nokta sadeleştiricisidir. Derlenmiş
bir taktik yürütücüye ulaştığında sağa birleştirme ve birim eleman
elemesi zaten çalışmış olur.

### 4.1 Temel yeniden yazım yasaları {#4-1-core-rewrite-laws}

| Yasa | İfade |
|---|---|
| L1 AndThen sol birim | `skip ; t ≡ t` |
| L2 AndThen sağ birim | `t ; skip ≡ t` |
| L3 AndThen birleşme | `(a ; b) ; c ≡ a ; (b ; c)` (sağa birleşmeli kanonik biçim) |
| L4 OrElse sol birim | `fail \| t ≡ t` |
| L5 OrElse sağ birim | `t \| fail ≡ t` |
| L6 OrElse birleşme | `(a \| b) \| c ≡ a \| (b \| c)` (sağa birleşmeli kanonik biçim) |
| L7 Repeat sıfır açılım | `Repeat(t, 0) ≡ skip` |
| L8 Repeat bir açılım | `Repeat(t, 1) ≡ t` |
| L9 OrElse-eşgüçlü (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Sadeleştirilmeyen**: `t ; t ≡ t`. Çözücü izi yan etkileri ve istatistik
sayaçları yinelenen çağrılar arasında farklılık gösterebilir; bu nedenle
AndThen-eşgüçlülüğü bilerek dışarıda bırakılmıştır. L9 yalnızca kısa
devre davranışının, ilki başarılı olursa ikinci dalın asla
çalışmayacağını garanti ettiği yaprak `Single` taktiklerine uygulanır.

### 4.2 Normalleştirme neden önemlidir {#4-2-why-normalization-matters}

`Quote` ve `GoalIntro` gibi meta programlama düğümleri birleştirici
katmanında `skip` adımlarına derlenir. `compile_tactic` içinde
`normalize()` çalıştırmak gereksiz `AndThen(skip, body)` sarmalayıcılarını
ortadan kaldırır ve yapısal olarak eşdeğer taktiklerin paketler arasında
eşit karşılaştırılması için belirlenimci kanonik birleştirici ağaçları
üretir.

---

## 5. Meta programlama ilkelleri {#5-meta-programming-primitives}

Dört standart kütüphane meta taktiği `core/proof/tactics/meta.vr` içinde
yer alır ve `verum_smt::user_tactic::TacticExpr` içindeki `Quote`,
`Unquote` ve `GoalIntro` varyantlarına eşlenir:

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }`, bir taktik ifadesini yürütmeden birinci sınıf bir
değer olarak yakalar. (Sözcük çözümleyicide ters tırnak kısayolu
yoktur; dilbilgisi biçimi `quote { ... }` şeklindedir.) Derleme sırasında
`Quote(t)`, `skip()`'e indirgenir — eşleşen bir `unquote` onu
yürütene kadar iç taktiğin etkileri tetiklenmez.

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)`, alıntılanmış bir taktiği geçerli kanıt bağlamına
ekler ve yürütür. `Unquote(Quote(t)) ≡ t` gidiş-dönüş değişmezi,
gereksiz quote/unquote sarmalayıcılarını doğrudan soyup atan
`compile_tactic` tarafından yapısal olarak zorunlu kılınır.

### 5.3 `goal_intro` ve `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro`, incelenebilen veya yardımcı taktiklere geçirilebilen
yerel bir tutamaç içine geçerli kanıt hedefinin anlık görüntüsünü alır;
`hypotheses_intro` ise yerel hipotez listesinin anlık görüntüsünü alır.
Kanıt durumunu dönüştüren sonraki taktikler, daha önce alınmış bir
anlık görüntüyü geriye dönük olarak değiştirmez.

---

## 6. Çerçeve aksiyomu farkındalıklı kanıtlar ve taktikler {#6-framework-axiom-aware-tactics}

`@framework(id, "citation")` özniteliklerini `axiom`, `theorem`, `lemma`
veya `corollary` bildirimlerine yerleştirin (`verum_fast_parser` şu anda
`tactic` öğelerindeki dış öznitelikleri düşürmektedir ve
`verum audit --framework-axioms` komutu `Theorem`, `Lemma`, `Corollary`
ve `Axiom` bildirimlerini inceler):

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

`@framework(id, "citation")` içindeki çerçeve tanımlayıcısı tırnaksız
bir tanımlayıcıdır (dizge değişmezi değildir). Proje genelindeki her
çerçeve atfını incelemek ve hangi teoremlerin belirli bir aksiyoma
bağımlı olduğunu izlemek için şu komutları çalıştırın:

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

Güven modeli ve atıf kuralları için [Çerçeve aksiyomları](./framework-axioms.md)
sayfasına bakın.

---

## 7. Tanılar ve profilleme {#7-diagnostics-and-profiling}

### 7.1 Taktik başarısızlığı tanıları {#7-1-tactic-failure-diagnostics}

Bir taktik hedefi kapatamadığında doğrulayıcı, kalan hedef ve kapsam
içindeki hipotezlerle birlikte başarısız olan taktik adımını bildirir:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 Doğrulama süresini profilleme {#7-2-profiling-verification-time}

Yükümlülük başına doğrulama süresini (teorem kanıtları ve sözleşme
denetimleri dahil) incelemek için `--profile-obligation` seçeneğini,
toplu çözücü ve kuram başına istatistikler içinse `verum smt-stats`
komutunu kullanın:

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. Modüler taktik paketleme {#8-modular-tactic-packaging}

Alana özgü bir taktik ailesini modüller veya cog'lar arasında paylaşmak
için, özel bir modülde parametreli `tactic` öğeleri bildirin ve bunları
`public mount` ile yeniden dışa aktarın:

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

Aşağı akış modülleri, tıpkı `core.proof.tactics` modülünün sekiz alt
modülünü yeniden dışa aktarması gibi, tüm aileyi
`mount my_cog.ring_tactics.*;` ile bağlar.

---

## 9. Taktikleri test etme {#9-testing-tactics}

Kanıt durumu yardımcı işlevlerini standart `@test` işlevleriyle test
edin ve özel `tactic` bildirimlerini temsili `theorem` bildirimleri
üzerinde deneyin:

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

Birim testlerini `verum test` ile (`--filter` ile filtreleyerek)
çalıştırın ve taktikle kapatılan teoremleri `verum verify` ile
doğrulayın:

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. Yazım ilkeleri {#10-authoring-guidelines}

Beş pratik kuralı izleyerek özel taktikleri öngörülebilir ve
sürdürülebilir tutun:

1. **`repeat` döngülerini koruyun.** Sınırsız `repeat { smt }`,
   karar verilemez hedeflerde sonsuz döngüye girebilir; sonlanan
   sadeleştirme adımlarını kullanmayı veya hata verebilecek adımları
   `try { ... } else { ... }` içine sarmayı tercih edin (sınırlı
   `repeat(n)` biçiminin EBNF içinde ayrıldığını ve henüz
   ayrıştırılmadığını unutmayın).
2. **Kırılgan hipotez adlarından kaçının.** Kullanıcılar yerel bağlamaları
   yeniden adlandırır; yerel değişken adlarını sabit kodlamak yerine
   önerme biçimine göre arama yapan taktikleri (`assumption`,
   `contradiction`, `rewrite`) tercih edin.
3. **Taktikleri saf tutun.** Taktikler kanıt ayrıntılandırma ve arama
   sırasında çalışır; dış G/Ç'ye veya gizli değişebilir duruma dayanmayın.
4. **Net başarısızlık nedenleri sağlayın.** `fail(...)` çağırırken
   çağıranların tanıya göre hareket edebilmesi için eksik ön koşulu veya
   desteklenmeyen hedef biçimini belirtin.
5. **Çerçeve aksiyomlarına her zaman atıf yapın.** Her
   `@framework(id, "citation")` işaretçisi boş olmayan bir atıf dizgesi
   taşımalıdır; hatalı biçimlendirilmiş işaretçiler
   `verum audit --framework-axioms` denetiminde başarısız olur.

---

## 11. Stdlib taktik kütüphanesi yerleşimi {#11-stdlib-tactic-library-layout}

Standart taktik kütüphanesi (`core/proof/tactics/`), **56** taktik
bildiren **sekiz** konuya özgü dosya halinde düzenlenmiştir (tümü
`core/proof/tactics/mod.vr` tarafından herkese açık olarak yeniden
dışa aktarılır):

| Dosya | Taktikler | Sayı |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Toplam: **8 dosyada 56 bildirilmiş taktik**.
`mount core.proof.tactics.*;` tüm kütüphaneyi kapsama getirir; yalnızca
tek bir aile gerektiğinde `mount core.proof.tactics.arithmetic.*;` gibi
konuya özgü içe aktarmalar deyimseldir.

Alana özgü cebirsel, kategorik ve HoTT taktikleri (`ring_law`,
`field_law`, `group_law`, `lattice_law`, `category_law`,
`category_simp`, `functor_law`, `cubical`, `descent_check`,
`topos_simp`, `homotopy`, `oracle`, `norm_num`, `decide`, `assumption`,
`contradiction`) ek olarak `core.math.tactics` içinde yer alır.

---

## 12. Taktik paketi kayıt defteri {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry`, taktik adlarını
sabit kodlanmış derleyici içkinleri yerine cog bağımlılık katmanında
bağlar. Dört tüketici kapsamına hizmet eder:

1. **Stdlib (`Stdlib` kapsamı)** — `core.proof.tactics.*`.
2. **Kullanıcı projesi (`Project` kapsamı)** — geçerli projenin `.vr`
   dosyalarındaki yerel `tactic` bildirimleri.
3. **İçe aktarılan cog'lar (`ImportedCog` kapsamı)** — proje
   manifestine eklenen üçüncü taraf taktik paketleri (ör.
   `verum deps add <package>` yoluyla).
4. **Verifier CLI** — kanıt betiklerindeki taktik başvuruları için ad
   çözümlemesi.

### 12.1 Gölgeleme {#12-1-shadowing}

Arama, kapsamları belirlenimci bir öncelik sırasıyla tarar:

```text
Project > ImportedCog (kayıt sırası) > Stdlib
```

İlk eşleşme kazanır. Proje-yerel bir taktik aynı ada sahip içe aktarılan
bir cog veya stdlib taktiğini gölgeler; içe aktarılan cog'lar arasında ise
daha önce kaydedilen paket belirlenimci olarak kazanır.

### 12.2 Yinelenen kayıt ve kapsam çakışmaları {#12-2-duplicate-registration-and-scope-conflicts}

Aynı `(package, name)` çiftini iki kez kaydetmek
`E701 duplicate_tactic_registration` döndürür. Bir paketi iki farklı
kapsam altında kaydetmek (örneğin bir kez `Project`, bir kez `Stdlib`
olarak) `E702 package_scope_conflict` döndürür.

---

## 13. Ayrıca bkz. {#13-see-also}

- [Kanıtlar](./proofs.md) — yerleşik taktikler ve yapılandırılmış kanıt
  sözdizimi.
- [Araçlar → Taktik kataloğu](../tooling/tactic-catalogue.md) — 12
  cebirsel birleştirici yasası ve `verum tactic` CLI alt komutları.
- [Güvenilir çekirdek](./trusted-kernel.md) — yerel kanıt terimlerini
  denetleyen çekirdek kuralları.
- [Çerçeve aksiyomları](./framework-axioms.md) — bir derlem boyunca
  denetlenen açık güven atıfları.
- [Başvuru → taktikler](../reference/tactics.md) — `proof by …`
  blokları için sözdizimsel başvuru.
