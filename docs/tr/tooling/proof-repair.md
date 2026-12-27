---
sidebar_position: 13
title: Kanıt onarımı
description: "Verum belgeleri: Kanıt onarımı."
locale: "tr"
canonicalId: "tooling/proof-repair"
canonicalSha256: "b8a03c61c26099a3"
slug: "/tr/docs/tooling/proof-repair"
---

# `verum proof-repair` — Yapılandırılmış onarım önerileri {#verum-proof-repair-structured-repair-suggestions}

Çekirdek bir terimi reddettiğinde veya tür denetleyicisi bir
yükümlülük üzerinde başarısız olduğunda, alt akış araçlarının
(IDE / REPL / CLI) yalnızca bir hata iletisinden fazlasına ihtiyacı
vardır — olasılığa göre sıralanmış, ilgili teorem ipuçları, derin
bağlantılı belgeler ve IDE kod eylemlerine (code-actions) uygun
yapılandırılmış alanlar içeren **eyleme geçirilebilir onarım
önerilerine** ihtiyaç duyarlar.

`verum proof-repair` bu motorun CLI arayüzüdür.

## Hızlı başlangıç {#quick-start}

Bir çıkarma sözleşmesi doğrulamada başarısız olduğunda `verum proof-repair` komutunun önerdiği güçlendirilmiş ön koşulu gösteren doğrulanmış bir işlev:

```verum
/// A bounded counter illustrating a contract obligation that `verum proof-repair`
/// diagnoses when a guard is missing and verifies once strengthened.
fn safe_decrement(n: Int) -> Int
    requires n > 0
    ensures result >= 0
{
    n - 1
}

fn main() {
    let after = safe_decrement(5);
    assert_eq(after, 4);
    print(f"repaired contract holds: safe_decrement(5) = {after}");
}
```

## Zihinsel model {#mental-model}

Bir kanıt / çekirdek hatası dokuz türlendirilmiş **hata türünden**
biri olarak sınıflandırılır:

| Tür | Neden |
|---|---|
| `refine-depth`  | K-Refine reddetti: derinlik açısından sıkı kavrama (comprehension) `dp(P) < dp(A) + 1` koşulunu sağlamıyor. |
| `positivity`    | K-Pos reddetti: endüktif bir tanımda sıkı pozitiflik ihlali. |
| `universe`      | K-Univ reddetti: evren düzeyi tutarsızlığı. |
| `fwax-not-prop` | K-FwAx reddetti: çerçeve aksiyomu (framework-axiom) gövdesi `Prop` içinde değil. |
| `adjunction`    | K-Adj-Unit / K-Adj-Counit reddetti: gidiş-dönüş (round-trip) başarısızlığı. |
| `type-mismatch` | Tür birleştirme (unification) başarısız oldu. |
| `unbound-name`  | Bağlanmamış ad başvurusu. |
| `apply-mismatch`| Uygulama hedefinin imzası hedefle eşleşmiyor. |
| `tactic-open`   | Taktik `Open` döndürdü — yükümlülüğü kapatamadı. |

Motor her tür için 1–4 adet sıralı **onarım önerisi** yayar. Her
öneri şunları taşır:

- `snippet` — doğrudan eklenebilen kod parçacığı (IDE bunu bir kod
  eylemi olarak uygular).
- `rationale` — tek satırlık gerekçe.
- `applicability` — `machine_applicable` / `maybe_incorrect` /
  `has_placeholders` / `speculative`.
- `score` — `[0, 1]` aralığında olasılık puanı.
- `doc_link` — isteğe bağlı sembolik başvuru URI'si (atlanırsa `null`).

## Alt komut {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

`--field` tekrarlanabilir. Tür başına zorunlu alanlar baştan
doğrulanır ve hata iletisi eksik anahtarın adını bildirir.

### Tür başına alan şeması {#field-schema-per-kind}

| Tür | Zorunlu `--field` anahtarları |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side` (`unit` veya `counit` olmalıdır) |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### Örnekler {#examples}

```bash
$ verum proof-repair --kind apply-mismatch \
    --field lemma_name=add_comm \
    --field actual_conclusion="a + b == b + a" \
    --field goal="x + 0 == x"
