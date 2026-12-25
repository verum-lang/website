---
sidebar_position: 5
title: Bağımlı Türler
description: "Verum belgeleri: Bağımlı Türler."
locale: "tr"
canonicalId: "language/dependent-types"
canonicalSha256: "d140ff99a80e2c05"
slug: "/tr/docs/language/dependent-types"
---

# Bağımlı Türler {#dependent-types}

Verum tam bağımlı türleri — değerlere bağlı olan türleri — destekler.
Pratik uygulamalar arasında uzunluk dizinli diziler, kanıt taşıyan
API'ler ve kübik yüksek indüktif türler yer alır.

:::caution{title="Yol türü bölümü amaçlanan yüzeydir, çalışan bir yüzey değildir"}

Σ-türleri, Π-türleri ve bu sayfadaki uzunluk dizinli örnekler
çalışmaktadır. Daha aşağıda yer alan **yol / HoTT** bloğunda ise
okurun hemen karşılaşacağı iki sorun vardır.

**Dağıtılan kütüphaneyi içe aktarmak tür denetleyicisinde durur.**
`core/math/hott.vr`, türü `Path` değil `HottPath` olarak adlandırır:

```
mount core.math.hott.{ HottPath, refl };
fn same_value<T>(x: T) -> HottPath<T>(x, x) { refl(x) }

error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
```

**Bildirimleri kendiniz yazmak derlenir ve çalışır — ancak hiçbir şeyi
denetlemez.** `@builtin_*` çağrıları gerçekten de gerçek
`CubicalExtended` bayt koduna ulaşır; dolayısıyla bu şekilde oluşturulan
bir program bir değer üretir. Ancak ürettiği tür her şeyle birleşir:

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }

fn main() { let x: Int = myrefl(7); }
```

Bu dosya temiz denetlenir, çalışır ve `x=nil` yazdırır — bir `Int`
beklenen yerde kabul edilen ve hiçbir şey teslim etmeyen bir yol türü.
Sorun denetleyicinin bu biçimi görememesi değildir; aynı konumdaki
sıradan bir tür reddedilir:

```verum
public type Wrapped is { v: Int };
public fn wrap(x: Int) -> Wrapped { Wrapped { v: x } }

fn main() { let x: Int = wrap(7); }
// error<E400>: Type mismatch: expected 'Int', found 'Wrapped'
//   — bu blok bir karşı örnektir; asıl nokta reddedilmesidir.
```

Reddetme özellikle `@builtin_path` aracılığıyla bildirilen bir tür için
kayıptır ve bunun nedeni kod üretiminde (codegen) değil tür
denetleyicisindedir. `@builtin_*`, anlamı stdlib bildirim konumunda
yaşayan açık bir ad alanıdır; bu yüzden çıkarım, onun altındaki herhangi
bir ada *taze bir tür değişkeni* verir — bu da `Int` ile, `Wrapped` ile,
çevreleyen imzanın bildirdiği herhangi bir şeyle birleşir.

Bu çağrılara eskiden eşlik eden `warning<E0410>: unknown meta-function`
uyarısı artık yoktur ve hiçbir zaman doğru tanı da değildi: ayrıştırıcı,
tür denetleyicisi ile öznitelik doğrulayıcısının her ikisinin de taşıdığı
ön ek kuralından yoksundu; bu nedenle derleyicinin bilerek kabul ettiği
adları raporluyordu. Onun yerini alan şey yalnızca bir adı hiçbir şey
gerçekleştirmediğinde konuşur ve bunu bunun bilinebildiği yer olan kod
üretiminden yapar.

Yani DEĞERLER artık gerçektir — `@builtin_refl(x)`, `nil` olarak
derlenmek yerine `CubicalExtended` koluna ulaşır. TÜR ise hâlâ yukarıdaki
taze değişkendir; bu yüzden aşağıdaki örnek olmaması gereken yerde tür
denetiminden geçer. Kabul edilmesini değil, güvenceyi tasarım amacı
olarak okuyun.
:::

## Sigma türleri (bağımlı çiftler) {#sigma-types-dependent-pairs}

```verum
// Uzunluğu türünün bir parçası olan bir vektör.
type Vec is n: Int, data: [Int; n];

