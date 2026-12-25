---
sidebar_position: 16
title: Dış sistem içe aktarımı
description: "Verum dokümantasyonu: Dış sistem içe aktarımı."
locale: "tr"
canonicalId: "tooling/foreign-import"
canonicalSha256: "3e308847fcb1c900"
slug: "/tr/docs/tooling/foreign-import"
---

# `verum foreign-import` — Coq / Lean4 / Mizar / Isabelle teoremlerini okuma {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import`, **çapraz biçim dışa aktarımının tersidir**. Bir Coq /
Lean4 / Mizar / Isabelle kaynak dosyasını okur ve içe aktarılan her teorem
için `@axiom` gövdeli bir bildirim içeren, `@framework(<system>, "<source>:<line>")`
ile özgün kaynağa atıf yapan bir Verum `.vr` iskeleti üretir.

Ardından kullanıcı veya LLM taktiği, kanıt gövdesini Verum taktikleriyle
doldurur ya da `@axiom` bildirimini koruyarak dış sistemi güven sınırı olarak
kabul eder. Her iki durumda da **atıf zinciri korunur**:
`verum audit --framework-axioms` derlemdeki her dış atıflı teoremi ortaya
çıkarır.

## Zihinsel model {#mental-model}

Bir Verum derlemi ile bir dış derlem aynı teoremleri farklı temellendirme
açılarından betimler. İçe aktarma, dış derlemi **Verum kaynağından
erişilebilir** kılar: bir Lean4 `Mathlib.Algebra.Group.Basic` dosyası, her Lean
teoremi için bir Verum teorem iskeleti içeren bir `.vr` dosyasına dönüşür; bu
iskelet (a) bir Verum taktiğiyle kanıtlanmaya veya (b) Lean'i güven sınırı
olarak tutarak `@axiom` yoluyla kabul edilmeye hazırdır.

## Alt komut {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### `--from` sistem etiketi {#from-system-tag}

Kanonik adlar + takma adlar:

| Kanonik | Takma adlar | Kaynak uzantısı |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

### `--format` {#format}

| Biçim | Çıktı |
|---|---|
| `skeleton` (varsayılan) | Projenize kopyalayabileceğiniz eksiksiz bir `.vr` kaynağı. |
| `json` | Araçlar için yapılandırılmış yük — içe aktarılan her teorem `name`, `kind`, `line`, `statement`, `framework_citation` alanlarıyla listelenir. |
| `summary` | İnsan tarafından okunabilir sayı + ad listesi. |

### `--out` {#out}

`--out` belirtilmezse çıktı stdout'a gider. `--out <PATH>` verildiğinde diske
yazılır.

## Örnekler {#examples}

### Bir Coq dosyasını içe aktarma {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted.  Proof bodies admitted as
// `@axiom`; replace with a Verum proof to discharge
// each citation.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;
```

Ardından (yorum olarak korunan) özgün Coq ifadelerini Verum önermelerine
çevirir ve `proof by axiom` kısmını bir Verum taktik gövdesiyle değiştirirsiniz.

### Bir Lean4 / Mathlib dosyasını içe aktarma {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr artık her Mathlib teoremi için özgün
# satır numaralarına atıf yapan `@axiom` gövdeli bir Verum bildirimi içerir.
```

### Araçlar için JSON çıktısı {#json-output-for-tooling}

```bash
$ verum foreign-import --from lean4 src.lean --format json
{
  "schema_version": 1,
  "system": "lean4",
  "source": "src.lean",
  "count": 1,
  "theorems": [
    { "name": "add_comm", "kind": "theorem", "line": 1,
      "statement": "∀ a b : Nat, a + b = b + a",
      "framework_citation": "src.lean:1" }
  ]
}
```

### Özet çıktısı {#summary-output}

```bash
$ verum foreign-import --from coq algebra.v --format summary
Imported 3 declaration(s) from coq source `algebra.v`:

  By kind:
    axiom        1
    lemma        1
    theorem      1

  Names:
    algebra.v:1  add_comm
    algebra.v:4  succ_pos
    algebra.v:7  choice
```

## Sistem bazlı çıkarım sözleşmesi {#per-system-extraction-contract}

İçe aktarıcılar **ifadeleri** (imza + önerme) çıkarır; kanıt gövdeleri `@axiom`
olarak kabul edilir. İfade düzeyindeki çıkarım, bir Verum derlemini dış teorem
envanteriyle doldurur; tam kanıt terimi çevirisi henüz uygulanmamıştır.

