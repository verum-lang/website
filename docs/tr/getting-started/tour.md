---
sidebar_position: 5
title: Dil Turu
description: "Verum'da on dakikalık bir tur — türler, protokoller, iyileştirme türleri, referanslar, bağlamlar, eşzamanlılık, doğrulama ve metaprogramlama."
locale: "tr"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/tr/docs/getting-started/tour"
---

# Dil Turu {#language-tour}

On dakika. On bir temel özellik. Gereksiz söz yok. Hızlı bir sözdizimi
incelemesi — her kod parçacığı sahte kod değil gerçek Verum kodudur,
ancak sonraki birkaç bölüm tek bir özelliği odakta tutmak için
kısaltılmıştır.

## 30 saniyede deneyin {#try-it-in-30-seconds}

Bu kendi kendine yeten programı `tour.vr` dosyasına kopyalayın ve `verum run --interp tour.vr` komutunu çalıştırın:

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

Aşağıdaki on bir bölümü bir harita olarak değerlendirin; her özelliğin
tam ve işlenmiş sürümü için sayfanın sonundaki bağlantılı bölümü izleyin.

## 1. Türler ve fonksiyonlar {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` bir kayıt bildirir.
- Fonksiyon gövdeleri birer ifadedir; son ifade döndürülür.
- Dönüş ifadesinin sonunda noktalı virgül bulunmaz.

## 2. Toplam türleri {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` bir toplam türü bildirir.
- `Heap<T>`, sahiplenilen bir yığın (heap) ayırmasıdır. `Tree<T>` kendi kendine
  başvurduğu için dolaylıdır.
- Joker alan bağlaması (`..`) ile bir toplam türü üzerinde `match` kullanımı.

## 3. Soysal türler (generics) ve protokoller {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` bir arayüzdür.
- `implement<T: Bound> P for X { ... }` gerçekleştirmeyi sağlar.
- `&Self` alıcı (receiver) türüdür; `self:` gürültüsü yoktur.

## 4. İyileştirme türleri {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT sonuç üzerindeki iyileştirmeyi doğrular
}
```

İyileştirme yüklemleri (refinement predicates) türün bir parçasıdır. Değerlerin
kısıtsızdan iyileştirilmişe aktığı sınırlarda denetlenir ve kanıt başarılı
olduğunda çalışma zamanında silinirler. SMT yetenek yönlendiricisi
(`verum_smt::SmtBackendSwitcher`), yüklemin kuram karışımına göre arka ucu — tek
bir bağdaştırıcı veya bir portföy — seçer.

## 5. Üç katmanlı referanslar {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* < 15 ns hedefli CBGR denetimi */ }
fn proven (x: &checked T) { /* 0 ns — derleyici tarafından doğrulandı */ }
fn escape (x: &unsafe T)  { /* 0 ns — elle güvenlik kanıtı gerekir */ }
```

`&T` ile başlayın. Profil çıkarın. Kaçış analizi (escape analysis) bir
referansın sarkan (dangling) olamayacağını kanıtladığında onu `&checked T`
düzeyine yükseltin. `&unsafe T` referansını yalnızca derleyicinin
doğrulayamadığı ve inceleme yoluyla üstlenmeye istekli olduğunuz bir
yükümlülüğünüz olduğunda kullanın. CBGR denetimi `< 15 ns` tasarım bütçesiyle
`verum_cbgr` içinde yer alır.

## 6. Açık bağlamlar {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Küresel değişken yok. `@Autowired` yok. Bağlamlar imzada bildirilir, çağrı
grafiği boyunca yayılır ve statik olarak çözümlendiklerinde silinir.

## 7. Asenkron ve yapılandırılmış eşzamanlılık {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` ve `.await`.
- `nursery { ... }` yapılandırılmış bir eşzamanlılık kapsamıdır: `nursery`
  dönmeden önce başlatılan tüm görevler birleştirilir (join) veya iptal edilir.
- Bağlamlar `spawn` boyunca otomatik olarak akar.

## 8. Doğrulama {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` bir son koşuldur (postcondition).
- `invariant` ve `decreases` döngünün otomatik olarak doğrulanmasını sağlar.
- `@verify(formal)` SMT düzeyinde doğrulama ister. Verum, monoton bir merdiven
  boyunca **13 doğrulama stratejisi** (`runtime`, `static`, `fast`,
  `complexity_typed`, `formal`, `proof`, `thorough`, `reliable`, `certified`,
  `coherent_static`, `coherent_runtime`, `coherent` ve `synthesize`) ve
  denetimle izlenen `assume` kaçış yolunu (kanıt ve aksiyom envanterlerini
`verum audit --proof-honesty` ile, harici postulatları `verum audit --framework-axioms`
ile inceleyin) sunar. Bkz. [Kademeli doğrulama](/tr/docs/verification/gradual-verification).

## 9. Bağımlı türler ve teoremler {#9-dependent-types-and-theorems}

Bağımlı türler türlerin değerlere bağlı olmasını sağlar ve `theorem`
bildirimleri sıradan kodun yanında cebirsel özellikleri ifade edip
denetlemenize olanak tanır:

```verum
/// Bağımlı çift (Σ-türü): uzunluk indeksli bir vektör.
type SizedVec is n: Int, data: [Int; n];

/// Bağımlı fonksiyon (Π-türü): dönüş türü argümanın değerine bağlıdır.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Σ-türleri (`n: Int, data: [Int; n]`) ve Π-türleri (`[Int; n]`), iyileştirme
  türleri ve sıradan soysal türlerle bir arada bulunur.
- `requires` / `ensures` doğrudan fonksiyonlara ve teoremlere denetlenen
  sözleşmeler ekler.
- `proof by ...`, `trivial`, `assumption`, `contradiction`, `intro`/`intros`,
  `exact`, `apply`, `simp`, `unfold`, `rewrite`, `omega`, `ring`, `field`,
  `induction`, `cases`, `blast`, `auto`, `smt` ve üst düzey alan taktikleri
  (`cubical`, `category_simp`, `category_law`, `descent_check`) dahil yerleşik
  taktikleri çağırır. Bkz. [Taktik Kataloğu](/tr/docs/reference/tactics).

## 10. Metaprogramlama {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)`; `Clone`, `PartialEq`, `Eq`, `Hash` ve (boş olmayan kayıtlar
  için) `Ord` ile `Default` için deterministik protokol gerçekleştirmeleri
  üretir. Bkz. [Türetilmiş gerçekleştirmeler](/tr/docs/language/meta/derives).
- `meta fn`, aynı Verum sözdizimi ve tür sistemiyle derleme zamanında çalışır;
  `quote { ... }` AST parçalarını hijyenik biçimde oluşturur.
- Yerleşik derleme zamanı meta fonksiyonlarının (`@file()`, `@line()`,
  `@stringify(...)`, `@const(...)`, `@cfg(...)`) tümü `@` önekini kullanır —
  asla Rust tarzı `!` kullanmaz.

## 11. Güvenilir çekirdek {#11-the-trusted-kernel}

Tüm kanıt çalışmaları — taktikler, SMT doğrulaması, kübik indirgemeler ve
açıkça belirtilen `@framework(id, "citation")` aksiyomları — Verum'un yığınındaki
**tek** güvenilir denetleyici olan LCF tarzı `verum_kernel` çekirdeği
tarafından denetlenen kanıt terimleri üretir. Tek gözden geçiren / tek oturum
denetim bütçesine tabi tutulur ve her yazım (typing) kuralını sabitleyen
kapsamlı bir lib-test paketiyle birlikte gelir.

```bash
$ verum audit --framework-axioms    # varsayılan harici aksiyomları listele
$ cargo test -p verum_kernel        # güvenilir çekirdek test paketini yeniden çalıştır
```

Çekirdek dışındaki herhangi bir hata "yanlış teorem kabul edildi" olarak değil,
"geçerli bir program reddedildi" veya "sertifika yeniden oynatma başarısız
oldu" olarak ortaya çıkar. Bkz. **[Mimari → güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)**.

## Derinleşme: biçimsel kanıtlar ve kübik HoTT {#going-deeper-formal-proofs-cubical-hott}

Günlük Verum (kayıtlar, protokoller, iyileştirme türleri, bağlamlar ve
`requires` / `ensures` sözleşmeleri) konusunda rahatladıktan sonra, bir alan
gerektirdiğinde daha derin biçimsel doğrulama katmanlarını tercih
edebilirsiniz:

- **[Biçimsel Kanıtlar](/tr/docs/verification/proofs)** — yapılandırılmış
  tümevarım, hesaplamalı (`calc`) zincirler, `have` / `show` adımları ve özel
  taktikler.
- **[Kübik ve HoTT](/tr/docs/verification/cubical-hott)** — yüksek eşitlik
  akıl yürütmesi için yol türleri (`HottPath<T>(a, b)`), `transport`, `hcomp`
  ve hesaplamalı tek değerlilik (univalence).
- **[Çerçeve Aksiyomları](/tr/docs/verification/framework-axioms)** —
  `verum audit --framework-axioms` ile denetlenen, alıntı etiketli harici
  matematiksel postülatlar.

## Sırada ne var {#where-to-next}

Yukarıdaki her özelliğin özel bir bölümü vardır:

- **Zihinsel Model ve Rosetta Taşı**: [/docs/getting-started/mental-model](/tr/docs/getting-started/mental-model)
- **Türler**: [/docs/language/types](/tr/docs/language/types)
- **İyileştirme türleri**: [/docs/language/refinement-types](/tr/docs/language/refinement-types)
- **Bağımlı türler**: [/docs/language/dependent-types](/tr/docs/language/dependent-types)
- **Referanslar ve bellek**: [/docs/language/memory-model](/tr/docs/language/memory-model)
- **Bağlam sistemi**: [/docs/language/context-system](/tr/docs/language/context-system)
- **Asenkron**: [/docs/language/async-concurrency](/tr/docs/language/async-concurrency)
- **Kademeli doğrulama** (13 strateji + `assume`, 2 katmanlı dağıtım): [/docs/verification/gradual-verification](/tr/docs/verification/gradual-verification)
- **Biçimsel kanıtlar**: [/docs/verification/proofs](/tr/docs/verification/proofs)
- **Kübik ve HoTT**: [/docs/verification/cubical-hott](/tr/docs/verification/cubical-hott)
- **Çerçeve aksiyomları** (güvenilir sınır): [/docs/verification/framework-axioms](/tr/docs/verification/framework-axioms)
- **Güvenilir çekirdek** (LCF tarzı TCB): [/docs/architecture/trusted-kernel](/tr/docs/architecture/trusted-kernel)
- **Metaprogramlama**: [/docs/language/meta/overview](/tr/docs/language/meta/overview)
