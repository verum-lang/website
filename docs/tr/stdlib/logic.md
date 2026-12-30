---
sidebar_position: 6
title: logic
description: "Modal mantık (Kripke), doğrusal mantık ve ayrım mantığı — oturum türleri, yetenekler, afin niteleyiciler ve yığın-şekli akıl yürütmenin arkasındaki üstkuram."
status: partial
status_detail: "core-tests/logic/linear yorumlayıcı altında kararlıdır; core-tests/logic/kripke ve core-tests/logic/separation kısmi yorumlayıcı kapsamına sahiptir; yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/tr/docs/stdlib/logic"
---

# `core.logic` — Modal, doğrusal ve ayrım mantığı {#core-logic-modal-and-linear-logic}

Verum'un üstkuramı olarak kullanılan üç mantık sistemi için terim cebirleri:

- **Kripke modal mantığı** (`kripke.vr`) — dünyalar, erişilebilirlik,
  `□ / ◇` kipleri. Duruma bağlı özellikler hakkında akıl yürütmek için ve
  güvenlik/yetenek doğrulayıcısı tarafından kullanılır.
- **Doğrusal mantık** (`linear.vr`) — çarpımsal / toplamsal / üstel bağlaçlar.
  Doğrusallık analizleri, oturum türleri ve afin / doğrusal niteleyiciler için
  kullanılır.
- **Ayrım mantığı** (`separation.vr`) — yığın-şekilli önermeler, ayırıcı
  tümel evetleme, Hoare üçlüleri ve durumlu doğrulama için yığın yetenek
  katmanları.

Kullanıcı kodlarının çoğu bu modülü hiçbir zaman doğrudan içe aktarmaz.
Modüller, Verum derleyicisinin dayandığı *belirtimlerin* kendilerinin de
Verum'da ifade edilmesi, derleyici tarafından kanıtlanabilir olması ve bu
sistemler hakkında akıl yürütmek isteyen kanıt-yoğun kullanıcı kodlarının
erişimine açık olması için vardır.

| Dosya | İçeriği |
|-------|---------|
| `kripke.vr` | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate`, çerçeve yüklemleri, çizge-görünüm yardımcıları |
| `linear.vr` | `LinForm`, akıllı oluşturucular, yapısal yüklemler, NNF normalleştirici, yapısal yardımcılar |
| `separation.vr` | `HeapPredicate`, `HoareTriple`, `Capability`, akıllı oluşturucular, sınıflandırma yüklemleri |

### Mantık alt modülü seçimi {#choosing-a-logic}

| Alt modül | Bağlaçlar / Temel nesneler | Verum'da birincil kullanımı |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | Duruma bağlı özellikler, yetenek erişilebilirliği, modal çerçeve aksiyomları |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, doğrusal değilleme) | Kaynak tüketimi, `affine`/`linear` akıl yürütme, oturum türleri |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | Ayrık yığın ayak izleri, işaretçi sahipliği, durumlu doğrulama |

## Hızlı başlangıç {#quick-start}

```verum
mount core.logic.kripke.{
    world, edge, frame, world_fact, valuation,
    modal_atom, modal_box, modal_diamond, evaluate,
};

fn main() {
    let w0 = world("w0");
    let w1 = world("w1");
    let f = frame([w0.clone(), w1.clone()], [edge(w0.clone(), w1.clone())]);
    let v = valuation([world_fact(&w1, "p", true)]);

    assert(evaluate(&modal_diamond(modal_atom("p")), &f, &v, &w0));
    assert(evaluate(&modal_box(modal_atom("p")), &f, &v, &w0));
}
```

---

## Kripke anlambilimi — `kripke.vr` {#kripke-semantics-kripke-vr}

### Çerçeveler {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// Akıllı oluşturucular
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

Bir **Kripke çerçevesi**, bir dünyalar kümesi ile ikili bir erişilebilirlik
bağıntısından oluşur. `World`, `KripkeEdge` ve `KripkeFrame` türlerinin tümü
`Clone` uygular. Modal formüller **bir dünyada** değerlendirilir. Modül
ayrıca Kripke kenarlarını `core.collections.graph.Edge<World, ()>` türüne
izdüşüren çizge-görünüm dönüştürme yardımcıları (`kripke_edge_to_graph`,
`kripke_edges_as_graph` ve `kripke_out_edges`) sağlar.

### Değerlemeler {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

Belirli bir dünyada bir atoma doğruluk değeri atamak için `world_fact` kullanın.
Mevcut olmayan bir olgu `false` olarak değerlendirilir.

### Formüller {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // önerme atomu p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — zorunlu olarak
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — olanaklı olarak

// Akıllı oluşturucular — alt öğeleri Heap<ModalForm> içine sarar
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### Değerlendirme {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ`, `w` dünyasından erişilebilen **her** dünyada φ doğruysa ve yalnızca o
  durumda `w` dünyasında doğrudur.
