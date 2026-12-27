---
sidebar_position: 22
title: "Kübik / HoTT kataloğu"
description: "Verum dokümantasyonu: Kübik / HoTT kataloğu."
locale: "tr"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/tr/docs/tooling/cubical"
---

# `verum cubical` — Kübik tip kuramı + HoTT ilkel kataloğu {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum temel-yansızdır: klasik mantık, kübik tip kuramı ve HoTT derlem başına
anahtarlar altında bir arada yaşar. Bu sayfa, kübik / HoTT katmanı için **tipli
ilkel envanterini** kapsar — çekirdeğin denetlediği ve kanıtların yol tümevarımı,
taşıma, yapıştırma veya tekdeğerlilik (univalence) gerektiğinde atıfta bulunduğu
yapı taşları.

## Hızlı başlangıç {#quick-start}

Çalıştırılabilir bir modülde `core.math.hott` içinden `HottPath<T>(x, x)` türünde
bir yansıma tanığı `refl(x)` oluşturun:

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## Zihinsel model {#mental-model}

Kübik tip kuramı, önermesel eşitliği **tipli yollarla** değiştirir. `A` içinde
`x` ile `y` arasındaki bir yol, `Path A x y` tipinde tipli bir nesnedir.
İşlevler yollar üzerinde funktoriyal olarak etkir (`ap`), yollar tersine
çevrilebilir (`sym`) ve bileştirilebilir (`trans`) ve evrensel bir eleyici
(`J` / yol tümevarımı) yollar üzerindeki keyfi motifleri yansımalı duruma
indirgemenizi sağlar.

Kübik katman, yolların üzerine şunları ekler:

- **Taşıma** (`transp` / `coe` / `subst`) — terimleri bir tipler çizgisi
  boyunca taşır. Temel hesaplama ilkelidir.
- **Bileşim** (`hcomp` / `comp`) — küpü doldurur; yolları hesaplama açısından
  düzgün davranır kılan Kan-lifliliği yapısıdır.
- **Yapıştırma** (`Glue` / `unglue`) — kısmi tipleri bir yüz boyunca yapıştırır.
  Bu, **tekdeğerliliği yapılandırmacı (constructive)** kılan ilkeldir.
- **Tekdeğerlilik** (`ua : Equiv A B → Path U A B`) — eşdeğer tipler (`U`
  içinde) eşittir. `Glue` üzerinden yapılandırmacı olarak türetilebilir.

Verum bunları tek bir tipli katalog olarak sunar; IDE / belgeler / CI hep aynı
veriyi tüketir.

## Alt komut başvurusu {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