### Coq {#coq}

Üst düzey `Theorem` / `Lemma` / `Corollary` / `Axiom` / `Definition` anahtar
sözcüklerini tanır. İfade, addan sonraki `:` karakterinden sonlandırıcı `.`
karakterine (Coq'un ifade sonlandırıcısı) kadar uzanır. Çıkarım öncesinde
`(* ... *)` yorumları temizlenir.

### Lean 4 {#lean-4}

`theorem` / `lemma` / `axiom` / `def` anahtar sözcüklerini tanır. İfade,
addan sonraki `:` karakterinden `:=` (kanıt ayırıcısı) işaretine kadar uzanır.
`:=` yoksa (aksiyomlar) satır sonunda durur. Çıkarım öncesinde `-- ...` satır
yorumları temizlenir.

### Mizar {#mizar}

`theorem` / `definition` anahtar sözcüklerini tanır. İfade bir sonraki `;`
karakterine (Mizar'ın ifade sonlandırıcısı) kadar uzanır. Çıkarım öncesinde
`:: ...` satır yorumları temizlenir.

### Isabelle/HOL {#isabelle-hol}

`theorem` / `lemma` / `axiomatization` anahtar sözcüklerini tanır. İfade bir
sonraki `proof` / `by` / `apply` anahtar sözcüğüne (kanıt gövdesinin başladığı
yer) kadar uzanır. Çıkarım öncesinde `(* ... *)` blok yorumları temizlenir.

## Doğrulama sözleşmesi — `verum foreign-import` {#validation-contract}

| Kural | Hata |
|---|---|
| `--from` kanonik / takma ad listesinde değil | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` `skeleton`/`json`/`summary` değil | `--format must be 'skeleton', 'json', or 'summary'` |
| Kaynak dosya mevcut değil | stderr üzerinde G/Ç hatası bildirilir, sıfırdan farklı çıkış kodu. |

## Yeniden üretilebilirlik zarfı {#reproducibility-envelope}

`@framework(<system>, "<source>:<line>")` atfı Verum'un denetim veri hattına
kadar korunur: `verum audit --framework-axioms` içe aktarılan her teoremi
kaynak sisteme göre gruplayarak listeler; böylece hakemler Verum'un hangi
teoremleri hangi dış temele devrettiğini tam olarak görür. Otomatik makale
üreticisiyle birleştirildiğinde, yayımlanan yapıtlarınız dış sistem kaynağını
birinci sınıf bir güven sınırı olarak kaynak gösterir.

## Çift yönlü yeniden üretilebilirlik {#bidirectional-reproducibility}

`verum export` ile birlikte bu komut, temel-bağımsız döngüyü kapatır:

```text
   dış kaynak                     Verum derlemi                  dış hedef
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  Verum tarafı kanıt gövdesi
                                      │  (veya @axiom olarak korunur)
```

Verum'da kanıtlanan bir teorem Lean'e dışa aktarılabilir; Lean'de kanıtlanan
bir teorem Verum'a içe aktarılıp Verum'un çekirdeği tarafından (yeniden)
kanıtlanabilir. Herhangi bir adımdaki uyuşmazlık zincirin bir yerindeki bir
hataya işaret eder — **çapraz sistem tutarlılık denetimi**, her iki sistemin
çekirdeğindeki hataları ortaya çıkarmak için gidiş-dönüş özdeşliğini kullanır.

## CI kullanımı {#ci-usage}

```bash
# Günlük Mathlib içe aktarımı: en son Mathlib'i çek, Verum aksiyom
# iskeletlerini yeniden üret, dünkü içe aktarımla farkı görmek için
# `verum audit --framework-axioms` çalıştır.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## Çapraz başvurular {#cross-references}

- **[Doğrulama → kanıt dışa aktarımı](/tr/docs/verification/proof-export)**
  — ters yön (Verum → dış sistem).
- **[Doğrulama → çerçeve aksiyomları](/tr/docs/verification/framework-axioms)**
  — `@framework(...)` atfının ne anlama geldiği ve denetim yüzeylerinin bunu
  nasıl tükettiği.
- **[Otomatik makale üreticisi](/tr/docs/tooling/auto-paper)** — içe
  aktarılan her teorem, üretilen makalede kaynak sistem atfıyla birlikte
  görünür.
- **[Doğrulama → kanıt derlemleri](/tr/docs/verification/proof-corpora)**
  — derlem düzeyindeki kurallar (dosya düzeni, atıf, hijyen).