- `◇φ`, `w` dünyasından erişilebilen **bazı** dünyalarda φ doğruysa ve yalnızca o
  durumda `w` dünyasında doğrudur.

### Çerçeve sınıfları {#frame-classes}

| Sınıf | Aksiyom | Erişilebilirlik kısıtı |
|-------|---------|------------------------|
| K     | (yok)   | Kısıt yok — temel modal mantık. |
| D     | □p → ◇p | Seri — her dünya en az bir dünyayı görür. |
| T     | □p → p  | Yansımalı — her dünya kendini görür. |
| B     | p → □◇p | Simetrik. |
| 4     | □p → □□p | Geçişli. S4 = T + 4. |
| 5     | ◇p → □◇p | Öklidyen. |
| S5    | (T + B + 4) | Denklik bağıntısı — evrensel. |

Verum'un yetenek doğrulayıcısı, monoton biçimde büyüyen kanıtlar hakkında
akıl yürütmek için **S4** kullanır.

### Örnek {#example}

```verum
mount core.logic.kripke.{
    world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate,
};

fn main() {
    let source = world("w0");
    let target = world("w1");
    let model = frame(
        [source.clone(), target.clone()],
        [edge(source.clone(), target.clone())],
    );
    let v = valuation([world_fact(&target, "p", true)]);
    let atom = modal_atom("p");
    let necessary = modal_box(modal_atom("p"));

    assert(evaluate(&necessary, &model, &v, &source));
    assert(!evaluate(&atom, &model, &v, &source));
    assert(evaluate(&atom, &model, &v, &target));
}
```

---

## Doğrusal mantık — `linear.vr` {#linear-logic-linear-vr}

### Bağlaçlar {#connectives}

```verum
public type LinForm is
    | Atom     { name: Text }                                          // önerme atomu
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — çarpımsal tümel evetleme (`math.tensor.Tensor` ile çakışmayı önlemek için "MTensor")
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — çarpımsal tikel evetleme
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — toplamsal tümel evetleme ("birini seç")
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — toplamsal tikel evetleme ("biri")
    | OfCourse { inner: Heap<LinForm> }                                // !A      — üstel (yeniden kullanılabilir)
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — üstel ikil
    | One                                                               // 1       — çarpımsal birim
    | Bottom                                                            // ⊥       — ⅋ birimi
    | Top                                                               // ⊤       — & birimi
    | Zero                                                              // 0       — ⊕ birimi
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — evrik değilleme
```

---

## Akıllı oluşturucular {#smart-constructors}

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// Türetilmiş bağlaç: A ⊸ B := A^⊥ ⅋ B (doğrusal sezdirim)
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## Yüklemler {#predicates}

```verum
// f yalnızca OfCourse (!A), WhyNot (?A) veya Top (⊤) ise doğrudur —
// klasik doğrusal mantıkta hem zayıflatmayı hem de daraltmayı kabul eder.
public fn is_unrestricted(f: LinForm) -> Bool;

// is_unrestricted(f) işlevine devreder; aynı üç biçimi sınıflandırır.
public fn is_weakenable(f: LinForm) -> Bool;
```