Failure kind: apply-mismatch
Suggestions (2):

  1. [0.78 | has_placeholders] // `add_comm` concludes:  a + b == b + a
     ↪ applied lemma's conclusion does not unify with the current goal
  2. [0.35 | maybe_incorrect] apply auto;
     ↪ fall back to the auto tactic — automated proof search may discharge the goal automatically
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
```

```json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

:::note{title="Yer tutucu doc_link URI'leri"}
`DefaultRepairEngine` tarafından yayılan `doc_link` dizgeleri (örneğin
`https://docs.verum.lang/kernel/k-refine`), bu sitedeki canlı web URL'leri
değil, sembolik kural başvuru URI'leridir. Verum çekirdek kurallarının canlı
belgelendirmesi için
[Doğrulama → Güvenilir çekirdek](/tr/docs/verification/trusted-kernel)
sayfasına bakın.
:::

## Doğrulama sözleşmesi — `verum proof-repair` {#validation-contract}

| Kural | Hata iletisi |
|---|---|
| `--kind` bilinmiyor | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| Zorunlu `--field` eksik | `--kind X requires --field <key>=<value>` |
| `--field` hatalı biçimlendirilmiş (`=` yok) | `--field must be 'key=value', got '...'` |
| `--field` anahtarı boş | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` `plain`/`json` değil | `--format must be 'plain' or 'json'` |

## Sıralama sözleşmesi {#ranking-contract}

Öneriler azalan puana göre sıralanır; eşitlikler kaynak sırasıyla
bozulur. Her tür ≥ 1 öneri üretir; böylece IDE tüketicileri
hiçbir zaman boş bir liste görmez.

## Tür başına öneri kataloğu {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

Yüklemin kipli (modal) derinliği taşıyıcı türün derinliği + 1'in
kesinlikle altında olmadığında K-Refine, derinlik açısından sıkı
iyileştirmeyi reddeder. Onarım şunları sunar:

1. **Yüklem derinliğini azalt** (puan 0.85, `has_placeholders`) —
   ilkeli çözüm; yüklemi `dp(P) < dp(A) + 1` koşulunu sağlayacak
   biçimde yeniden düzenleyin.
2. **K-Refine-omega'yı etkinleştir** (puan 0.45, `speculative`) —
   sonlu derinlikli iyileştirme gerçekten fazla kısıtlayıcı olduğunda,
   `@require_extension(vfe_7)` aracılığıyla sıra sayılı (ordinal)
   derinlik kuralını isteyin.

### `positivity` {#positivity}

K-Pos, kesin pozitif olmayan özyinelemeyi reddeder (Berardi 1998
herhangi bir negatif oluşumdan `False` türetir).

1. **Özyinelemeli başvuruyu yeniden konumlandır** (puan 0.9,
   `has_placeholders`) — özyinelemeli türü kesin pozitif bir
   konuma taşıyın (her okun sağına, asla işlev türünde bir
   argümanın içine değil).
2. **Türü eş-endüktif (coinductive) olarak bildirin** (puan 0.35, `speculative`) —
   iyi temelli (well-founded) yerine üretken bir öz-başvuru
   istiyorsanız, endüktif bir bildirim yerine `coinductive` anahtar
   sözcüğünü (`type T is coinductive { ... };`) kullanın.

### `universe` {#universe}

K-Univ, kaynağın evreninin ≤ beklenen olmasını gerektirir.

1. **Açık evren yükseltmesi ekle** (puan 0.8) — evren düzeyini
   yükseltmek için `Lift<T>(_)` içine sarın veya türü ek açıklamayla
   belirtin.

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx yalnızca `Prop` türündeki çerçeve aksiyomu gövdelerini
kabul eder. Başka herhangi bir şey kullanıcıların keyfi
hesaplanabilir işlevler koyutlamasına izin verir.

1. **`Prop` değerli yüklem olarak yeniden düzenleyin** veya
2. Hesaplanabilir bir tanım istiyorsanız `axiom` bildirimi yerine
   **olağan bir tanımsal bağlama (`fn`, `const` veya `type`) kullanın**.
   (Not: `DefaultRepairEngine` tarafından yayılan ham yorum parçacığı
   kısa yol düzyazısı olarak `@def` kullanır; Verum'da `@def` özniteliği
   yoktur.)

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit, α ⊣ ε gidiş-dönüş özdeşliğini zorunlu kılar.

1. **Gidiş-dönüş özdeşliğini denetle** (puan 0.7) — ölçü (gauge)
   denkliğine kadar `alpha_of(epsilon(α)) ≡ α` (veya counit tarafındaki
   ikizini) doğrulayın.

### `type-mismatch` {#type-mismatch}

Çıkarılan tür ile beklenen tür farklıdır.

1. **Açık dönüştürme / zorlama (coercion) ekle** (puan 0.75) veya
   çevreleyen terimi düzeltin.

### `unbound-name` {#unbound-name}

Anılan tanımlayıcı geçerli kapsamda çözümlenmiyor.

1. **Bir `mount` ekle** (puan 0.8) — `mount <module>.{name};`.
2. Derecelendirilmiş yardımcı sav/taktik adayları için
   `verum proof-draft --theorem <T> --goal <G> --lemma <name:::signature>`
   komutunu kullanarak **`verum proof-draft` aracını sorgulayın** (puan 0.5,
   `speculative`) (not: `DefaultRepairEngine` tarafından yayılan ham yorum
   parçacığı geçerli bir CLI bayrağı olmayan yer tutucu bir
   `verum proof-draft --suggest` ipucu yazdırır; bkz.
   [Kanıt taslağı oluşturma](/tr/docs/tooling/proof-drafting)).

### `apply-mismatch` {#apply-mismatch}

Uygulanan yardımcı savın sonucu geçerli hedefle birleşmiyor (unify).

1. **Yardımcı savı açık argümanlarla örnekle** (puan 0.78,
   `has_placeholders`) — bkz. `apply X with [a, b]`.
2. **`apply auto;` yedeğine dön** (puan 0.35, `maybe_incorrect`) —
   portföy SMT araması hedefi otomatik olarak kapatabilir.

### `tactic-open` {#tactic-open}

Taktik hedefi kapatamadı; alternatifleri zincirleyin veya elle
kanıt adımına geçin.

1. **Daha sıkı strateji zincirle** (puan 0.55, `speculative`) —
   `apply <tactic> || apply auto || apply lia`.

## Tipik IDE entegrasyonu {#typical-ide-integration}

```bash
# Bir doğrulama çalıştırması çekirdek kuralı reddiyle başarısız olduğunda,
# IDE yapılandırılmış hata verileriyle komutu çağırır ve en üstteki
# önerileri kod eylemleri olarak işler.
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

