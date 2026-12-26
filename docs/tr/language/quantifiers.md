---
sidebar_position: 32
title: Niceleyiciler
description: "forall ve exists — evrensel ve varoluşsal olarak nicelenmiş ifadeler."
locale: "tr"
canonicalId: "language/quantifiers"
canonicalSha256: "7e7194128ff50d6a"
slug: "/tr/docs/language/quantifiers"
---

# Niceleyiciler {#quantifiers}

Verum **birinci sınıf niceleyici ifadelerine** — `forall` ve `exists` —
sahiptir; bunlar bir ifadenin beklendiği her yerde kullanılabilir:
iyileştirmelerin içinde, `ensures` / `requires` yan tümcelerinde, `@verify`
denetimlerinde ve teorem bildirimlerinde. Bunlar çalışma zamanı ilkelleri
**değildir**; derleyici onları doğrulayıcı için SMT terimlerine indirger.

## Üç bağlama biçimi {#the-three-binding-forms}

```ebnf
forall_expr =
    'forall' , quantifier_bindings , '.' , expression ;

exists_expr =
    'exists' , quantifier_bindings , '.' , expression ;

quantifier_bindings =
    quantifier_binding , { ',' , quantifier_binding }
    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ]
    , [ 'where' , expression ] ;
```

Dilbilgisi üç biçimi birleştirir:

### Tür tabanlı — *küme türün kendisidir* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

Okunuşu: "her `x` tam sayısı için `x + 0 == x`", "`y² = 2` koşulunu
sağlayan bir `y` kayan noktalı sayısı vardır".

### Koleksiyon tabanlı — *küme bir değerdir* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

Okunuşu: "`xs`'in her elemanı pozitiftir", "`users` içinde bir yönetici
vardır".

Koleksiyon ifadesi `IntoIterator` protokolünü gerçeklemelidir ve öğe
türü çıkarsanır.

### Birleşik — *açık tür, açık tanım kümesi* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

Tanım kümesinin türü belirsiz olduğunda (jenerikler, değişmezler, dilim
aralıkları) yararlıdır.

## Koşullar — `where Q(x)` {#guards-where-q-x}

İsteğe bağlı bir `where` yan tümcesi tanım kümesini filtreler:

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

Anlambilimsel olarak `forall x in S where Q(x). P(x)`, `∀ x∈S. Q(x) ⇒ P(x)`
ifadesine; `exists x in S where Q(x). P(x)` ise `∃ x∈S. Q(x) ∧ P(x)`
ifadesine karşılık gelir.

## Çoklu bağlayıcılar {#multiple-binders}

Niceleyiciler virgülle ayrılmış bir bağlama listesi alır:

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // list has a duplicate
```

Sonraki bağlayıcılar öncekilere başvurabilir — soldan sağa iç içe
geçerler:

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // sorted array
```

Açık iç içe geçme biçimi olan `forall i. forall j. ...` ile eşdeğerdir.

## Nerelerde kullanılabilirler {#where-they-are-allowed}

### İyileştirmelerde {#in-refinements}

Bir alanın iyileştirmesi üzerindeki niceleyiciler her değeri kısıtlar:

```verum
type SortedList is List<Int>
    where forall i in 0..self.len()-1. (self)[i] <= (self)[i+1];

type UniqueIds is List<Id>
    where forall i in 0..self.len(), j in 0..self.len()
           where i != j. (self)[i] != (self)[j];
```

:::note{title="Neden parantezler var ve neden tek satırda"}

Bir niceleyici gövdesi içindeki `self[i]` reddedilir — `unexpected operator
'=='` — oysa niceleyicisiz bir iyileştirmede `self[0] == 1` ve bir
niceleyici içinde bir parametre için `xs[i]` ayrıştırılır. `(self)[i]`
ve `self.get(i)` bugün çalışan iki yazılıştır. Ayrıca bağlayıcı listesi
tek satırda kalmalıdır: `forall i in …,` yazılıp `j in …` sonraki
satıra alınırsa reddedilir.

:::

:::caution{title="Bir TÜR üzerindeki nicelenmiş iyileştirme henüz ayrıştırılamıyor"}
Niceleyici sorunsuzdur ve `where` sorunsuzdur — ayrıştırıcının tür
konumunda kabul etmediği şey ikisinin birleşimidir:

    type C is Int where value > 0;                        parses
    fn f(..) where ensures (forall i in 0..3. xs[i] > 0)  parses
    type D is List<Int> where forall i in 0..3. self[i] > 0;
      -> error<E018>: Parse error: unexpected operator `>`,
                      expected operator `=>`