fn push(v: Vec, x: Int) -> Vec {
    (v.n + 1, v.data.push(x))
}
```

Bir `type ... is` konumundaki `name: Type` söz dizimi bağımlı bir bağlama
tanıtır. İkinci ve sonraki bileşenler daha önceki adlara başvurabilir.

## Pi türleri (bağımlı işlevler) {#pi-types-dependent-functions}

```verum
// Dönüş türü argümanına bağlı olan bir işlev.
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}

// Tüketici
fn main() {
    let xs: [Int; 10] = replicate(10, 0);
}
```

Π-türleri iyileştirme türlerinden doğal olarak doğar: `[T; n]` dönüş
türü, tür düzeyinde bir sayıya değil, `n` _değerine_ bağlıdır.

### Π'nin iki yüzey biçimi {#the-two-surface-forms-of-π}

Verum, bağımlı bir işlevi iki eşdeğer yolla yazmanıza olanak tanır.
Her ikisi de çekirdekte aynı çekirdek bağımlı işlev (`Π`) türüne
ayrıştırılır (elaborate). Her ikisi de buraya yazılmadan önce
derlenmiştir.

**1. Değere bağlı `fn` imzası** — gündelik biçim:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. `where` / `ensures` yan tümcesi** — ilişki karmaşık olduğunda veya
kanıt için ayrı bir ad istediğinizde tercih edilir:

```verum
fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

:::caution{title="Açık bir `Pi` yüzey söz dizimi yoktur"}
`Π`, yazdığınız bir şey değil, çekirdeğin bağımlı işlev türü için
kullandığı addır. `type ReplicateOf<T> is Pi (n: Int) . [T; n];` bir
ayrıştırma hatasıdır — ayrıştırıcı `.` noktasında durur. Bağımlı işlevin
kendisini yukarıdaki iki biçimden birinde yazın ve ayrıştırılmasına izin
verin.

Aynısı aşağıda açıklanan örtük bağlayıcı yazımı için de geçerlidir:
`Pi { k: K } (m: Map<K, V>) . Maybe<V>` de ayrıştırılmaz. Örtük
parametreler işlevin kendi jenerik listesinde yazılır.
`verum-source-pi-id/1` altında ayrıştırılan teorem imzalarında, yüksek
mertebeli bağımlı yasa hipotezleri yalnızca meta mertebe-2 işlev türleri
`fn<i: meta X>() -> E(...)` olarak da yazılabilir ve yerel yeniden
oynatma altında `forall i: X. ...` ile eşleşecek şekilde açık terim
uygulaması `law(j)` yoluyla somutlaştırılabilir.
:::

### Örtük parametreler {#implicit-parameters}

Süslü parantezlerle yazılan bir Π-bağlayıcısı **örtük**tür — Agda ve
Lean'in ele aldığı biçimde, çağrı yerinde çıkarım tarafından doldurulur:

Verum'da bu bağlayıcı işlevin kendi jenerik parametre listesidir —
içine yazılacak ayrı bir `Pi` yazımı yoktur:

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

Çağıran `lookup(my_map)` yazar ve derleyici argümandan `K` ile `V`
türlerini sentezler. Çağrı yerini kalabalıklaştırmaması gereken kanıtla
ilgili dizinler için örtük parametreler kullanın.

### Bir Π'nin evreni {#universe-of-a-π}

Bir Π-türü, evrenlerin bağlayıcı ve gövdeye ait olduğu durumda
varsayılan olarak `max(u_domain, u_codomain)` içinde yaşar. Gövde `Prop`
içine düşerse Π de `Prop` içine düşer — bu, önermeleri impredikatif
kılan `imax` kuralıdır. Tüm öykü için [Evrenler](./universes.md) sayfasına
bakın.

### İyileştirme türleriyle ilişkisi {#relationship-to-refinement-types}

Bir `T { P(self) }` iyileştirmesi, tam olarak `P(x) : Prop` olmak üzere
`Σ (x: T) . P(x)` Σ'sıdır (bağımlı çift). Bunun ikili, yani bir işlevin
*çıktısı* üzerindeki iyileştirme, tam olarak bir Π'dir:
`Π (x: A) . { y: B | Q(x, y) }`. Her ikisi de burada Verum söz dizimi
değil matematiksel gösterimle yazılmıştır. İyileştirmeler ve bağımlı
türler **tek bir mekanizmanın iki söz dizimidir**.