Her öneri, IDE kod eylemi işlemesi için `snippet`, `rationale`,
`applicability` ve `score` alanlarının yanında bir `doc_link` alanı
(`null` veya sembolik bir kural başvuru URI'si) taşır.

## Özel onarım motorları oluşturma {#composing-custom-repair-engines}

Proje-yerel motorlar varsayılan kataloğun yanına takılır — LLM
onarım bağdaştırıcıları, MSFS derlem farkında bağdaştırıcılar,
proje-yerel kısayol katalogları. CLI yüzeyi aynı kalır;
birleştirilmiş öneriler puana göre yeniden sıralanır ve eşitlikler
kaynak sırasıyla bozulur.

## Çağrı kapsamı {#future-integration}

`verum proof-repair`, komut satırında `--kind` ve yapılandırılmış
`--field key=value` girdilerini açıkça kabul eder ve sıralı onarım
önerilerini düz metin veya sürümlendirilmiş JSON (`schema_version: 1`)
biçiminde yayar. IDE entegrasyonları ve otomasyon betikleri,
`verum verify` içinde otomatik satır içi yansıtma yerine, derleyici
veya doğrulama tanılarından çıkarılan hata meta verilerini kullanarak
komutu doğrudan çağırır.

## Çapraz başvurular {#cross-references}

- **[Doğrulama → karşı örnekler](/tr/docs/verification/counterexamples)**
  — SMT SAT döndürdüğünde model hata ayrıntısıdır; bu onarım
  motoru ise *yapıcı* tamamlayıcıdır.
- **[Taktik kataloğu](/tr/docs/tooling/tactic-catalogue)** — birçok
  onarım parçacığı bir taktik çağrısına (`apply auto;`, `mount X;`)
  atıfta bulunur; taktik biçimleri için gerçek kaynağı bu katalogdur.
- **[Başvuru → sözlük](/tr/docs/reference/glossary)** — hata kodu
  açıklamalarına çapraz bağlantı.
