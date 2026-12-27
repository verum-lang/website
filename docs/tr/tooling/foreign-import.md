---
sidebar_position: 16
title: Dış sistem içe aktarımı
description: "Verum dokümantasyonu: Dış sistem içe aktarımı."
locale: "tr"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/tr/docs/tooling/foreign-import"
---

# `verum foreign-import` — Coq / Lean 4 / Mizar / Isabelle teoremlerini okuma {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import`, bir Coq, Lean 4, Mizar veya Isabelle kaynak
dosyasını okur ve çıkarılan her ifade için `@framework(<tag>, "<source>:<line>")`
ile özgün kaynak dosyaya ve satıra atıf yapan bir Verum `.vr` bildirim
iskeleti üretir.

Teorem, lemma ve sonuç (corollary) iskeletleri yer tutucu bir
`proof by axiom;` gövdesiyle üretilir. Ardından (yorum olarak korunan)
her dış ifadeyi bir Verum önermesine çevirir ve `proof by axiom;` yerine
bir Verum kanıtı koyarsınız — ya da bildirimi kabul edilmiş olarak bırakıp
dış sistemi güven sınırı olarak ele alırsınız. Her iki durumda da
**atıf zinciri korunur**: `verum audit --framework-axioms` derlemdeki
her dış atıflı bildirimi ortaya çıkarır.

## Hızlı başlangıç {#quick-start}

Sabit genişlikli işaretsiz alanlara (`UInt32`) sahip C-ABI uyumlu bir `@repr(C)`
başlık yapısı tanımlayın ve yerleşim değerlerini doğrudan Verum içinde doğrulayın:

```verum
@repr(C)
type CHeader is {
    magic: UInt32,
    length: UInt32,
};

fn is_valid_header(h: &CHeader) -> Bool {
    h.magic == 0x56455255_u32 && h.length > 0_u32
}

fn main() {
    let hdr = CHeader { magic: 0x56455255_u32, length: 64_u32 };
    assert(is_valid_header(&hdr));
    print(f"foreign-import ok: len={hdr.length}");
}
```

## Zihinsel model {#mental-model}

Bir Verum derlemi ile bir dış derlem aynı teoremleri farklı temellendirme
açılarından betimler. İçe aktarma, bir dış teorem envanterini **Verum
kaynağından erişilebilir** kılar: bir Lean 4 `Mathlib.Algebra.Group.Basic`
dosyası, çıkarılan her Lean teoremi için bir Verum bildirim iskeleti içeren
bir `.vr` dosyasına dönüşür; bu iskelet (a) çevrilip bir Verum kanıtıyla
çözümlenmeye veya (b) Lean'i açık güven sınırı olarak tutarak dış atıflı
bir kabul şeklinde korunmaya hazırdır.

## Alt komut {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### `--from` sistem etiketi {#from-system-tag}

Kanonik adlar, kabul edilen takma adlar ve üretilen `@framework` etiketleri:

| Kanonik | Takma adlar | Kaynak uzantısı | Üretilen `@framework` etiketi |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

Yalnızca bu dört sistem bir ifade içe aktarıcısı sunar (`verum foreign-import`
Agda, Dedukti veya Metamath kaynak dosyalarını içe aktarmaz).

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
// 3 declaration(s) extracted. Translate each statement and
// replace `proof by axiom;` with a Verum proof to discharge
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
    ensures /* TODO: translate the foreign statement above */ true;