Bir önerme varsayılan olarak **doğrusaldır** (tam olarak bir kez kullanılmalıdır).
`core.logic.linear` içinde hem `is_unrestricted` hem de `is_weakenable` aynı
üç biçim için `true` döndürür:
- `!A` (`OfCourse`) — zayıflatmayı ve daraltmayı kabul eden üstel kip.
- `?A` (`WhyNot`) — zayıflatmayı ve daraltmayı kabul eden ikil üstel kip.
- `⊤` (`Top`) — çevreleyen herhangi bir bağlamı soğuran toplamsal doğruluk.

`One` (`1`), `Bottom` (`⊥`), `Zero` (`0`), yalın atomlar ve diğer tüm
bağlaçlar `false` döndürür.

---

## De Morgan ikilikleri {#de-morgan-dualities}

Doğrusal mantık `(·)^⊥` aracılığıyla kusursuz ikiliğe sahiptir:

```
(A ⊗ B)^⊥  =  A^⊥ ⅋ B^⊥
(A ⅋ B)^⊥  =  A^⊥ ⊗ B^⊥
(A & B)^⊥  =  A^⊥ ⊕ B^⊥
(A ⊕ B)^⊥  =  A^⊥ & B^⊥
(!A)^⊥     =  ?(A^⊥)
(?A)^⊥     =  !(A^⊥)
1^⊥        =  ⊥
⊥^⊥        =  1
⊤^⊥        =  0
0^⊥        =  ⊤
A^⊥⊥       =  A
```

## NNF normalleştirici + yapısal yardımcılar {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf`, her formülü **değilleme-normal biçime** (negation-normal form)
  yeniden yazar — her `Dual` oluşturucusu yalnızca bir `Atom` sarmalar; diğer
  her bağlaç olumlu (ikilleştirilmemiş) argümanlarla görünür. İşlev,
  yukarıdaki De Morgan / evriklik yeniden yazımlarını uygular.
  Eşgüçlüdür (idempotent): `lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`.
- `lin_is_nnf` son koşul yüklemidir.
- `lin_eq` oluşturucu ağacı üzerindeki **yapısal** eşitliktir (`LinForm`
  bağlayıcı içermez). Anlamsal denklik için önce her iki tarafı
  `lin_to_nnf` ile normalleştirin.
- `lin_size` yaprak olmayan bağlaçları sayar (her ikili bağlaç 1 katkıda
  bulunur; her tekli kip 1 katkıda bulunur; atomlar / birimler 0 katkıda
  bulunur). Kanıt araması için bir sonlandırma metriği olarak kullanın.
- `lin_atom_count` — `Atom` yapraklarının sayısı.

```verum
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g, lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B"))) değerine eşittir
    assert(lin_is_nnf(g));
}
```

## Çerçeve geçerliliği + aksiyom-karşılık yüklemleri (Kripke) {#frame-validity-axiom-correspondence-predicates-kripke}

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // aksiyom D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // aksiyom T
public fn is_transitive(f: KripkeFrame) -> Bool;   // aksiyom 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // aksiyom B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // aksiyom 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

`evaluate`, `valid_in_frame` ve `semantically_equivalent` işlevleri formülü
ve modeli (`&KripkeFrame`, `&Valuation`, `&ModalForm`) ödünç alır; böylece aynı
formül dünyalar arasında denetlenebilir ve başka formüllerle karşılaştırılabilir.
Yapısal eşitlik (`ModalForm` üzerinde `PartialEq` / `Eq`), işleçleri, atomları
ve sıralı alt öğeleri karşılaştırır. Anlamsal denklik, sağlanan modeldeki
her dünyada doğruluk değerlerini denetler.

`valid_in_frame`, dünya başına `evaluate` işlevini çerçeve düzeyinde bir
"her dünyada geçerlidir" yargısına yükseltir. Çerçeve özelliği yüklemleri
(`is_serial`, `is_reflexive`, `is_transitive`, `is_symmetric`, `is_euclidean`
ve `is_s5`) `KripkeFrame`'i değer olarak alır ve yukarıdaki tablodaki modal
aksiyomlara karşılık gelir — `is_s5(f)` (yansımalı, geçişli ve simetrik)
denetimi bir S5 modelini tanımlar.

---