Her katalog girdisini tek satırlık anlambilim özetiyle listeler. `--category`
kavramsal gruba göre filtreler; geçerli değerler `identity`, `path_ops`,
`induction`, `transport`, `composition`, `glue`, `universe` değerleridir.

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain` {#explain}

Tek bir ilkel için tam yapılandırılmış belge: imza, anlambilim, kanonik örnek,
katıldığı hesaplama kuralları ve kararlı bir belge çapası.

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

Takma adlar: `transport` → `transp`, `ua` → `univalence`, `J` /
`path_induction` → `j_rule`, `coercion` → `coe` vb. Bilinmeyen adlar sıfır
olmayan bir çıkış kodu üretir.

### `rules` {#rules}

Tam hesaplama kuralı envanteri — kataloğun belgelediği her indirgeme kuralı.
Katalog; özdeşlik (`path-refl`, `path-J`, `path-J-refl-elim`), yol işlemleri
(`sym-sym-id`, `sym-refl`, `trans-assoc`, `ap-trans`, `apd-refl`), taşıma
(`transp-const`, `transp-fill`, `coe-uncurry`, `subst-refl`), bileşim
(`hcomp-id-when-empty-system`, `comp-collapses-to-hcomp`), yapıştırma
(`glue-on-true-face`, `glue-on-false-face`, `glue-equiv`, `unglue-glue`),
eşdeğerlik (`equiv-id`, `equiv-trans`, `equiv-sym`) ve tekdeğerliliği (`ua-id`,
`ua-trans`, `ua-sym`, `ua-unique`) kapsayan **32 kanonik kuralı** belgeler.

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

`hcomp` / `comp` / `Glue` işlemlerini yönlendiren sınır koşulları olan bir
CCHM yüz formülünü ayrıştırır ve doğrular.

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

Ayrıştırıcı kanonik Unicode dilbilgisini (`∧` / `∨` / `⊤` / `⊥`) ve ASCII
alternatiflerini (`/\` / `\/` / `top` / `bot` / `and` / `or`) kabul eder.
Öncelik: `∧`, `∨` işleminden daha sıkı bağlanır; parantezler geçersiz kılar.
Sabitler: `0` / `1` / `⊤` / `⊥` / `top` / `bot`.

JSON çıktısı ayrıştırılmış AST + kanonik gösterim + serbest değişkenleri
gönderir — küp sınır yapısını programlı olarak incelemesi gereken IDE
tümleştirmeleri için kullanışlıdır.

## 17 kanonik ilkel {#the-17-canonical-primitives}

### Özdeşlik (3) {#identity-3}

- **`path`** — tipli eşitlik. `Path A x y`, `A` içinde `x` noktasından `y`
  noktasına giden yolların tipidir.
- **`path_over`** — bir taban yol üzerindeki heterojen yol. Bağımlı
  funktoriyallikte kullanılır.
- **`refl`** — yansıma. `refl A x : Path A x x`.

### Yol işlemleri (4) {#path-operations-4}

- **`sym`** — yol simetrisi. Kendisinin tersidir: `sym (sym p) ≡ p`.
- **`trans`** — yol birleştirme. Birleşmelidir; sol ve sağ birim elemanı
  `refl`’dir.
- **`ap`** — yollar üzerindeki funktoriyal etki.
- **`apd`** — bağımlı funktoriyal etki.

### Tümevarım (1) {#induction-1}

- **`j_rule`** (takma adlar: `j`, `path_induction`) — J kuralı. Yol
  tümevarımı; `refl` üzerindeki eleyiciyi taban duruma indirger.

### Taşıma (3) {#transport-3}

- **`transp`** (takma ad: `transport`) — bir tipler çizgisi boyunca taşıma.
  HoTT ilkelidir.
- **`coe`** (takma ad: `coercion`) — bir yol boyunca zorlama (coerce).
  `transp` olarak tanımlanabilir.
- **`subst`** — bir yol boyunca yerine koyma.

### Bileşim (2) {#composition-2}

- **`hcomp`** — homojen bileşim. Kan-lifliliğini yönlendiren CCHM ilkelidir.
- **`comp`** — heterojen bileşim. Değişen bir tipler çizgisi üzerinde
  `hcomp` ilkelinin genelleştirmesidir.

### Yapıştırma (2) {#glue-2}

- **`glue`** — kısmi tipleri bir yüz boyunca yapıştırır. Tekdeğerliliği
  etkinleştiren ilkeldir.
- **`unglue`** — yapıştırma terimleri için yıkıcı.

### Evren (2) {#universe-2}

- **`equiv`** — tipli eşdeğerliklerin tipi.
- **`univalence`** (takma ad: `ua`) — `Equiv A B → Path U A B`. `Glue`
  üzerinden yapılandırmacı olarak türetilebilir. `ua-unique`, kanonik yola
  kadar tekliği zorunlu kılar.

## Gerçekleştirim sınırları {#implementation-boundaries}

CLI; ilkel kataloğunu, adlandırılmış hesaplama kurallarını ve Unicode ile ASCII
sözdizimi, öncelik, parantezler ve serbest değişken izlemesi içeren bir yüz
formülü ayrıştırıcısını sunar. Bir yüzü ayrıştırmak ve işlemek kübik bir kanıtı
sertifikalamaz.

Kütüphane tüketicileri, açık bir boyut kapsamını denetlemek ve çekirdeğin
kanonik yüz cebirine indirmek için `verum_verification::cubical` içinden
`FaceFormula::lower_scoped` işlevini kullanabilir. Bilinmeyen boyutlar
sadeleştirmeden önce reddedilir. Normalleştirme, iki uç nokta yüzü ile tüm
aralık arasındaki ayrımı korur.

Adlandırılmış çekirdek, olağan yol taşımayı ve bağımlı yol oluşturmayı
destekler. Genel `CoreTerm::HComp`, keyfi `CoreTerm::Glue` ve yüksek tümevarımlı
eleme, tam sınır ve tutarlılık hükümleri gerçekleştirilene kadar
`verum_kernel::infer` tarafından reddedilir; buna karşın
`verum_kernel::total_glue`, tam yüzler ve sonlu kısmi örtüler üzerinde
türetilmiş katı-izomorfizma yapıştırma kuralları (`TotalGlue`, `PartialGlue`,
`GlueCover`) sağlar. Kataloğun matematiksel kuralları tam kübik işlemleri
tanımlar; her işlemin genel olarak gerçekleştirildiğinin kanıtı değildirler. Bkz.
[kübik kanıt sınırları](/tr/docs/verification/cubical-hott#computational-univalence).

## CI kullanımı {#ci-usage}

Aşağı akış tüketicilerini güncellemeden ilkel ekleyen / kaldıran herhangi bir
işlemenin başarısız olması için kataloğun biçimini sabitleyin:

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## Çapraz başvurular {#cross-references}

- **[Taktik kataloğu](/tr/docs/tooling/tactic-catalogue)** — kanıt gövdelerini
  yönlendiren birleştirici yüzeyi; kübik ilkeller, taktiklerin üzerinde işlem
  yaptığı çekirdek düzeyindeki işlemlerdir.
- **[Doğrulama → cubical-hott](/tr/docs/verification/cubical-hott)** —
  doğrulama tarafı tümleştirmesi: kübik ilkellerin `@verify(formal)` içine nasıl
  katıldığı.
- **[Otomatik makale üreticisi](/tr/docs/tooling/auto-paper)** — her ilkelin
  `doc_anchor` değeri, işlenmiş makalelerde kararlı biçimler arası köprüler için
  tüketilir.