## Tür düzeyinde hesaplama {#type-level-computation}

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<const R: Int, const C: Int, T> is
    { data: [[T; C]; R] };

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // şekil tür düzeyinde denetlenir
    ...
}
```

`mul` işlevini uyumsuz şekillerle çağırmak bir çalışma zamanı paniği
değil, bir derleme hatasıdır.

## Yol türleri (kübik) {#path-types-cubical}

Bir `Path<A>(a, b)`, `a` ve `b`'nin `A`'nın elemanları olarak eşit
olduğunun bir kanıtıdır. Yol türleri Verum'da hesaplamalı olarak
anlamlıdır — eşitlik kanıtları, boyunca taşıma yapabileceğiniz _veri_dir.

```verum
// Yansıma: her değer kendisiyle yol-eşittir.
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// Simetri: bir yolu ters çevir.
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// Bir yol boyunca taşıma: bir değeri eşit olan bir türden diğerine taşır.
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Yukarıdaki `@builtin_refl` gibi, `@builtin_sym` ve `@builtin_transport` da
`warning<E0410>` olmadan `CubicalExtended` bayt kodu kollarına ulaşır;
ancak tür çıkarımı şu anda `@builtin_*` çağrılarına taze bir tür değişkeni
atamaktadır — bu nedenle bu bloğu tür tarafından zorlanan yol eşitliği
yerine amaçlanan yüzey olarak değerlendirin.

Stdlib bunları `core/math/hott.vr` içinde `HottPath` adıyla sunar —
burada okunabilirlik açısından `Path` olarak yazılmıştır; bu nedenle
adları bu bloktan değil kütüphaneden kopyalayın. Sağ taraftaki
`@builtin_*` içsel işlevleri gerçekten de derleyici tarafından
`verum_vbc::codegen::expressions::try_compile_builtin` içinde her biri
birer kolla `CubicalExtended` VBC işlem kodu ailesine bağlanmıştır.

Henüz yerinde *olmayan* şey ise bunların TÜRÜdür — ve bunun nedeni "kol
yok"tan daha spesifiktir. Çıkarım tüm `builtin_` ön eki için özel bir
kola sahiptir ve bu kolun döndürdüğü şey *taze bir tür değişkeni*dir:
adın gerçek türü derleyici içindeki bir tabloda değil stdlib bildirim
konumunda yaşar; bu yüzden iki yönlü denetimin değişkeni çevreleyen
imzanın bildirdiği türle birleştirmesi amaçlanmıştır. Taze bir değişken
her şeyle birleşir; bu da gövde hiçbir zaman onunla çelişmeden imzanın
tam olarak neden kabul edildiğini açıklar — bunun size neye mal olduğunu
görmek için bu sayfanın en üstündeki kutuya bakın.

## Aralık türü {#interval-type}

`I` aralığı, yolların tanım kümesidir: `I` iki uç noktaya (`i0, i1`)
ve sürekli bir yapıya sahiptir.

```verum
type PathLike<A> is fn(i: I) -> A;
// burada p(i0) = a ve p(i1) = b
```

İlkel işlemler:
- `i0, i1` — uç noktalar.
- `meet(i, j)` — minimum.
- `join(i, j)` — maksimum.
- `rev(i)` — ters çevirme (`1 - i`).

## Yüksek indüktif türler {#higher-inductive-types}

HIT'ler **yol kurucuları** bildirmenize olanak tanır — yalnızca değerler
değil, değerler arasındaki eşitlikler.

Verum, bir yol kurucusundaki uç nokta üstverisi için iki eşdeğer
yazımı kabul eder. Aralık biçimi özdür:

```verum
type Circle is
    | Base
    | Loop() = Base..Base;   // Base'den Base'e yol

type Interval is
    | Zero
    | One
    | Seg()  = Zero..One;
```

**Tür açıklaması biçimi**, matematiksel `Path<C>(a, b)` sunumunu
yansıtır ve `core/math/hott.vr` boyunca kullanılan yazımdır:

