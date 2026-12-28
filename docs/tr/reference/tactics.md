---
sidebar_position: 10
title: Taktik Kataloğu
description: "Tüm yerleşik taktikler — imzalar, anlam bilimi ve hangisinin ne zaman kullanılacağı."
locale: "tr"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/tr/docs/reference/tactics"
---

# Taktik Kataloğu {#tactic-catalogue}

Taktikler, Verum'un kanıt DSL'inin fiilleridir. Bir taktik, bir kanıt
durumunu — her biri bir varsayımlar bağlamına sahip sıfır veya daha fazla
açık hedefi — yeni bir kanıt durumuna dönüştürür. Bir `proof by T` ifadesi,
`T` taktiği kanıt durumunu sıfır hedefe indirdiğinde başarılı olur.

Bu sayfa, her **yerleşik** taktiğin başvuru kaynağıdır. DSL sözdizimi
için bkz. [Kanıt DSL'i](/tr/docs/language/proof-dsl).

Dilbilgisi:

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## Hızlı başlangıç {#quick-start}

Çalıştırılabilir bir `fn main()` ile birlikte `theorem` bildirimlerinin içinde
`proof by auto` kullanarak aritmetik özdeşlikleri otomatik olarak çözün:

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## Önemsiz (trivial) taktikler {#trivial-tactics}

### `trivial` {#trivial}

Tanımsal olarak doğru olan hedefleri çözer: `true`, `0 <= 0`,
`forall x: Unit. x == ()` ve basit dönüşlü (reflexive) eşitlikler.

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

Bir hedef, geçerli varsayımlardan biriyle **birebir** aynıysa hedefi kapatır.

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

Varsayımlar mantıksal bir çelişki içeriyorsa (örn. `h: False` veya `a > b`
ile birlikte `a <= b`) herhangi bir hedefi kapatır.

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## Giriş (introduction) taktikleri {#introduction-tactics}

### `intro` {#intro}

Hedeften bir değişken veya varsayım ekler:

- `forall x: T. P(x)` → bağlamda `x: T` ile birlikte `P(x)`.
- `P -> Q` → bağlamda `h: P` ile birlikte hedef `Q` olur.

```text
// Hedef: forall n: Int. n == n
proof {
    intro n;
    // Şimdi: n: Int, hedef: n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

Hedef artık bir `forall` veya gerektirme (implication) olmayana kadar
`intro` taktiğini yineler. Yaygın bir açılış hamlesidir.

### `exact(term)` {#exact-term}

Tam kanıt terimini sağlar — çağıran kişi bir tanığa sahip olduğunda
kullanılır.

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

Bir lemmayı veya varsayımı uygular. Hedefi lemmanın sonucuyla eşleştirir;
kalan öncüller yeni alt hedefler olur. Taktik arka ucu, çıkarılan aynı
argümanları sonuca ve her öncüle yerine koyar. Yalnızca bildirilen lemma
parametreleri çıkarılabilir; işlev ve yüklem adları sabit kalır. Açık
argümanlar ifade yapılarını korur ve bildirilen argüman sayısıyla eşleşmek
zorundadır. Bir hedefi uydurmak için farklı çıkarılmış değerlerle
değiştirilemezler. Varoluşsal bağlayıcılar, evrensel olarak örneklenebilir
lemma parametreleri değildir.

```text
// Hedef: 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## Sadeleştirme taktikleri {#simplification-tactics}

### `simp` {#simp}

Yeniden yazma tabanlı sadeleştirici. Sabit bir noktaya ulaşılana kadar
yerleşik sadeleştirme lemma kümesini ve kapsamdaki eşitlikleri uygular.

```text
proof by simp
```

`simp`, cebirsel özdeşlikler, önemsiz kapsayıcılar ve standart kütüphane
lemmaları için ilk denenmesi gereken taktiktir.

Verum'da adlandırılmış argüman çağrı sözdizimi yoktur; sadeleştirmeye
ek lemmalar sağlamak için `simp_with([lemma1, lemma2])` kullanın. Taktik
arka ucu, söz konusu varsayımın dönüşümünü denetleyebilene kadar
`simp at hypothesis` biçimini reddeder; istenen işlem yerine açma
(unfolding) veya hedef sadeleştirme koymaz.

### `unfold(name)` {#unfold-name}

Bir tanımı bir adım genişletir. `simp` saydamsızlık (opacity) nedeniyle
reddettiğinde yararlıdır:

```text
proof {
    unfold is_sorted;          // yüklemi genişlet
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

Verilen eşitliğe göre hedefi soldan sağa yeniden yazar (`rewrite` veya kısa
takma adı `rw`). Sağdan sola (ters) yeniden yazma için eşitlik teriminden
önce `<` koyun (`rewrite < eq`). İsteğe bağlı bir `at hyp` yan tümcesi,
kanıt arka ucu tarafından desteklenen yerlerde bir varsayımı hedefler:

```text
proof {
    rewrite add_comm(a, b);    // `a + b` ifadesini `b + a` ile değiştirir
    rewrite < add_zero(a);     // ters yön
    simp
}
```

## Aritmetik taktikler {#arithmetic-tactics}

### `omega` {#omega}

**Presburger aritmetiği** için karar yordamı — +, −, sabitle çarpma, <, ≤,
=, ≠ ve niceleyiciler içeren doğrusal tamsayı aritmetiği.

Şunları çözer:

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

Doğrusal olmayan hedefleri **çözmez** (`a * b == b * a` başarısız olabilir,
`a * a >= 0` başarısız olur). Bunlar için `ring` kullanın.

### `ring` {#ring}

Değişmeli halkalardaki eşitliklere karar verir — `Int`, `Float`, `Rational`
ve kullanıcı tanımlı halkalardaki polinom özdeşlikleri.

```verum
proof by ring          // (a + b)² = a² + 2ab + b² için
```

### `field` {#field}

`ring` gibidir ancak cisimler üzerindedir — sıfır olmayanlara bölmeye izin
verir. Paydaların sıfır olmadığına dair varsayımlar gerektirir.

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## Yapısal taktikler {#structural-tactics}

### `induction(target)` {#induction-target}

Eski taktik arka ucu işaretli tamsayı tümevarımını destekler. Sıfırda,
negatif olmayan `k` için `k + 1` noktasında ve pozitif olmayan `k` için
`k - 1` noktasında yükümlülükler oluşturur. Teoremin önkoşulları her hedefte
yerine konur; ilgisiz bir öncülde verilmezler.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

Oluşturulan her yükümlülük bir dal gerektirir. Yazılan dal kanıtları,
özgün hedefin otomatik olarak karar verilebilir olup olmadığına bakılmaksızın
denetlenir. Bir `have` ifadesi gerçekte üretilen bağlamdan kanıtlanmalıdır;
bir tümevarım varsayımı icat edemez. Adlandırılmış yapıcı kalıpları, genel
yapısal tümevarım, güçlü tümevarım ve iyi temelli tümevarım, bu arka ucun
henüz sağlamadığı denetlenmiş tipli yok ediciler (eliminators) gerektirir ve
açıkça reddedilir.

### `cases(target)` {#cases-target}

Adlandırılmış bir taktik, bir Boole parametresini veya ayrık (disjunctive)
varsayımı bölebilir. Yapılandırılmış durumlar bağlamasız değişmez kalıplar
veya açık yüklemler kullanır. Koruma kapsamını kanıtlamaları ve her dalda
özgün sonucu tesis etmeleri gerekir. Bağlayıcı ve yapıcı kalıpları ayrı
tipli karşılık kanıtı gerektirir.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

Ağır yapısal arama — `intro`lar, `cases`, `simp`, `assumption` ve sınırlı
bir lemma uygulama kümesini dener. `auto` yeterince güçlü olmadığında ancak
hedef hâlâ önermesel veya basitçe nicelenmiş olduğunda en iyisidir.

## Otomasyon {#automation}

### `auto` {#auto}

Ana iş gücü. `intros`, `simp`, `assumption`, `omega` ve kapsamdaki lemmalar
üzerinde sınırlı bir aramayı birleştirir. `@verify(formal)` bir işlev
tarafından hiçbir taktik belirtilmediğinde varsayılandır.

`auto` **hiçbir parametre almaz** — `tactic auto() { auto }`. İletilecek
bir `depth`, `lemmas` veya `timeout` ayarı yoktur ve dilde adlandırılmış
argüman çağrı biçimi de hiç yoktur: `grammar/verum.ebnf` içindeki `arg_list`
bir ifadeler listesidir, bu nedenle `auto(depth = 8)` yazımı `depth = 8`
kısmını bir atama olarak ayrıştırır ve `unbound variable: depth` hatasıyla
başarısız olur.

Kütüphanenin bir taktiği çeşitlendirme yolu bir seçenekler torbası değil,
**ayrı bir taktiktir** — `simp()` yanında `simp_with(lemmas)`, `intro()`
yanında `intro_as(name)`, `destruct(var)` yanında `destruct_as(...)`.
Bir aramaya fazladan lemma getirmek için onları adlandırın:

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

Hedefi SMT katmanına teslim eder — yönlendirici tarafından seçilen tek bir
bağdaştırıcı veya bir portföy. Bkz.
[verification/smt-routing](/tr/docs/verification/smt-routing).

```text
proof by smt
```

`smt` de hiç parametre almaz — `tactic smt() { smt }`. Arka uç, mantık ve
zaman aşımı bir çağrı argümanı değil, yönlendiricinin kararıdır; onu neyin
yönlendirdiğini görmek için
[verification/smt-routing](/tr/docs/verification/smt-routing) sayfasına
bakın.

## Kübik tip kuramı {#cubical-type-theory}

### `cubical` {#cubical}

Eşitlikleri kübik akıl yürütmeyle çözer: kübik tip kuramında `transport`,
`hcomp` ve tutarlılık yasaları. `HottPath<T>(a, b)` yollarını içeren kanıtlar
için gereklidir.

Bkz. [verification/cubical-hott](/tr/docs/verification/cubical-hott).

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## Kategori kuramı {#category-theory}

### `category_simp` {#categorysimp}

Değişmeli diyagramları ve kategorik özdeşlikleri sadeleştirir.
`id ; f = f`, `f ; (g ; h) = (f ; g) ; h`, funktor yasalarını, monad
yasalarını, eklenik (adjunction) yasalarını bilir.

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

`core.math.tactics` içinde `tactic category_law<C: Category>()` olarak
bildirilmiştir (değer parametresi yoktur). Kategorik hedef üzerinde otomatik
olarak yönlendirme yapar — bir yasa adı argümanı almadan birim, birleşme ve
funktor/monad yasalarını uygular.

### `descent_check` {#descentcheck}

Bir örtüler kategorisi üzerindeki bir inşanın tutarlı olduğunu doğrular —
demet kuramsal (sheaf-theoretic) ve şema kuramsal (scheme-theoretic)
doğrulama bağlamlarında kullanılır.

## Birleştiriciler {#combinators}

### `;`  (sıralama) {#sequencing}

Taktikleri sırayla çalıştırır. Yaygın deyim:

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

`t` başarısız olursa (hedefleri değiştirmeden bırakır veya hata verirse),
bunun yerine `t2` çalıştırılır.

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

`try { t } else { trivial }` için kısaltmadır — `t` hiçbir şey yapmasa
bile asla başarısız olmaz.

### `repeat { t }` ve `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }`, ilerleme durana kadar `t` taktiğini uygular
(`TacticExpr::Repeat(Heap<TacticExpr>)`). Sınırlı `repeat(n) { t }` biçimi
`grammar/verum.ebnf` içinde ayrılmıştır ve henüz `verum_fast_parser` veya
taktik değerlendiricisi tarafından kabul edilmemektedir.

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

Her `t_i` taktiğini sırayla dener; ilk başarılı olan kazanır. Hepsi başarısız
olursa `first` başarısız olur.

```text
proof by first {
    omega ;         // ucuz, genellikle işe yarar
    ring ;
    smt             // ağır son çare
}
```

### `all_goals { t }` {#allgoals-t}

Önceki taktik tarafından üretilen her alt hedefe `t` taktiğini uygular:

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

Uygulanan indekslenmemiş biçim, `t` taktiğini etkin hedefe uygular. Açık bir
hedef yığını boyunca indekslenmiş seçim bu taktik yüzeyi tarafından
desteklenmez; bir dalı seçmek için `focus(i)` kullanmaya güvenmeyin.
Dalların farklı kanıtlara gereksinim duyduğu durumlarda açıkça denetlenmiş
`case` gövdeleri kullanın.

## Kullanıcı tanımlı taktikler {#user-defined-tactics}

:::caution{title="Bir tactic gövdesi ayrıştırılır ancak denetlenmez"}

Ad çözümleme ve tür denetimi bir `tactic` gövdesine girmez. Aynı iki satır
`fn` içinde reddedilir ve `tactic` içinde kabul edilir:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepted, rc=0
    let best: Int = "not an int";                 // accepted, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Yalnızca sözdizimsel bozukluklar yakalanır — ayrıştırıcı gövdeye girer. Bu
nedenle bir taktik içeren dosya üzerinde temiz bir `verum check` sonucu,
taktiğin gövdesinin neye başvurduğu veya türlerinin uyuşup uyuşmadığı
hakkında hiçbir şey söylemez. Bu sayfadaki gövdeleri biçimin örnekleri
olarak okuyun ve kendi taktiklerinizi yazarken derleyiciden yardım
beklemeyin.

:::

`tactic name<generics>(params) { body }`, yerleşik ve kullanıcı tanımlı
taktikleri birleştiren bir taktik bildirir. Taktikler çok biçimli, tipli ve
yapılandırılmıştır — varsayılanlı tipli parametreler, açık tür değişkenleri
alabilir ve olağan birleştiricilere ek olarak `let`, `match`, `if` ve
`fail` ile kanıt aramalarını kurabilirler.

### Minimal biçim {#minimal-form}

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### Genel taktikler {#generic-tactics}

Taktikler türlerle parametrelendirilebilir — bir kez yazıp bir kuramın her
modeli üzerinde uygulamak için vazgeçilmezdir:

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

Tür argümanları çağrı yerlerinde açılı parantezlerle geçirilir:
`category_law<C>()`, `functor_law<F.Source>()`.

### Tipli parametreler {#typed-parameters}

Parametreler hem klasik *tür (kind)* biçimlerini (`Expr`, `Type`, `Tactic`,
`Hypothesis`, `Int`, `Prop`) hem de herhangi bir somut türü kabul eder.
İsteğe bağlı bir varsayılan değer `= expr` ile sağlanır:

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle kayıtlı bir meta işlev değildir"}

`@llm_oracle`, `verum_ast::meta_fn::REGISTRY` içinde kayıtlı değildir.
Sıradan ifade konumunda bilinmeyen bir `@name(...)` çağrısı
`error<E0410>: unknown meta-function` hatasıyla reddedilir. Bir `tactic`
gövdesinin içinde (`TacticProp` kullanan `core/math/tactics.vr` gibi),
gövde tür denetimi yapılmadan ayrıştırılır. Yukarıdaki bloğu bir kâhin
(oracle) taktiğinin amaçlanan biçimi olarak okuyun; aşağıdaki parametre
türü tablosu bundan etkilenmez.
:::

| Parametre türü | Anlam                                                      |
|----------------|------------------------------------------------------------|
| `Expr`         | Herhangi bir ifade — olduğu gibi bağlanır, gövdede yerine konur |
| `Type`         | Bir tür ifadesi                                            |
| `Tactic`       | Yüksek mertebeden bir taktik (taktik alan bir taktik)      |
| `Hypothesis`   | Kapsamdaki bir varsayıma başvuran basit bir tanımlayıcı    |
| `Int`          | Bir tamsayı değişmezi                                      |
| `Prop`         | Birinci sınıf bir önerme                                   |
| *herhangi bir tür* | Keyfî tipli parametre — `Float`, `List<T>`, `Maybe<U>`, … |

### Yapılandırılmış taktik gövdeleri {#structured-tactic-bodies}

Taktik gövdeleri yalnızca birleştirici dizileri değildir — yerel durum
taşıyabilir ve değerler üzerinde dallanabilirler:

- `let name: T = expr;` — Lean'in monadik `let x ← …` yapısına benzer yerel
  bağlama. Bağlanan değer taktik dizisinin geri kalanında kullanılabilir.
- `match scrutinee { P => tactic, … }` — kalıp yönlendirmeli dallanma;
  her kol tam bir taktik ifadesidir.
- `if cond { t1 } else { t2 }` — koşullu taktik yürütmesi.
- `fail("reason")` — bu kanıt dalını bir tanıyla sonlandırır; kurtarma için
  kapsayan `try`/`first` birleştiricilerine beslenir.

### Dilbilgisi {#grammar}

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## Kopya kâğıdı: hangisine ne zaman başvurmalı {#cheat-sheet-when-to-reach-for-which}

| Hedef türü                                  | İlk deneme      | Yedek              |
|---------------------------------------------|-----------------|--------------------|
| Önemsiz eşitlik                             | `trivial`       | —                  |
| `H ⊢ H`                                     | `assumption`    | —                  |
| Doğrusal tamsayı aritmetiği                 | `omega`         | `smt`              |
| Polinom özdeşliği                           | `ring`          | `field`, `smt`     |
| İşaretli tamsayı tümevarımı                 | `induction`     | üretilen her yükümlülükte `auto` |
| Tek seferlik durum bölünmesi                | `cases`         | `blast`            |
| Bilinen bir lemmayla yeniden yazma          | `rewrite`       | `simp_with([...])` |
| Adlandırılmış bir tanımı genişletme         | `unfold`        | `simp`             |
| Bilinmeyen — genel SMT kuramı               | `smt`           | `auto`             |
| Kübik yol / HoTT                            | `cubical`       | —                  |
| Kategori / funktor / monad yasası           | `category_simp` | `category_law`     |
| "Bir tanığım var"                           | `exact`         | `apply`            |
| "Evrensel niceleyicileri ve gerektirmeleri ele" | `intros`    | `auto`             |
| Bilmiyorum — bırak motor denesin            | `auto`          | `smt`, `blast`     |

## Ayrıca bkz. {#see-also}

- **[Kanıt DSL'i](/tr/docs/language/proof-dsl)** — theorem/lemma/axiom
  bildirimleri, `calc`, yapılandırılmış kanıtlar.
- **[verification/smt-routing](/tr/docs/verification/smt-routing)** — `smt`
  taktiğinin tek bir bağdaştırıcı ile portföy arasında nasıl seçim yaptığı.
- **[verification/cubical-hott](/tr/docs/verification/cubical-hott)** —
  derinlemesine `cubical` taktiği.
- **[cookbook/calc-proofs](/tr/docs/cookbook/calc-proofs)** — calc zinciri
  örnekleri.
