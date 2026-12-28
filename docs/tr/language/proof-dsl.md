---
sidebar_position: 27
title: "Kanıt DSL'i"
description: "Verum'da teoremler, lemmalar, taktikler ve hesaplamalı kanıtlar."
locale: "tr"
canonicalId: "language/proof-dsl"
canonicalSha256: "cdc03b65601071d1"
slug: "/tr/docs/language/proof-dsl"
---

# Kanıt DSL'i {#the-proof-dsl}

Verum'un kanıt DSL'i, iyileştirme türlerinin ve `ensures` yan tümcelerinin
ötesinde biçimsel doğrulama için dil düzeyindeki yüzeydir. Teoremleri
doğrudan kaynak kodda ifade edip kanıtlamanıza, özel taktikler yazmanıza
ve makine tarafından denetlenebilir sertifikalar çıkarmanıza olanak tanır.

Bu sayfa `theorem`, `lemma`, `axiom`, `corollary`, `tactic`, `calc` ve
yapılandırılmış kanıtların (`have`/`show`) sözdizimini ve anlambilimini
belgeler. Taktik kataloğu için bkz.
**[reference/tactics](/tr/docs/reference/tactics)**. Motorun bir arka ucu
nasıl seçtiğini öğrenmek için bkz.
**[verification/smt-routing](/tr/docs/verification/smt-routing)**.

:::caution{title="Bir tactic gövdesi ayrıştırılır ancak denetlenmez"}

Ad çözümleme ve tür denetimi bir `tactic` gövdesinin içine girmez. Aynı
iki satır `fn` içinde reddedilirken `tactic` içinde kabul edilir:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepted, rc=0
    let best: Int = "not an int";                 // accepted, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Yalnızca sözdizimsel bozukluklar yakalanır — ayrıştırıcı gövdeye girer.
Dolayısıyla bir taktik içeren bir dosya üzerinde temiz bir `verum check`
çalışması, taktiğin gövdesinin neye başvurduğu veya türlerinin uyuşup
uyuşmadığı hakkında hiçbir şey söylemez. Bu sayfadaki gövdeleri yapının
örnekleri olarak okuyun ve kendi taktiklerinizi yazarken derleyiciden
yardım beklemeyin.

:::

## Hızlı Başlangıç {#quick-start}

Özdeşlikleri somut tamsayılar üzerinde denetleyen çalıştırılabilir bir `fn main()` ile birlikte `proof by auto` aracılığıyla otomatik olarak kanıtlanan bir `theorem` ve bir `lemma` ifade edin:

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## Beş bildirim biçimi {#five-declaration-forms}

### `theorem` — kanonik biçim {#theorem-the-canonical-form}

Bir teorem, kanıtı bulunan adlandırılmış bir önermedir.

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- Parametre listesi evrensel olarak nicelenmiş değişkenleri verir.
- `requires` / `ensures` ön ve son koşulları belirtir.
- Bir veya daha fazla `ensures` yan tümcesini `: P` izlerse, kanıt aynı varsayımlar altında her son koşulu ve `P` önermesini sağlamalıdır.
- `proof` gövdesi kanıt terimidir — bir taktik ifadesi, açık bir
  terim veya yapılandırılmış bir blok.

### `lemma` — yardımcı sonuçlar {#lemma-auxiliary-results}