```

:::warning{title="İçe aktarılan axiom bildirimlerini düzenleme"}
Verum dilbilgisinde (`axiom_decl`), bir `axiom` bildirimi doğrudan `;` ile
sonlanır ve `proof by` tümceciği **almaz** (yalnızca `theorem`, `lemma` ve
`corollary` bildirimleri kanıt gövdesi alır). Mevcut iskelet üreticisi
üretilen tüm bildirimlere — `public axiom` iskeletleri dahil — tekdüze
biçimde `proof by axiom;` ekler ve oluşturulan başlık yorumunda `@axiom`
adına atıfta bulunur (Verum'da `@axiom` özniteliği yoktur; `axiom` yalın bir
bildirim anahtar sözcüğüdür). `public axiom` girdileri içeren içe aktarılmış
bir dosyayı derlerken, her `axiom` bildiriminin `;` ile bitmesi için sondaki
`proof by axiom;` tümceciğini kaldırın.
:::

Ardından (yorum olarak korunan) özgün Coq ifadelerini Verum önermelerine
çevirir ve teoremler ile lemmalar üzerindeki `proof by axiom;` kısmını bir
Verum taktik gövdesiyle değiştirirsiniz.

### Bir Lean 4 / Mathlib dosyasını içe aktarma {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr artık çıkarılan her Mathlib öğesi için
# @framework(lean_mathlib4, "<source>:<line>") yoluyla atıf yapılan bir
# iskelet Verum bildirimi içerir.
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

İçe aktarıcılar **ifadeleri** (bildirim türü, ad, kapsam yolu, kaynak satırı
ve birebir dış ifade metni) çıkarır; kanıt gövdeleri çevrilmez ve
`proof by axiom;` yer tutucuları olarak üretilir (`Definition` / `def`
öğeleri opak `axiom` iskeletlerine eşlenir). İfade düzeyindeki çıkarım, bir
Verum derlemini dış teorem envanteriyle doldurur; tam kanıt terimi çevirisi
henüz uygulanmamıştır.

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

## `verum export` ile ilişkisi {#relationship-to-verum-export}

`verum foreign-import`, dış Coq, Lean 4, Mizar ve Isabelle dosyalarından
Verum `.vr` iskeletlerine doğru **tek yönlü bir ifade içe aktarma iş akışıdır**:

```text
   dış kaynak                     Verum derlemi                   Verum yerel denetimi
   (Coq / Lean 4 /                (@framework atıflı              (verum verify /
    Mizar / Isabelle)              .vr iskeleti)                   native proof replay)
       │                              │                                │
       │  verum foreign-import        │  ifadeyi çevir ve              │
       └────────────────────────────► │  `proof by axiom;` yerine koy ─► │
```

Şu anda `verum export` ile çift yönlü bir gidiş-dönüş döngüsü oluşturmaz.
`verum export`, `typed-ir` ve `owl2-fs` hedeflerini etkinleştirir ve çıktı
dosyalarını oluşturmadan önce dış kanıt hedeflerini (`coq`, `lean`, `dedukti`,
`agda` ve `metamath`) **reddeder**; çünkü bu hedeflere birebir ifade
koruyan kanıt çevirisi henüz uygulanmamıştır. Dışa aktarım sınırları için
**[Doğrulama → kanıt dışa aktarımı](/tr/docs/verification/proof-export)**
sayfasına ve çevrilmiş kanıtları Verum'da yerel olarak yeniden denetlemek
için **[Yerel kanıt yeniden oynatma](/tr/docs/tooling/native-proof-replay)**
sayfasına bakın.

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
  — mevcut dışa aktarım sınırları (`verum export`, `typed-ir` ve `owl2-fs`
  hedeflerini etkinleştirir ve yazmadan önce `coq`, `lean`, `dedukti`,
  `agda` ve `metamath` dış kanıt hedeflerini reddeder).
- **[Doğrulama → çerçeve aksiyomları](/tr/docs/verification/framework-axioms)**
  — `@framework(...)` atfının ne anlama geldiği ve denetim yüzeylerinin bunu
  nasıl tükettiği.
- **[Otomatik makale üreticisi](/tr/docs/tooling/auto-paper)** — içe
  aktarılan her teorem, üretilen makalede kaynak sistem atfıyla birlikte
  görünür.
- **[Doğrulama → kanıt derlemleri](/tr/docs/verification/proof-corpora)**
  — derlem düzeyindeki kurallar (dosya düzeni, atıf, hijyen).
