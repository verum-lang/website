---
sidebar_position: 8
title: "Stratum — warstwa dopuszczalności logicznej"
description: "Prymityw MsfsStratum: profil dopuszczalności logicznej coga (LFnd / LCls / LClsTop / LAbs — konstruktywny / klasyczny / klasyczny+refleksja / absolutny). LAbs jest bezwarunkowo niedopuszczalna na mocy AFN-T α (AP-011)."
slug: "/pl/docs/architecture-types/primitives/stratum"
locale: "pl"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum — warstwa dopuszczalności logicznej {#stratum-logical-admissibility-stratum}

**Warstwa (stratum)** w ATS-V to **profil dopuszczalności logicznej** coga:
jakich zasad rozumowania wolno używać w jego treści oraz jak komponuje się
on w kracie warstw. Prymityw stratum odpowiada na pytanie: *„jak duże
zobowiązanie logiczne niesie ten cog?”*

:::info{title="Zapożyczenie nazewnictwa — to nie jest stratyfikacja MSFS przestrzeni 𝔐"}
Nazwy wariantów `LFnd` / `LCls` / `LClsTop` / `LAbs` są zapożyczone z
MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)),
jednak warstwa w ATS-V mierzy **coś innego**. W samym MSFS warstwy klasyfikują
obiekty przestrzeni moduli `𝔐` **według roli** — `L_Fnd` = bogate fundamenty
(R1)–(R5), `L_Cls` = *klasyfikatory* (M1)–(M5) (metaramy takie jak
∞-kosmosy czy Fundamenty Uniwalentne, a nie „systemy klasyczne”), `L_Cls^⊤` =
klasyfikatory maksymalne — podczas gdy warstwa w ATS-V stopniuje *zobowiązanie
rozumowania* coga: konstruktywne → klasyczne → klasyczne + refleksja →
absolutne. Obie drabiny stykają się wyłącznie na szczycie: `LAbs` jest tu
niedopuszczalna właśnie *dlatego*, że AFN-T dowodzi tam `L_Abs = ∅`. Aby
zobaczyć wierną pracy naukowej współrzędną MSFS twierdzenia, zobacz
[Współrzędna MSFS](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Cztery warstwy w kolejności rosnącego zobowiązania logicznego:

| Warstwa | Znacznik (`stratum_tag`) | Odczyt | Dopuszczalność (`stratum_is_admissible`) |
|---------|--------------------------|--------|------------------------------------------|
| **`LFnd`** | `"l_fnd"` | Poziom fundamentalny — konstruktywna treść bazowa | `true` (domyślna) |
| **`LCls`** | `"l_cls"` | Poziom klasyczny — klasyczne zasady rozumowania | `true` |
| **`LClsTop`** | `"l_cls_top"` | Poziom klasyczny szczytowy — rozumowanie klasyczne z refleksją najwyższego rzędu | `true` |
| **`LAbs`** | `"l_abs"` | Poziom absolutny — kwantyfikacja absolutna / refleksyjna | `false` — **bezwarunkowo niedopuszczalna** na mocy AFN-T α (Twierdzenie MSFS 5.1) |

## 1. Po co stratyfikacja? {#1-why-a-stratification}

Dyscyplina MSFS rozwiązuje fundamentalny problem w podstawach formalnych:
wraz ze wspinaniem się po sile dowodowej zyskuje się silniejsze zasady
rozumowania, ale także silniejsze zobowiązania metateoretyczne. Jawna
stratyfikacja utrzymuje silną treść *adresowalną*, jednocześnie zapobiegając
sytuacji, w której nieograniczone twierdzenie sięga niemożliwej granicy
absolutnej.

Typ `MsfsStratum` w Verum czyni tę stratyfikację pierwszoklasową. Warstwa
coga jest deklarowana w `@arch_module(stratum: ...)` oraz egzekwowana przez
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
oraz niezmiennik korpusu [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

## 2. Cztery warstwy w szczegółach {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — poziom fundamentalny {#2-1-lfnd-foundational}

Poziom bazowy. Treść na tym poziomie:

- Stosuje rozumowanie konstruktywne bez aksjomatów klasycznych (LEM, AC).
- Jest dopuszczalna w ramach każdego profilu `Foundation`.

Jest to domyślna warstwa w `shape_default_for_unannotated()`. Większość
cogów aplikacyjnych i biblioteki standardowej pozostaje na poziomie `LFnd`.

### 2.2 `LCls` — poziom klasyczny {#2-2-lcls-classical}

Poziom klasyczny. Treść na tym poziomie:

- Może korzystać z zasad klasycznych (takich jak LEM lub AC).
- Naturalnie łączy się z fundamentami klasycznymi (`ZfcTwoInacc`, `Cic`).
- W ramach fundamentów czysto konstruktywnych (`Hott`, `Cubical`) założenia
  klasyczne powinny być izolowane jako jawne warunki lub mostki.

### 2.3 `LClsTop` — poziom klasyczny z refleksją najwyższego rzędu {#2-3-lclstop-classical-with-top-level-reflection}

Poziom klasyczny szczytowy dodaje refleksję najwyższego rzędu — rozumowanie
nad zasadami refleksji na szczycie dopuszczalnej drabiny:

- Łączy zasady klasyczne z rozstrzygnięciem w wieży refleksji
  (zob. [wieża refleksji](../../verification/reflection-tower.md)).
- Jest najwyższą dopuszczalną warstwą w ATS-V (`stratum_is_admissible(LClsTop) == true`).

### 2.4 `LAbs` — poziom absolutny {#2-4-labs-absolute}

Poziom absolutny reprezentuje nieograniczoną kwantyfikację absolutną, o
której AFN-T α (Twierdzenie MSFS 5.1) dowodzi, że jest jednostajnie pusta
(`L_Abs = ∅`):

- `stratum_is_admissible(MsfsStratum.LAbs)` zwraca `false` bezwarunkowo
  (utrwalone przez `stratum_l_abs_unique_inadmissible()` w
  `core.architecture.types` oraz `msfs_stratum_l_abs_is_inadmissible` w
  `verum_kernel::arch`).
- Zadeklarowanie `stratum: MsfsStratum.LAbs` bezwarunkowo kończy się błędem
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  na poziomie dotkliwości `Error` oraz narusza niezmiennik korpusu
  [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

Wariant ten istnieje w `MsfsStratum` właśnie po to, aby próba ogłoszenia
granicy absolutnej była reprezentowalna, parsowalna i deterministycznie
odrzucana przez kontroler zamiast po cichu ignorowana.

## 3. Kontrola dopuszczalności warstwy {#3-the-stratum-admissibility-check}

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
(`verum_kernel::arch_anti_pattern::check_stratum_admissible`) wyzwala się z
dotkliwością `Error`, ilekroć cog deklaruje `stratum: MsfsStratum.LAbs`:

```verum
// ERROR: triggers ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

Podsumowanie diagnostyki:

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

Naprawa polega zawsze na wybraniu dopuszczalnej warstwy ze zbioru
`{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` odpowiadającej
rzeczywistej dyscyplinie rozumowania coga.

## 4. Dlaczego `LAbs` nie ma obejścia — funkcje pomocnicze i kompozycja {#4-why-labs-has-no-override-helpers-and-composition}

W przeciwieństwie do wywołań międzypoziomowych (`@bridge_tier`) czy szwów
międzyfundamentowych (`@framework(bridge_corpus, ...)`), `MsfsStratum.LAbs`
nie dopuszcza **żadnego** atrybutu obejścia ani certyfikatu będącego furtką
ewakuacyjną: AFN-T α dowodzi, że warstwa ta jest pusta, więc zarówno
sprawdzanie pojedynczego coga (`AP-011`), jak i sprawdzanie całego korpusu
(`CorpusInvariant.NoLAbsClaim`) odrzucają ją bezwarunkowo.

Podczas kompozycji parami `compose(A, B)` w
`verum_kernel::arch_composition`:

- Jeśli `A.stratum` albo `B.stratum` to `LAbs`, kompozycja zostaje
  odrzucona błędem `AP-011 AbsoluteBoundaryAttempt`.
- W przeciwnym razie skomponowany kształt przyjmuje **kres dolny** (`min`) na
  dopuszczalnym łańcuchu `LFnd < LCls < LClsTop`: na przykład kompozycja coga
  `LFnd` z cogiem `LCls` daje `LFnd`.

Czysto danowe funkcje pomocnicze w `core.architecture.types` (odzwierciedlone
w `verum_kernel::arch::MsfsStratum`):

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`, `"l_cls"`,
  `"l_cls_top"`, `"l_abs"`.
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `false` dla `LAbs`,
  `true` dla `LFnd`, `LCls`, `LClsTop`.
- `stratum_l_abs_unique_inadmissible() -> Bool` — przypięcie poprawności
  stwierdzające, że `LAbs` jest jedynym niedopuszczalnym wariantem.

## 5. Audyty współrzędnej MSFS i spójności fundamentu {#5-the-msfs-coordinate-and-foundation-alignment-audits}

Deklaracja `(Foundation, MsfsStratum)` na poziomie pojedynczego coga w ATS-V
współpracuje z mechanizmem współrzędnych MSFS na poziomie twierdzeń w Verum:

- **`verum audit --arch-corpus`** przechodzi każdy opatrzony adnotacją cog,
  raportuje jego znaczniki `foundation` oraz `stratum` i uruchamia podpięte
  w korpusie kontrole antywzorców — w tym
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  (niedopuszczalne `LAbs`) oraz
  [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) /
  [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
  (niezgodności fundamentów między cogami). Kontrola zgodności fundamentu
  ciała z deklaracją
  [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
  działa w kompilatorowej fazie `phase_ats_v` (należy zauważyć, że
  `verum audit --arch-corpus` pozostawia `foreign_foundation_constructs`
  puste).
- **`verum audit --coord`**, **`--coord-consistency`** oraz
  **`--no-coord`** wyliczają i walidują współrzędną MSFS na poziomie
  twierdzenia `(Framework, ν, τ)` nad termami dowodowymi (zob.
  [Współrzędna MSFS](../../verification/msfs-coord.md)).

Zalecana dyscyplina parowania `(Foundation, Stratum)`:

| Fundament | Warstwa | Typowy cykl życia |
|-----------|---------|-------------------|
| `ZfcTwoInacc` | `LFnd` | Dowolny dopuszczalny status (`Definition`, `Conditional`, `Postulate`, `Theorem` z domknięciem CVE) |
| `ZfcTwoInacc` | `LCls` | `Definition` / `Conditional` / `Theorem` z jawnymi założeniami klasycznymi |
| `ZfcTwoInacc` | `LClsTop` | `Postulate` / `Conditional` przy rozstrzygnięciu w wieży refleksji |
| `Hott` / `Cubical` | `LFnd` | Konstruktywna treść uniwalentna/kubiczna |
| Dowolny | `LAbs` | **Zabronione** (`AP-011` oraz `CorpusInvariant.NoLAbsClaim`) |

## 6. Warstwa a antywzorzec mieszania rejestrów {#6-stratum-and-the-register-mixing-pattern}

Warstwa (`MsfsStratum`) oraz
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) to
odrębne, uzupełniające się kontrole:

- **`MsfsStratum`** stopniuje *zobowiązanie rozumowania logicznego* coga
  (`LFnd` / `LCls` / `LClsTop` / zabronione `LAbs`), egzekwowane przez
  `AP-011` oraz `CorpusInvariant.NoLAbsClaim`.
- **`AP-006 RegisterMixing`** egzekwuje antyfilozoficzny zakaz rejestrów
  CVE L6 (`verum_kernel::arch_anti_pattern::check_register_mixing`):
  twierdzenia formalne nie mogą cytować zabronionych rejestrów epistemicznych
  (`ForbiddenRegisterKind`: `AuthoritativeAppeal`, `Phenomenological`,
  `Traditional`, `Interpretive`, `OntologicalDeclaration`) jako uzasadnień
  nośnych, niezależnie od tego, jaką dopuszczalną warstwę zajmuje cog.

Nawet na poziomach `LCls` lub `LClsTop` uzasadnienia nośne muszą pozostać
strukturalne, wykazane w jądrze lub formalnie cytowane za pomocą
`@framework(...)`.

## 7. Domyślne zachowanie warstwy {#7-default-stratum-behaviour}

Cogi bez jawnego pola `stratum:` przyjmują domyślnie `MsfsStratum.LFnd`
poprzez `shape_default_for_unannotated()`. Jest to najbardziej konserwatywny
dopuszczalny poziom — cogi domyślnie pozostają konstruktywne i w razie
potrzeby jawnie wybierają `LCls` lub `LClsTop`.

## 8. Przykład praktyczny — projekt wielowarstwowy {#8-worked-example-multi-stratum-project}

```verum
// LFnd-stratum: production code, constructive base
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// LCls-stratum: classical content used in classical theorems
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// LClsTop-stratum: classical with top-level reflection
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

Audyt korpusu przechodzi każdy opatrzony adnotacją cog i wypisuje jego
fundament, warstwę, montowania (`Mounts`) oraz liczbę naruszeń:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

Jeden wiersz na cog, z kolumną `Stratum` pokazującą kanoniczny znacznik
(`l_fnd`, `l_cls`, `l_cls_top`). Przekaż `--format json`, aby programowo
inspekcjonować lub agregować pole `stratum` z pliku
`target/audit-reports/arch-corpus.json`.

Utrzymywanie większości cogów na poziomie `LFnd` stanowi zdrową wartość
bazową; przejście na `LCls` lub `LClsTop` powinno być świadome i jawne.

## 9. Odsyłacze {#9-cross-references}

- [Prymityw Foundation](./foundation.md) — profil metateoretyczny parowany
  ze Stratum.
- [Prymityw Lifecycle](./lifecycle.md) — taksonomia 7 symboli CVE.
- [Prymityw Composition](./composition.md) — semantyka kresu dolnego na
  `LFnd < LCls < LClsTop`.
- [Prymityw Corpus](./corpus.md) — `CorpusInvariant.NoLAbsClaim`.
- [Antywzorzec AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —
  cytowania zabronionych rejestrów epistemicznych CVE L6.
- [Antywzorzec AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —
  kanoniczna kontrola dopuszczalności warstwy (`stratum ≠ LAbs`).
- [Antywzorzec AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —
  zgodność fundamentu ciała z zadeklarowanym fundamentem.
- [Weryfikacja → współrzędna MSFS](../../verification/msfs-coord.md)
  — mechanizm współrzędnych MSFS `(Framework, ν, τ)` na poziomie twierdzeń.
- [Weryfikacja → wieża refleksji](../../verification/reflection-tower.md)
  — diagnostyki wieży refleksji.
