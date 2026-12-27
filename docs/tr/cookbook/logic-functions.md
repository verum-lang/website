---
title: "Yansıma dostu yüklemler"
description: "Çözücünün açabileceği saf işlevler yazma ve bir yüklem parçanın dışına düştüğünde yapılacaklar."
locale: "tr"
canonicalId: "cookbook/logic-functions"
canonicalSha256: "c402ad6b2a1f970e"
slug: "/tr/docs/cookbook/logic-functions"
---

# Yansıma dostu yüklemler {#reflection-friendly-predicates}

İyileştirme türleri ve teorem hedefleri, programınızın halihazırda tanımladığı
yüklemleri çağırabildiklerinde daha kullanışlı olur. Bu, yüklemin
**yansıtılması** (reflected) — yani çözücünün açtığı bir SMT tanımına
dönüştürülmesiyle — çalışır. Yansıma otomatiktir: yazılacak bir öznitelik
yoktur. Sizin kontrol ettiğiniz şey, bir işlevin *koşulları sağlayıp
sağlamadığıdır*.

Mekanizma, çevrilen tam parça ve üretilen SMT-LIB çıktısı
**[Doğrulama → İyileştirme yansıması](/tr/docs/verification/refinement-reflection)**
sayfasında belgelenmiştir. Bu sayfa, bunun doğru tarafında yer alan kod
yazmakla ilgilidir.

## Hızlı Başlangıç {#quick-start}

SMT iyileştirme yansıması (refinement reflection) koşullarını sağlayan saf,
bağlamsız yüklemler tanımlayın ve bunları doğrudan çalışma zamanında değerlendirin:

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

public pure fn in_bounds(lo: Int, hi: Int, x: Int) -> Bool {
    lo <= x && x <= hi
}

fn main() {
    assert(is_positive(42));
    assert(!is_positive(0));
    assert(in_bounds(1, 65535, 443));
    assert(!in_bounds(1, 65535, 70000));
    print("logic-functions ok");
}
```

## Koşulları sağlayan biçim {#the-shape-that-qualifies}

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}
```

Tamamı mekanik olarak denetlenen dört gereksinim:

- **Bağlamsız** — `using [...]` bağlamları yoktur. Sonucu enjekte edilen duruma
  bağlı olabilen bir işlevin aksiyomlaştırılabilecek sabit bir anlamı yoktur.
- **Gövdeli ve parametreli** — sıfır parametreli (nullary) bir işlev açılmış
  bir tanımdan ziyade bir sabittir ve gövdesiz bir bildirimde açılacak hiçbir
  şey yoktur.
- **Tek bir ifadeye katlanabilir** — gövde tek bir ifadedir veya deyimleri
  düz hatlı `let` bağlamalarından, yerel olarak tanımlanmış değişkenlere yalın
  `=` yeniden atamalarından, erken dönüş korumalarından (`if c { return e; }`)
  ve sabit adım sayılı `while` döngülerinden (katlamanın sınırlı deyim ve düğüm
  bütçeleri içinde açılan) oluşan ve bir kuyruk ifadesiyle biten bir bloktur.
- **Parçanın içinde** — aritmetik, 64 bit tam sayı bit düzeyinde işlemler (`&`,
  `|`, `^`), karşılaştırmalar, boole bağlaçları, `if`/`else`, diğer yansıtılmış
  işlevlere çağrılar, sıfır argümanlı ve yük taşıyan varyantlar üzerinde
  korumasız `match`, genişleten tür dönüştürmeleri, kayıt alanı erişimi,
  demet/yeni tür (newtype) konumsal erişimi (`a.0`), dizinleme (`xs[i]`) ve
  protokol/impl yöntem çağrıları.

`pure` olarak bildirilen (ve `async`, üreteç, `extern` veya `throws` olmayan),
parametrelere sahip ancak gövdesi bu parçanın dışında kalan bir işlev
reddedilmez — tanımlayıcı aksiyomu olmayan **opak bir bildirim** `(declare-fun f …)`
alır; böylece gövdesi açılmasa bile denklik (`f(x) == f(x)`) geçerliliğini
korur ve onu adlandıran hedefler iyi biçimli kalır. `pure` olmayan, sıfır
parametreli, gövdesiz veya bağlam taşıyan işlevler tamamen reddedilir. Dikkat
edilmesi gereken şey işte bu sessizliktir.

Düz hatlı `let` bağlamaları ve erken dönüş korumaları otomatik olarak kuyruk
ifadesine katlanır:

```verum
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}
```

## Kayıtlar üzerindeki yüklemler {#predicates-over-records}

Alan erişimi yansıtılır, bu nedenle bir tanık kaydının yüklemi normal bir
işlevdir:

```verum
type Witness is { pnt_asymptotic: Bool, zeta_bridge: Bool };

public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

İkisi de yansıtılır: birincisi bir alan projeksiyonu üzerinden, ikincisi ise o
projeksiyon artı birinciye yapılan bir çağrı üzerinden.

## Protokol alıcıları üzerindeki yüklemler {#predicates-over-protocol-receivers}

Yöntem çağrıları da zincirler dahil olmak üzere yansıtılır — dış çağrının alıcı
türü, iç çağrının dönüş türüdür:

```verum
public pure fn admissible(c: &Candidate) -> Bool {
    c.cond_F_S().has_phi_X()
}
```

## Bileşim {#composing}

Serbestçe bileşim kurun; yansıtılmış her işlev bağımsız bir tanımdır ve bileşik
bir yapı çözücünün bakış açısından yalnızca bir çağrıdır.

```verum
public pure fn layer_predicate(p: &RefinedPrimitive) -> Bool {
    base_layer(p) && realisation_layer(p) && extension_layer(p)
}
```

Yaprakları küçük tutun. Parçanın dışına düşen bir yaprak, kendisini çağıranları
da beraberinde aşağı çeker — aşağıya bakın.

## Bir yaprak başarısız olduğunda bütünü raporlanır {#when-a-leaf-fails-the-aggregate-is-reported}

Yansıma kayıt defteri çağrı grafiği altında kapanır: bir yaprak yansıtılabilir
değilse onu çağıran her işlev de düşürülür, çünkü bildirilmemiş bir simgeyi
adlandıran bir blok çözücünün bütün bloğu reddetmesine neden olur. Uyarı
**yaprağı** adlandırır:

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Bunu `chain_predicate` üzerinde bir hüküm olarak değil, `helper` için bir
işaretçi olarak okuyun. Yaprağı koşullara uygun hale getirdiğinizde bütün de
onu izler.

## Özyineleme {#recursion}

Özyinelemeli yüklemler bugün **yansıtılmaz**: `decreases` ile denetlenen bir
özyinelemeli kodlama yoktur, bu nedenle kendini çağıran bir işlev
yorumlanmamış (uninterpreted) kalır. Özyinelemeli veriler üzerindeki yapısal
özellikler (bir cons-listesinin sıralılığı, ağaç dengesi) bu nedenle protokol
yöntemleri veya kayıt alanları olarak ifade edilir ve bunların projeksiyonları
üzerinden akıl yürütülür.

Özyinelemeli formülasyona ihtiyaç duyduğunuz yerlerde işlevi yansıtılmamış
tutun ve garanti ettiklerini onu tüketen teorem üzerinde açık `requires` /
`ensures` olarak belirtin. Bu dürüsttür: yükümlülük, asla gerçekleşmeyen bir
açılıma güvenmek yerine okuyucunun görebileceği bir yere taşınır.

## Bir hedef kapanmadığında {#when-a-goal-will-not-close}

Kanıtlayıcıya ne yaptığını sorun:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify path/to/file.vr
```

İz çıktısı her taktiği, karşılaştığı hedefi, bir yardımcı teoremin nasıl
örneklendiğini ve başarısız bir birleştirmenin her iki tarafını adlandırır. İki
başarısızlık dışarıdan birbirine benzer ama içeriden zıttır: hiç yansıtılmamış
bir yüklem (hedef kısıtlanmamış) ve gerçekten hipotezler arasında bulunmayan bir
öncül. Hangi yansıma kapısının bir işlevi reddettiğini veya opak ilan ettiğini
görmek için `VERUM_LOG=debug` ile çalıştırın.

## Tuzaklar {#pitfalls}

- **Çalışma zamanı işlevi ile tanım aynı şeydir.**
  Yansıma otomatik olduğundan ve yazdığınız gövdeyi okuduğundan birbirlerinden
  ayrışamazlar — ancak bu, bir `pure fn` düzenlemenin bir aksiyomu düzenlemek
  anlamına geldiği demektir. Bu tür düzenlemeleri kanıtı etkileyen değişiklikler
  olarak ele alın.
- **Yüksek dereceli yüklemler.** Yansıtılmış bir işlev işlev argümanı alamaz;
  onu özelleştirin.
- **Olumsuz konumda sınırsız varoluşsal niceleyiciler.** `!exists x: Int. P(x)`,
  çözücüden tüm tam sayılar üzerinde yokluğu kanıtlamasını ister; aramayı
  sınırlayın veya bir kanıt sağlayın.
- **Niceleyiciler altında doğrusal olmayan aritmetik.** Stratejiyi yükseltin —
  basamaklar ve her basamağın maliyeti için bkz.
  **[kademeli doğrulama](/tr/docs/verification/gradual-verification)**.

## Ayrıca bakınız {#see-also}

- **[Doğrulama → iyileştirme yansıması](/tr/docs/verification/refinement-reflection)**
  — parça, türler (sorts), üretilen SMT-LIB, kapanma kapısı.
- **[Kanıt dürüstlüğü](/tr/docs/verification/proof-honesty)** — bir hükmün
  ne iddia edebileceği ve nereden geldiğini nasıl söylemesi gerektiği.
- **[proof](/tr/docs/stdlib/proof#refinement-reflection-reflection-vr)** —
  iç veri türleri.
