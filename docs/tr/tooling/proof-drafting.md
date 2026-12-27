---
sidebar_position: 12
title: Kanıt taslağı oluşturma
description: "Verum belgeleri: Kanıt taslağı oluşturma."
locale: "tr"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/tr/docs/tooling/proof-drafting"
---

# `verum proof-draft` — Sıfır sürtünmeli kanıt taslağı oluşturma {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft`, Verum'un **sıralı taktik öneri motorunun**
IDE / REPL / CI arayüzüdür. Bir teorem adı, odaklanılan bir
hedef açıklaması ve kullanılabilir yardımcı savların (lemma)
listesi verildiğinde; gerekçeler, puanlar ve kategoriler içeren
sıralı sonraki adım taktik önerileri üretir — yani IDE'nizin
açık bir kanıt hedefinin üzerine geldiğinizde gösterdiği verinin
birebir aynısını.

## Hızlı başlangıç {#quick-start}

Açık hedefleri doğrudan `verum proof-draft` komutuna beslenebilen sınırlı bir yardımcı sav (lemma) ve teorem içeren çalıştırılabilir bir dosya:

```verum
lemma succ_strictly_greater(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + 1 > n
{
    proof by auto
}

theorem double_nonneg(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + n >= 0
{
    proof by auto
}

fn clamp_nonneg(x: Int) -> Int {
    if x < 0 { 0 } else { x }
}

fn main() {
    let v = clamp_nonneg(7);
    assert(v + 1 > v);
    assert(v + v >= 0);
    print(f"proof-draft goal checked: v={v}");
}
```

## Zihinsel model {#mental-model}

Odaklanılan bir kanıt durumunda şunlar bulunur:

- Bir **hedef** — şu anda kanıtlamaya çalıştığınız önerme.
- Bir **teorem adı** — tanılama (diagnostic) atfı için kullanılan,
  kanıt gövdesinin sahibi.
- Kapsam içindeki **kullanılabilir yardımcı savlar** kümesi; her
  birinin adı, imzası ve soy çizgisi (`core` / `corpus` /
  proje-yerel) bulunur.

Öneri motoru bu durumu sıralı bir **öneriler** listesine yansıtır.
Her öneri şunları taşır:

- `snippet` — doğrudan eklenebilen bir taktik çağrısı (ör. `apply succ_pos`).
- `rationale` — tek satırlık gerekçe.
- `score` — `[0, 1]` aralığında olasılık puanı.
- `category` — `lemma` / `tactic` / `navigation` / `rewrite` / `llm`.

CLI aktarım katmanıdır: düzenleyiciniz / derleme betiğiniz /
kabuğunuz komutu çağırır ve yapılandırılmış çıktıyı okur. Aynı
öneriler IDE üzerine gelme (hover) panellerinde, kod eylemi
(code-action) listelerinde ve tamamlama öğelerinde görünür.

## Alt komut {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

`--lemma` bayrağı tekrarlanabilir ve çok bileşenli ayırıcı
olarak `:::` kullanır (tanımlayıcılar, türler ve yaygın kabuk
meta karakterleriyle çakışmayı önlemek için seçilmiştir):

```text
--lemma name:::signature[:::lineage]

  name      — kararlı tanımlayıcı (`apply name` ile anacağınız ad)
  signature — okunaklı yazdırılmış tür / önerme gösterimi
  lineage   — köken etiketi; verilmezse varsayılan olarak "corpus" olur
```

Örnek:

```bash
$ verum proof-draft \
    --theorem thm \
    --goal "forall x. x > 0 -> succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core" \
    --max 5
Goal: forall x. x > 0 -> succ(x) > 0
Theorem: thm
Suggestions (5):

  1. [1.00 | lemma] apply succ_pos;
     ↪ lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0
  2. [0.60 | navigation] intro h;
     ↪ goal is a Π-type / implication — introduce the hypothesis as `h`
  3. [0.20 | tactic] apply auto;
     ↪ automated formal verification + tactic-registry search (verify=formal)
  4. [0.18 | tactic] apply lia;
     ↪ linear-integer-arithmetic decision procedure (kernel-checkable witness)
  5. [0.16 | tactic] apply decide;
     ↪ boolean-tautology truth-table decision (kernel-checkable witness)
```

`--max` sıralı listeyi kırpar (varsayılan 5). `--format json` ise
IDE entegrasyonuna uygun yapılandırılmış bir veri yükü yayar:

```json
{
  "schema_version": 1,
  "theorem": "thm",
  "goal": "forall x. x > 0 -> succ(x) > 0",
  "suggestion_count": 5,
  "suggestions": [
    { "snippet": "apply succ_pos;", "rationale": "lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0", "score": 1.0000, "category": "lemma" },
    { "snippet": "intro h;", "rationale": "goal is a Π-type / implication — introduce the hypothesis as `h`", "score": 0.6000, "category": "navigation" },
    { "snippet": "apply auto;", "rationale": "automated formal verification + tactic-registry search (verify=formal)", "score": 0.2000, "category": "tactic" },
    { "snippet": "apply lia;", "rationale": "linear-integer-arithmetic decision procedure (kernel-checkable witness)", "score": 0.1800, "category": "tactic" },
    { "snippet": "apply decide;", "rationale": "boolean-tautology truth-table decision (kernel-checkable witness)", "score": 0.1600, "category": "tactic" }
  ]
}
```

## Sıralama sözleşmesi {#ranking-contract}

Varsayılan motor üç kural izler:

1. **Doğrudan birleştirme (unification) kazanır.** Sonucu hedefle
   yapısal olarak eşleşen bir yardımcı sav 1.0 puan alır ve ilk
   sırada yer alır.
2. **Π biçimli hedefler `intro` sunar.** Hedef bir niceleyici
   veya gerektirme (implication) olduğunda motor, ilgili gezinme
   adımını (`intro h`, `witness e` vb.) ≥ 0.6 puanla öne çıkarır.
3. **Her zaman sunulan yedek.** Doğrudan eşleşme bulunmasa bile
   motor yedek taktik adaylarını (`0.20` ile `apply auto;`,
   `0.18` ile `apply lia;` ve `0.16` ile `apply decide;`) yayar;
   böylece kullanıcı hiçbir zaman boş bir listeyle kalmaz.

Sıfır puanlı öneriler filtrelenir: imzaları hedefle hiçbir
yapısal öğe paylaşmayan yardımcı savlar elenir (`apply
unrelated_lemma;` kalabalığı oluşmaz).

## Doğrulama sözleşmesi — `verum proof-draft` {#validation-contract}

İşleyici girdileri baştan doğrular ve eyleme geçirilebilir hatalar
bildirir:

| Kural | Hata iletisi |
|---|---|
| `--theorem` boş | `--theorem must be non-empty` |
| `--goal` boş | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` `plain` / `json` değil | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` hatalı biçimlendirilmiş (`:::` yok) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` `name` bileşeni boş | `--lemma name component must be non-empty` |
| `--lemma` `signature` bileşeni boş | `--lemma signature component must be non-empty` |

Her kural sıfır olmayan bir çıkış kodu üretir; böylece CI
ardışık düzenleri (pipelines) bu sözleşmeye güvenebilir.

## Tipik IDE entegrasyonu {#typical-ide-integration}

Herhangi bir düzenleyicinin "önerileri göster" kancasından
çekilen basit bir kabuk döngüsü:

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

IDE başına önbelleğe alma tüketici tarafın sorumluluğundadır;
CLI'nin kendisi durumsuzdur (stateless).

## Önerileri kanıtlarınızda kullanma {#using-suggestions-in-your-proofs}

IDE sıralı bir liste döndürdüğünde doğal iş akışı, en üstteki
öneriyi açık kanıt gövdesine uygulamak ve yinelemektir:

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // öneri #1: apply succ_pos;
        apply succ_pos
    };
```

1 numaralı öneri hedefi kapatmazsa motor **özgün** durum üzerinde
çalışmış demektir — kısmi kanıtın ürettiği yeni hedef üzerinde
`verum proof-draft` komutunu yeniden çağırın. Çoğu IDE
entegrasyonu her tuş vuruşunda otomatik olarak yenilenir.

## Özel öneri motorları oluşturma {#composing-custom-suggestion-engines}

`verum proof-draft` CLI'si `DefaultSuggestionEngine` çalıştırır.
Kütüphane ve IDE entegrasyonları ek
`verum_verification::proof_drafting::SuggestionEngine` arka uçları
— örneğin bir öneri bağdaştırıcısı veya kayıt defteri araması
bulanık eşleştiricisi — uygulayıp birleştirebilir ve bunların
`Suggestion` listelerini kullanıcıya sunmadan önce puana göre
birleştirip yeniden sıralayabilir.

## Çapraz başvurular {#cross-references}

- **[Taktik kataloğu](/tr/docs/tooling/tactic-catalogue)** — her
  önerinin üzerine inşa edildiği temel birleştirici (combinator)
  yüzeyi.
- **[Kanıt onarımı](/tr/docs/tooling/proof-repair)** — bir hedef
  *başarısız* olduğunda, onarım motorundan sıralı yapılandırılmış
  düzeltmeler isteyin.
- **[Doğrulama → taktik DSL'i](/tr/docs/verification/tactic-dsl)** —
  önerilerin derlendiği kanıt betiği sözdizimi.
- **[Doğrulama → kanıtlar](/tr/docs/verification/proofs)** — tam
  kanıt gövdesi dilbilgisi ve yürütme modeli.