Sözdizimsel olarak `theorem` ile özdeştir; yalnızca diğer kanıtların
içinde kullanılan yardımcılar için tasarlanmıştır. Lemmalar, adları
kapsam içinde olduğunda taktik aramasına (`auto`, `blast`, `smt`) katılır.

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` — kanıtlanmamış varsayımlar {#axiom-unproven-assumptions}

Bir `axiom`, kanıt olmadan bir önerme ifade eder. Derleyici bunu kabul
eder; **certified** doğrulama stratejisi, geçişli olarak aksiyomlara
bağlı olan bir kanıtta sonlanmayı reddeder (böylece aksiyom kullanımı
görünür olur ve denetlenir).

Bir aksiyomun gövdesi ileri sürdüğü önermedir — parametreler üzerinden
evrensel olarak nicelenir. Bunu yazmanın kanonik yolu `ensures`
kullanmaktır:

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  AND  0 + a == a  AND  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

Anlambilim:

| Mevcut yan tümceler             | İleri sürülen önerme                  |
|---------------------------------|---------------------------------------|
| `ensures E₁, …, Eₙ`             | `E₁ ∧ … ∧ Eₙ`                         |
| `requires R` + `ensures E`      | `R → E`                               |
| `requires R₁, …, Rₖ` (eski)     | `R₁ ∧ … ∧ Rₖ` (ensures gibi işlenir)  |
| Hiçbiri                         | `true`                                |

İdareli kullanın — her aksiyom güven modelinde bir sızıntıdır.

#### Protokol düzeyinde aksiyomlar {#protocol-level-axioms}

Aksiyomlar bir protokol gövdesinin içinde yer alabilir. Protokolün
**kuramının** bir parçası haline gelirler — o protokol için yazılan
her `implement` bloğu, her aksiyom için bir kanıt yükümlülüğü taşır
ve protokolün model kuramsal okumasını zorunlu kılar:

> Bir `implement P for T` bloğu, ancak ve ancak `P`'nin her aksiyomu
> `T`'nin somut işlemleri üzerinde geçerliyse `P` kuramının bir
> modelidir.

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

Doğrulama sırasında her `implement P for T` bloğu, `P`'nin her aksiyomunu
`T`'nin somut işlemlerine göre örnekler ve bunları hata-kapalı (fail-closed)
biçimde denetler:

- `implement` bloğu içindeki açık `proof <name> by <tactic>;` yan tümceleri,
  `P`'nin bildirilmiş bir aksiyomuyla eşleşmelidir (bilinmeyen adlar reddedilir)
  ve izin verilmeyen `admit`/`sorry` kullanımları olmadan her alt hedefi
  kapatmalıdır.
- Açık bir `proof` yan tümcesi bulunmayan protokol aksiyomları, doğrulama
  arka ucu (`auto`) tarafından otomatik olarak çözülür; yasaları ihlal eden
  gerçeklemeleri sessizce kabul etmek yerine bir karşı örnekle çürütür.

### `corollary` — çıkarımlar {#corollary-consequences}

Bir çıkarım (corollary), bir sonucu açık bir önerme veya son koşul olarak
ifade eder. Kanıtı, bir teorem veya lemma ile aynı denetlenen mekanizmaları
kullanır; adın kendisi tek başına hiçbir varsayım veya başka bir bildirime
bağımlılık eklemez.

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` — özel kanıt stratejileri {#tactic-custom-proof-strategies}

Kullanıcı tanımlı bir taktik, mevcut taktikleri yenilerinde birleştirir:

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

Adlandırılmış taktikler daha sonra herhangi bir `by` konumunda görünebilir:

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

Taktikler **jenerik**, **türlü** ve **yapılandırılmıştır**. Tek bir
taktik bildirimi şunları yapabilir:

- tür değişkenleri açabilir — `tactic category_law<C>() { … }`,
  `category_law<F.Source>()` ile çağrılır;
- varsayılan değerlere sahip türlü parametreler alabilir — `oracle(goal: Prop, confidence: Float = 0.9)`;
- monadik birleştirme ve örüntü yönelimli kanıt araması için gövde
  içinde `let`, `match`, `if`/`else` ve `fail` kullanabilir.

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle, kayıtlı bir derleyici meta-işlevi değildir"}

İfade konumundaki her `@name(...)` çağrısı, tür çıkarımından önce tek
`verum_ast::meta_fn::REGISTRY` otoritesine karşı denetlenir.
`@llm_oracle` ne kayıtlı bir derleyici meta-işlevi ne de kapsamda bir
`meta` bildirimi olduğu için, denetlenen kodda çağrılması `Unit` olarak
türlenmek veya `nil` değerine indirgenmek yerine doğrudan

    error<E0410>: unknown meta-function `@llm_oracle`

hatasıyla reddedilir (genişletilmemiş bir yerel `meta` bildirimine yapılan
çağrılar da benzer şekilde `error<E0441>` ile reddedilir). Bir `tactic`
gövdesinin içinde tür denetimi gövdeye girmez (yukarıda belirtildiği
gibi); bu nedenle orada yalnızca ayrıştırıcının `E0410` uyarısı
geçerlidir. `core/math/tactics.vr` içinde `tactic oracle`, bir şablon
taktiği olarak `@verify(formal)` taşır (bir `@cfg` özellik geçidi değil).
Yukarıdaki bloğu çalıştırılabilir bir kod yerine bir oracle taktiğinin
amaçlanan biçimi olarak okuyun.
:::

Tam dilbilgisi, parametre türü tablosu ve birleştirici başvurusu için bkz.
**[reference/tactics — Kullanıcı tanımlı taktikler](/tr/docs/reference/tactics#user-defined-tactics)**.

## Üç kanıt gövdesi biçimi {#three-proof-body-shapes}

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic` {#proof-by-tactic}

Sıkıştırılmış biçim. Taktik ifadesi tek bir taktik, bir dizi (`t1; t2`)
veya herhangi bir birleştirici olabilir.

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

Yapılandırılmış bir `proof by induction`, `proof by cases` veya
`proof by contradiction` yöntemi kendi dal kanıtlarına sahiptir. Böyle bir
yöntemi başka taktiklerle izlemek reddedilir: arkadan gelen hiçbir taktik
göz ardı edilemez. Dal kanıtlarını yöntemin içine koyun. `induction path;
exact(base)` gibi durum bloğu olmayan adlandırılmış eleme taktikleri
olağan taktik dizileri olarak kalır; destek, seçilen kanıt arka ucuna
bağlıdır.

Kanıt sözdizimi, sağlanan kanıtlar atılmadan denetlenir. Güçlü ve iyi
kurulmuş (well-founded) tümevarım ayrı yöntem kimliklerini korur; iyi
kurulmuş tümevarım kendi `ordered_by` bağıntısını gerektirir. Eski taktik
arka ucu, denetlenmiş eleyici ve iyi kurulmuşluk kanıtı olmadan her iki
yöntemi de reddeder; bunların yerine olağan tümevarımı koymaz. Bilinmeyen
yöntem adları reddedilir. Tekil yapılandırılmış kanıt adımları olarak
kullanılan iç içe yöntem veya terim gövdeleri, `using` niteleyicileri ve
desteklenmeyen taktik yapılandırma blokları da reddedilir. Adlandırılmış
hipotezler için olağan türlü teorem parametrelerini kullanın ve bir
çıkarımın sonucunu açıkça belirtin; `verum_fast_parser` eski `given` ve
`from` yan tümcelerini (bunlar yalnızca daha eski `grammar/verum.ebnf`
kurallarında kalmıştır) reddeder ve `proof by cases on <expr> { case ... }`
yapısını kabul eder.

Yapılandırılmış kanıt `let` bağlamalarındaki tür açıklamaları sözdizimi
ağacında korunur. Koruma doğrulamadan ayrıdır: eski taktik arka ucu yerel
tanımları, varoluşsal tanık çıkarmayı ve örüntü bağlama işlemlerini
reddeder çünkü bunların kapsamını, türlemesini ve tanımlılığını
denetlemez. Hesaplanmış bir değeri varsayılan bir önermeye dönüştürmemeli
veya mevcut bir serbest ad hakkında bir eşitlik ortaya koymamalıdır.
[Kaynak kanıt profilleri](../tooling/proof-repl.md), denetlenmiş
sertifikalar üreten biçimleri belirtir.

### `proof = term` {#proof-term}

Bir kanıt terimi — önermenin türünün açık bir ifadesi. Zaten yapıcı
(constructive) bir tanığınız olduğunda kullanılır.

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

Kanıt terimleri bağımlı türlerle birlikte çalışır — gövde, tür düzeyinde
olağan bir ifadedir.

### Yapılandırılmış kanıtlar — `proof { ... }` {#structured-proofs-proof}

Ara olguları adlandıran, insan tarafından okunabilir, adım adım kanıtlar.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...`, bağlama eklemeden önce bir ara önermeyi
  denetler. Atlanan bir gerekçelendirme bir tümevarım hipotezi sağlamaz.
- `show prop by ...` belirtilen bir önermeyi denetler; kapsayan kanıt
  kendi sonucunu da kapatmalıdır.
- Yalın bir taktik gerçek etkin hedefe karşı denetlenir. Başka bir taktik
  teoremi kanıtlayabilse bile başarısızlık bir hatadır.
- `obtain` ayrıştırılır, ancak kapsamlı tanık tanıtımı denetlenmediği
  için eski arka uç bunu reddeder.

### Durum kapsamı ve tümevarım yükümlülükleri {#case-coverage-and-induction-obligations}

Korumalı durumlar (guarded cases) önce korumalarının özgün bağlamı
kapsadığını kanıtlar, ardından her koruma altında özgün sonucu denetler.
Örüntü ve `where` korumaları tümel olarak birleştirilir. Örtüşen korumalar
izinlidir; eksik kapsam değildir.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

Eski taktik arka ucu için tam sayı tümevarımı üç yükümlülük kullanır:
sıfır, negatif olmayan bir ardıl adım ve pozitif olmayan bir öncül adım.
Bir `H(n) → P(n)` teoremi için adım hipotezi `H(n) → P(n)` şeklindedir;
ön koşul adımın gerçek hedefinde denetlenir. Bu, negatif değerler dahil
olmak üzere tüm matematiksel tam sayı tanım kümesini kapsar. Sabit
genişlikli makine aritmetiği karşılığını kurmaz.

Üretilen tümevarım yükümlülükleri joker dalları sırayla kabul eder.
Adlandırılmış yapıcı örüntüleri türlü karşılık kanıtı gerektirir ve bu
arka uç tarafından reddedilir. Tam bir örnek için bkz.
[taktik başvurusu](/tr/docs/reference/tactics#induction-target). Eski arka
uç yeniden oynatılmış bir yerel çekirdek sertifikası değil, taktik/SMT
çözümü raporlar. Kaynak kanıt profilleri kendi ayrı desteklenen
parçalarını ve bağımsız yeniden oynatma gereksinimlerini korur.

## Hesaplamalı kanıtlar — `calc` {#calculational-proofs-calc}

Her biri gerekçelendirilmiş bağıntılar zinciri; cebirsel dönüştürmeler
için kullanışlıdır:

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

Bağıntı `==`, `!=`, `<`, `<=`, `>`, `>=` operatörlerinden herhangi biri
olabilir. Her adımın gerekçelendirmesi adlandırılmış taktiği veya lemmayı
besler.

## Taktik birleştiricileri {#tactic-combinators}

Taktik dilbilgisi, daha büyük stratejiler kurmanıza olanak tanıyan beş
birleştiriciyi destekler:

| Birleştirici                         | Anlamı                                                    |
|--------------------------------------|-----------------------------------------------------------|
| `t1 ; t2`                            | `t1`'i uygula, ardından kalan hedef(ler)de `t2`'yi uygula. |
| `try { t } else { t2 }`              | `t`'yi çalıştır; başarısız olursa `t2`'ye geri dön.       |
| `try { t }`                          | `t`'yi çalıştır; başarısız olursa hiçbir şey yapma.       |
| `repeat { t }`                       | Başarısız olana dek `t`'yi uygula; sınırlı için `repeat(n) { t }`. |
| `first { t1 ; t2 ; t3 }`             | Başarılı olan ilk `t*`'ı uygula.                          |
| `all_goals { t }`                    | Her açık hedefe `t`'yi uygula.                            |
| `focus(i) { t }`                     | Yalnızca *i*-inci açık hedefe `t`'yi uygula.              |

Örnek:

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## Yerleşik taktik kataloğu {#built-in-tactic-catalogue}

Kısa bir özet — imzalar ve karşı örnekler için bkz.
[reference/tactics](/tr/docs/reference/tactics).

| Grup           | Taktikler                                                               |
|----------------|-------------------------------------------------------------------------|
| Önemsiz        | `trivial`, `assumption`, `contradiction`                                |
| Tanıtım        | `intro`, `intros`, `exact`, `apply`                                     |
| Sadeleştirme   | `simp`, `unfold`, `rewrite`                                             |
| Aritmetik      | `omega` (Presburger), `ring` (değişmeli halkalar), `field`              |
| Yapısal        | `induction`, `cases`, `blast`                                           |
| Otomasyon      | `auto`, `smt`                                                           |
| Kübik          | `cubical`                                                               |
| Kategori       | `category_simp`, `category_law`, `descent_check`                        |

`auto` asıl yük beygiridir — `simp`, `assumption` ve kapsamdaki hipotezler
ile lemmalar üzerinde sınırlı bir aramayı birleştirir.

`smt`, **yetenek yönlendiricisini** (capability router) hangi arka uç
kazanırsa ona SMT motoru üzerinden dağıtır — bkz.
[verification/smt-routing](/tr/docs/verification/smt-routing).

## `@verify` ile etkileşim {#interaction-with-verify}

`@verify(formal)` ek açıklamasına ve bir `ensures` yan tümcesine sahip
bir işlev, işlevin sınırında anonim bir teorem üretmeye eşdeğerdir:

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

doğrulayıcı açısından şununla aynıdır:

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

`@verify(formal)` başarısız olduğunda, açık `theorem` biçimine geçip
yapılandırılmış bir kanıt yazabilir ve `auto`'nun hedefi neden
kapatamadığını teşhis edebilirsiniz.

### Teoremlerde `@verify` yerleşimi {#verify-placement-on-theorems}

`theorem` öncesindeki bildirim özniteliği yerleşimine ek olarak, bir
öznitelik **parametre listesi ile sözleşme yan tümceleri arasına** da
yerleşebilir — HoTT / ∞-topos standart kütüphanesinin kullandığı yazım
budur:

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

Bu örnek Day evrişimi (convolution) modülünün içinden gelir. Sözleşmesi,
ön-demetlerin (presheaf) yerini değiştirmenin saklanan temel kategori
tutamağını koruduğunu denetler.

Ayrıştırıcı, bildirim ortasındaki `@attr(args)` özniteliklerini baştaki
özniteliklerle birlikte bildirimin öznitelik listesine ekler; bu nedenle
doğrulama kabulü her iki yerleşimde de (`formal | certified | runtime`)
istenen rejimi özdeş biçimde uygular.

## Niceleyiciler {#quantifiers}

Niceleyici ifadeleri bir ifadenin beklendiği her yerde — belirtimlerde,
iyileştirmelerde ve taktik argümanlarında — görünebilir.

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

Bunlar çözücü tarafından çözülen ifadelerdir. Varoluşsal bir öncül
yalnızca belirtilen kısıtlarını sağlar: negatif olmayan bir tanığın
varlığı, keyfi bir üst sınırın altında bir tanığın varlığını gerektirmez.
Türlü veya korumalı niceleyiciler de bir arka uç bir lemmayı örneklediğinde
silinemez.

Tam dilbilgisi için bkz. [Niceleyiciler](/tr/docs/language/quantifiers).

## Güven sınırları ve sertifikalar {#trust-boundaries-and-certificates}

Bir doğrulama ek açıklaması bir kip ister; bir kanıtın denetlendiğinin
kanıtı değildir. Çözücüyle çözme, yerel kanıt denetimi, yabancı çeviri ve
yürütülebilir kodla uyumluluk farklı güven sınırlarına sahiptir.

[Yerel kaynak profilleri](/tr/docs/tooling/native-proof-replay), desteklenen
kaynak yargılarını her iki yerel denetleyici algoritmasını kullanarak
denetler. Mantıksal profil bağımlı türleri ve özdeşlik kanıtlarını korur;
sonlu-işlev profili desteklenen işlev gövdelerini, yardımcı çağrıları ve
sözleşmeleri birbirine bağlar. Her profilin açık kabul sınırları vardır.
Desteklenmeyen sözdizimi ve tükenen kaynaklar kanıtlanmış ifadeler
sayılmaz. Bağımsız Lean yeniden oynatması, tüm Rust derleyicisinin bir
kanıtını değil, desteklenen sertifikaların ayrı bir denetimini sağlar.

Proje dışa aktarıcısı, tam türlü kaynak ifadelerini korumadığı için
yabancı kanıt hedeflerini reddeder. Desteklenen bir `verum check
--export-proofs` sertifika kısayolu yoktur. Tutulan oluşturucu bileşenleri
desteklenen açık argümanları korur ve önermelerini, bağlamalarını ya da
jenerik örneklemelerini çeviremedikleri kanıt gövdelerini reddeder. Bir
geri dönüş (fallback) veya tamamlanmamış bir iskelet sertifika değildir.
Yapıt anlamları ve yabancı kanıt hedefleri için gereken koşullar
hakkında bkz. [Kanıt Dışa Aktarımı](/tr/docs/verification/proof-export).

## Ayrıca bkz. {#see-also}

- **[reference/tactics](/tr/docs/reference/tactics)** — taktik kataloğu.
- **[verification/gradual-verification](/tr/docs/verification/gradual-verification)** — tam basamak.
- **[verification/smt-routing](/tr/docs/verification/smt-routing)** — çözücü bağdaştırıcılarının nasıl seçildiği.
- **[verification/proofs](/tr/docs/verification/proofs)** — çözümlü bir eğitim.
- **[verification/cubical-hott](/tr/docs/verification/cubical-hott)** — kübik
  taktikler ve yol türleri.
- **[language/quantifiers](/tr/docs/language/quantifiers)** — `forall`, `exists`.