`grammar/verum.ebnf` buna izin verir — `value_where_clause = 'where',
['value'], refinement_expr` ve `refinement_expr = expression`, ve bir
niceleyici bir ifadedir. Yani dilbilgisi ve bu sayfa hemfikirdir; geride
kalan ayrıştırıcıdır.

Ayrıştırıcı yetişene kadar, nicelenmiş biçimi değeri oluşturan veya
tüketen işlevler üzerindeki `requires` / `ensures` içine yazın —
aşağıdaki bölüm bunu anlatır ve bu biçim ayrıştırılıp denetlenir.
:::

### `requires` / `ensures` içinde {#in-requires-ensures}

İşlev ön ve son koşulları:

```verum
fn dedup<T: Eq>(xs: &List<T>) -> List<T>
    where ensures forall x in result.
                    (xs.contains(x)) &&
                    count(result, x) == 1
{
    ...
}
```

### `@verify` içinde {#in-verify}

SMT destekli belirtim denetimleri:

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### Teoremlerde ve lemmalarda {#in-theorems-and-lemmas}

Kanıt DSL'i bunları olağan biçimde kullanır — bkz.
[proof-dsl](/tr/docs/language/proof-dsl):

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## Bağlayıcı olarak örüntüler {#patterns-as-binders}

Bağlayıcı yalnızca bir tanımlayıcı değil bir **örüntüdür**, bu nedenle
yapıbozumu yapabilirsiniz:

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

Bu, niceleyici bağlama yan tümcesinin dilbilgisindeki `pattern` üretimini
kullanması sayesinde çalışır.

## `.` ayırıcısı {#the-separator}

Bir niceleyicinin gövdesi `.` (birebir nokta) ile başlatılır. Her zaman
zorunludur — bağlayıcı listesi ile gövde arasında ayrıştırmayı belirsizlikten
uzak tutar:

```verum
forall x: Int. x * 2 == x + x        // ok
forall x: Int x * 2 == x + x         // parse error — need `.`
```

## Anlambilim ve sonlanma {#semantics-and-termination}

Niceleyiciler **saf mantıktır**: çalışma zamanı yürütme modelleri yoktur.
Verum onları değerlendirmeye çalışmaz — onları denetler.

- **Sonlu** bir koleksiyon (`in` biçimi) üzerinde bir SMT çözücü genellikle
  niceleyiciyi bir tümel (ve) ya da tikel (veya) birleşime açar.
- **Sonsuz** bir tür (örn. `Int`) üzerinde doğrulayıcı, hedefi çözmek
  için SMT kuramına (`QF_LIA`, `QF_NIA`, `QF_LRA`, diziler vb.) dayanır.

SMT yönlendiricisi vazgeçerse `@verify(thorough)` (paralel portföy) kipine
geçmeyi veya [proof-dsl](/tr/docs/language/proof-dsl) aracılığıyla açık
bir kanıt yazmayı düşünün.

## SMT çözücünün çözebileceği niceleyiciler yazmak {#writing-quantifiers-that-the-smt-solver-can-solve}

Birkaç temel kural:

1. **Sınırlı tanım kümelerini yeğleyin.** `forall i in 0..n. ...` neredeyse
   her zaman `forall i: Int. (0 <= i && i < n) => ...` biçiminden daha kolaydır.
2. **İç içe niceleyicileri açın.** Seçim `i`'den bağımsız olduğunda
   `forall i. exists j. P` ifadesi `exists j. forall i. P` ifadesinden daha
   zordur. Matematik izin veriyorsa sıralamayı değiştirin.
3. **Niceleyicileri ortadan kaldırmak için iyileştirme türleri kullanın.**
   `List<Int> { forall x in self. x > 0 }` gibi bir tür niceleyiciyi tür
   sınırına iter ve her çağrı noktasının ön koşulu düşürmesine olanak tanır.
4. **Son koşullarda `exists` kullanmaktan kaçının.** `exists` içeren bir
   `ensures`, bir **skolemleştirmedir** (skolemisation) — çözücünün bir
   tanık üretmesi gerekir. Mümkün olduğunda tanığı kendiniz sağlayın.

## Gösterim özet tablosu {#notation-cheatsheet}

| ∀ / ∃ biçimi                   | Verum sözdizimi                          |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## Ayrıca bkz. {#see-also}

- **[İyileştirme Türleri](/tr/docs/language/refinement-types)**.
- **[Kanıt DSL'i](/tr/docs/language/proof-dsl)** — teoremler, taktikler.
- **[Bağımlı Türler](/tr/docs/language/dependent-types)** — Π/Σ.
- **[verification/smt-routing](/tr/docs/verification/smt-routing)**.