## Ayrım mantığı — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation`, yığın-şekilli akıl yürütme için önermesel yüzeyi
ortaya çıkarır: boş yığın (`emp`), tekil işaret-eder (`addr ↦ value`), ayırıcı
tümel evetleme (`P ∗ Q`), yığın-kararlı tümel evetleme (`P ∧ Q`), saf önermeler,
adlandırılmış yüklemler, Hoare üçlüleri ve yığın yetenek katmanları.

```verum
public type HeapPredicate is
    | Emp
    | PointsTo { public addr: Text, public value: Text }
    | Sep { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | And { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | Pure { public prop: Text }
    | Named { public name: Text, public args: Text };

public type HoareTriple is {
    public pre: HeapPredicate,
    public command: Text,
    public post: HeapPredicate,
};

public type Capability is
    | Read
    | Write
    | Own
    | NoCap;

public fn emp() -> HeapPredicate;
public fn points_to(addr: Text, value: Text) -> HeapPredicate;
public fn sep_conj(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn heap_and(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn pure(prop: Text) -> HeapPredicate;
public fn named(name: Text, args: Text) -> HeapPredicate;

public fn is_emp(p: HeapPredicate) -> Bool;
public fn is_pure(p: HeapPredicate) -> Bool;
public fn is_separating_conjunction(p: HeapPredicate) -> Bool;

public fn hoare(pre: HeapPredicate, command: Text, post: HeapPredicate) -> HoareTriple;
public fn can_read(c: Capability) -> Bool;
public fn can_write(c: Capability) -> Bool;
public fn linear_to_separation(f: LinForm) -> Maybe<HeapPredicate>;
```

- `can_read`, `Read`, `Write` ve `Own` için `true`, `NoCap` için `false`
  döndürür. `can_write` yalnızca `Write` ve `Own` için `true` döndürür.
- `is_pure`, `HeapPredicate.Pure` için ve her iki bileşen de saf olduğunda
  `HeapPredicate.And` için özyinelemeli olarak `true` döndürür.
- `linear_to_separation` şu anda her zaman `Maybe.None` döndüren bir
  taslak (stub) işlevdir.

```verum
mount core.logic.separation.{
    emp, points_to, sep_conj, hoare, is_emp, is_separating_conjunction,
};

fn main() {
    let pre = sep_conj(points_to("a", "av"), points_to("b", "bv"));
    let post = sep_conj(points_to("a", "bv"), points_to("b", "av"));
    let _spec = hoare(pre, "swap(a, b)", post);
    assert(is_emp(emp()));
    assert(is_separating_conjunction(sep_conj(points_to("a", "1"), points_to("b", "2"))));
}
```

---

## Verum'un tür sistemiyle bağlantısı {#connection-to-verum-s-type-system}

- **Afin türler** (`type affine T is …`) `!`/`?` kipleri olmayan ancak
  zayıflatma içeren (göz ardı edilebilir) önermelere karşılık gelir.
- **Doğrusal türler** (`type linear T is …`) katı doğrusal önermelere
  (tam olarak bir kez) karşılık gelir.
- **Oturum türleri** doğrusal mantık önermeleri olarak kodlanır — `Send` `!`,
  `Recv` `?`, `Offer` `&`, `Select` `⊕` olur.
- **Bağlam yetenekleri** (`Database with [Read]`) doğrusal mantığın `&`
  bağlacının oluşturduğu alt küme sıralamasını kullanır.

---

## Örnek {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // Ya okunabilen ya da yazılabilen, ancak yalnızca bir kez kullanılabilen bir kaynak.
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // Verum'daki karşılığı:
    //   Database with [Read] & Database with [Write]

    // İkili: ReadDB^⊥ ⊕ WriteDB^⊥
    // ("ya bir okuma ya da bir yazma isteğini karşılama sözü")
    let _req = lin_dual(read_or_write);
}
```

---

## Ayrıca bkz. {#see-also}

- **[concurrency → oturum türleri](/tr/docs/stdlib/concurrency#session-types-session-vr)** — kanal protokollerinin doğrusal mantık okuması.
- **[Dil → türler → afin](/tr/docs/language/types#affine-types)** — kullanıcı düzeyindeki `affine` / `linear` niteleyicileri.