```verum
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): Path<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Her iki biçim de varyant üzerinde aynı `PathConstructor` üstverisine
indirgenir ve her ikisi de kurucu üzerinde birim, demet ve kayıt
yüklerini destekler. Varyant adları Verum'un anahtar sözcük uzayından
(`loop`, `merid`, vb.) alınabilir — varyant kurucuları kendi ad
alanlarında yaşar ve ayrılmış tanımlayıcılarla asla çakışmaz.

Bir HIT üzerindeki örüntü eşleme, hem nokta hem de yol kurucularını
ele almalıdır (tutarlılık açısından derleyici tarafından denetlenir).

## Tekdeğerlilik (hesaplamalı) {#univalence-computational}

Verum'un kübik normalleştiricisi **hesaplamalı tekdeğerliliği**
(computational univalence) uygular — türler arasındaki bir denklik
aralarında bir yola dönüşür ve bu yol boyunca taşıma işlemsel olarak
davranır.

`ua` bir Verum aksiyomu olarak varsayılır (kanonik tekdeğerlilik
aksiyomu) ve `core/math/hott.vr` içinde yaşar:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> Path<Type>(A, B);
```

Bir meta-içsel işlev yerine bir aksiyom olduğu için, `ua`'nın herhangi
bir kullanımı alt akış güvenilir sınır araçları tarafından görülebilir.
Somut bir denklikle ardından taşıma yapabilirsiniz:

```verum
// Artık bir değeri denklik boyunca taşıyabiliriz:
let p: Path<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// Ve kübik normalleştirici taşımanın ne yaptığını hesaplar —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — dolayısıyla çalışma zamanı vekili yoktur; denklik
// verum_smt.cubical_tactic içindeki kübik indirgeme kurallarıyla
// hesaplamalı olarak elenir.
```

## Kanıt silme {#proof-erasure}

Bağımlı tür mekanizması VBC kod üretimi aşamasında **silinir**.
Yol değerleri, tekdeğerlilik uygulamaları ve taşımalar bayt kodunda
işlem yapmayanlara (no-op) veya birim (identity) işlemlerine dönüşür.
Maliyet modeli:

- Tür düzeyinde hesaplama: yalnızca derleme zamanı.
- Kanıt terimleri: eniyileyicinin elediği birim işlevlere derlenir.
- Bağımlı örüntü eşleme: sıradan eşleme ile aynı kod.

## Bağımlı türlere ne zaman başvurulmalı {#when-to-reach-for-dependent-types}

- **Şeklin önemli olduğu dizi işlemleri**: matris çarpımı, tensör
  yeniden şekillendirme, statik yayın (broadcasting).
- **Protokol değişmezleri**: "bu durum makinesi başka bir isteği kabul
  etmeden önce `Idle` durumuna döner".
- **Sıfır maliyetli doğrulama**: türünde uzunluk bulunan `Vec`, sınır
  denetimine hiçbir zaman gereksinim duyulmadığı anlamına gelir.
- **HoTT tarzı akıl yürütme**: bölüm türleri, yerelleştirmeler,
  denklikler olarak ifade edilen etki işleyicileri.

## Ne zaman başvurulmamalı {#when-not-to}

- Düz CRUD kodu. İyileştirme türleri genellikle yeterlidir.
- Verum'u ilk kez okuma. İyileştirmelerle başlayın, bir nedeniniz
  olduğunda buraya geçin.

## Tensörler — tür içinde şekil {#tensors-shape-in-the-type}

Stdlib'in `Tensor<T: Numeric, meta Shape: [USize]>` türü bağımlı
türlerin üretim kullanımıdır. Şekil derleme zamanı bir boyutlar
listesidir; derleyici her işlemi ona karşı denetler.

```verum
mount core.math.tensor.{Tensor, matmul, softmax, reshape};

fn attention<
    T: Numeric,
    const B: USize,          // yığın (batch)
    const H: USize,          // başlıklar (heads)
    const L: USize,          // dizi uzunluğu
    const D: USize,          // başlık başına boyut
>(
    q: &Tensor<T, [B, H, L, D]>,
    k: &Tensor<T, [B, H, L, D]>,
    v: &Tensor<T, [B, H, L, D]>,
) -> Tensor<T, [B, H, L, D]> {
    let kt = k.transpose<[0, 1, 3, 2]>();              // [B, H, D, L]
    let scores: Tensor<T, [B, H, L, L]> = matmul(q, &kt);
    let probs = softmax<_, _, 3>(&scores);             // son boyutta softmax
    matmul(&probs, v)
}
```

Yük taşıyan her şey *tür denetiminden geçirilir*:

- `matmul(a: [M, K], b: [K, N]) -> [M, N]` — bir boyut uyuşmazlığı
  çalışma zamanı `DimensionError` hatası değil, derleme hatası olur.
- `transpose<Perm>`, `where meta Perm.is_permutation_of(0..ndim)` taşır.
- `softmax<_, _, Dim>`, `where meta Dim < ndim` taşır.
- `reshape<NewShape>`, `where meta Shape.product() == NewShape.product()` taşır.

Aynı `Tensor` türü CPU SIMD, GPU (MLIR) ve otomatik türev alma
(`@differentiable`) için kod yoludur. Çalışma zamanı şekillerine inmek
açıktır — sınırlarda `try_static<Shape>() -> Maybe<Tensor<T, Shape>>`
dönüşümüyle `DynTensor<T>`.

## Uygulamalı örnek — şekil güvenli bir matris API'si {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<const R: Int, const C: Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<const R: Int, const C: Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<const N: Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // TAMAM
    // let d = mul(&a, &a);                     // derleme hatası: 4 != 3
}
```

Şekil hatası bir çalışma zamanı `DimensionError` hatası değil, bir tür
uyuşmazlığıdır. Bu örüntüyü genelleştiren stdlib `Tensor<Dims, T>` için
**[Yemek Kitabı → şekil güvenli tensörler](/tr/docs/cookbook/shape-safe)**
sayfasına bakın.

## Güvenilir çekirdek ile ilişkisi {#relation-to-the-trusted-kernel}

Π, Σ, Path, yansımalı `Transport` ve indüktif eleme her biri
`verum_kernel` içinde özel türleme kurallarına sahiptir (adlandırılmış
`HComp` ve `Glue` ise şu anda `UnsupportedCubical` ile reddedilir) ve
taşınabilir `verum-native/1` sertifika yeniden oynatımı `verum_proof`
içinde yaşar. Bağımlı tür kanıtları çekirdeğe tam tanım / değer kümesi
yapısı korunmuş `CoreTerm` değerleri olarak ulaşır; böylece çekirdeğin
App kuralı argümanları yakalama-kaçınmalı (capture-avoidingly) biçimde
değer kümelerine ikame eder ve Path kuralı uç nokta türlerini taşıyıcıya
karşı denetler.

Çekirdek **tek** güvenilir denetleyicidir — kübik NbE değerlendiricisindeki,
bağımlı ayrıştırıcıdaki veya bir taktikteki bir hata yanlış bir teoremi
kabul edemez; yalnızca geçerli bir kanıt terimi oluşturmayı başaramaz
veya çekirdek kapısında başarısız olur.

Tam türleme kuralı tablosu için **[Mimari → güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)**
sayfasına bakın.

## Ayrıca bakınız {#see-also}

- **[Kübik ve HoTT](/tr/docs/verification/cubical-hott)** — kübik
  özelliklerin daha derin incelenmesi.
- **[Kanıtlar](/tr/docs/verification/proofs)** — theorem/lemma/proof DSL'si.
- **[Çerçeve aksiyomları](/tr/docs/verification/framework-axioms)** —
  katmanlı külliyatların denetlenebilir kalması için dış matematikten
  bağımlı sonuçların (Lurie HTT ∞-topos sonuçları, Connes yeniden
  inşası vb.) varsayılması.
- **[Mimari → güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)**
  — LCF tarzı denetim döngüsü, taşınabilir `verum-native/1` yeniden
  oynatımı ve çekirdek kuralı sınırları.
- **[Yemek Kitabı → şekil güvenli tensörler](/tr/docs/cookbook/shape-safe)**
- **[Yemek Kitabı → hesaplamalı kanıtlar](/tr/docs/cookbook/calc-proofs)** —
  `Path` ve kanıt DSL'si ile eşitliksel kanıtlar yazma.
- **[Doğrulanmış veri yapısı öğreticisi](/tr/docs/tutorials/verified-data-structure)**
  — bağımlı türlerin SMT ile doğrulanmış değişmezlerle buluşması.
