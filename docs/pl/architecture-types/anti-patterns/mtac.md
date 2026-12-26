---
sidebar_position: 5
title: "Antywzorce modalno-czasowe (AP-027 .. AP-032)"
description: "Pasmo MTAC: niespójność czasowa, kruchość kontrfaktyczna, brakujący funktor sprzężony, naruszenie własności uniwersalnej, widmowa ewolucja, refaktoryzacja nierównoważna w sensie Yonedy."
slug: "/pl/docs/architecture-types/anti-patterns/mtac"
locale: "pl"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# Antywzorce modalno-czasowe (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

Pasmo 3 obejmuje defekty architektoniczne w **modalno-czasowym
rachunku architektonicznym** (według specyfikacji §20–§23). Wzorce z tego
pasma wymagają dodatkowych danych wejściowych poza samym kształtem `Shape`
komponentu `cog` — w szczególności pól struktury [`DiagnosticContext`](../../reference/glossary):
`temporal_samples`, `counterfactual_pairs`, `refactorings_without_adjoint`,
`claimed_universal_property` / `uniqueness_witness`, `declared_evolutions`
oraz `yoneda_observer_diff`.

Wzorce te uruchamiają się zatem w fazie **bundle**, gdy bramka audytu ma
dostęp do całego projektu wraz z próbkami modalno-czasowymi dostarczanymi
przez uprząż audytową.

Ta strona parafrazuje predykat każdego wpisu z pliku
`crates/verum_kernel/src/arch_anti_pattern.rs`. Ogólną strukturę katalogu
opisuje [Przegląd antywzorców](./overview.md). Same prymitywy MTAC
przedstawia [strona architektury MTAC](../mtac.md).

---

## AP-027 — TemporalInconsistency {#ap-027}

**Ważność:** błąd · **Faza:** bundle · **Pasmo:** mtac

**Predykat.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. W każdej parze próbkowanych
punktów czasowych (gdy dostarczono co najmniej dwie próbki) fundament
komponentu `cog` musi pozostać stabilny.

**Dlaczego to ma znaczenie.** Niezmiennik MTAC `Always(Φ)` wymaga, aby
`Φ` zachodziło w każdym przyszłym punkcie czasowym. Stabilność fundamentu
jest kanonicznym przykładem takiego niezmiennika w architekturze: komponent
`cog`, który w chwili `t₀` używa HoTT, a w chwili `t₁` Cubical, ma dwa
różne fundamenty metateoretyczne, a każde twierdzenie cytowane ponad
granicą czasową traci swoją siłę metateoretyczną.

**Diagnostyka.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Naprawa.** Wyrównaj fundament wzdłuż całej trajektorii (utrzymaj jeden
fundament we wszystkich próbkach czasowych) albo zadeklaruj jawny mostek
fundamentów poprzez `@arch_corpus(foundation_bridges: [...])` lub
`@framework(bridge_corpus, ...)`.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Ważność:** ostrzeżenie · **Faza:** bundle · **Pasmo:** mtac

**Predykat.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
!pair.stability_invariants.is_empty()`. Każda zadeklarowana para decyzji
kontrfaktycznych musi wskazywać co najmniej jeden niezmiennik stabilności
ewaluowany dla decyzji bazowej oraz alternatywnej.

**Dlaczego to ma znaczenie.** Kruchość kontrfaktyczna jest architektonicznym
odpowiednikiem twierdzenia o stabilności na podstawie braku dowodów:
zamiana decyzji z pustą listą `stability_invariants` nie orzeka niczego
o tym, co przetrwa po wybraniu decyzji alternatywnej.

**Naprawa.** Wypełnij `stability_invariants` w każdej strukturze
`CounterfactualPair` (na przykład `[ArchProposition.PublicApiUnchanged,
ArchProposition.FoundationStable]`) i zweryfikuj za pomocą ewaluatora
kontrfaktycznego, że każdy z wymienionych niezmienników zachodzi dla
obu decyzji.

---

## AP-029 — MissedAdjoint {#ap-029}

**Ważność:** ostrzeżenie · **Faza:** bundle · **Pasmo:** mtac

**Predykat.** `DiagnosticContext.refactorings_without_adjoint.is_empty()`.
Każda zadeklarowana refaktoryzacja musi mieć zadeklarowaną odwrotną parę
sprzężoną (poprzez `AdjunctionWitness` w [`core.architecture.mtac`](../mtac.md)).

**Dlaczego to ma znaczenie.** Refaktoryzacje są funktorami `F: Old → New`.
Refaktoryzacji bez prawego funktora sprzężonego `G: New → Old` nie da się
cofnąć — architektura traci opcjonalność. Każda kanoniczna refaktoryzacja
(`Inline ⊣ Extract`, `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
`Strengthen ⊣ Weaken`) tworzy parę sprzężoną; deklaracja tylko jednej
połowy narusza dyscyplinę odwracalności.

**Naprawa.** Sparuj każdą refaktoryzację z jej odpowiednikiem sprzężonym w
[`AdjunctionWitness`](../adjunctions) (`forward_name`, `backward_name`,
`preserved` oraz `gained`) albo jawnie oznacz ewolucję jako nieodwracalną
(`Reversibility.Irreversible`).

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Ważność:** błąd · **Faza:** bundle · **Pasmo:** mtac

**Predykat.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. Każda deklarowana
jedyność własności uniwersalnej musi posiadać świadka.

**Dlaczego to ma znaczenie.** Twierdzenia o własności uniwersalnej („to
jest jedyny komponent `cog` spełniający X”) są silniejsze od twierdzeń
egzystencjalnych; bez świadka jedyności komponent `cog` nie może pełnić
roli modelu kanonicznego w sensie Yonedy.

**Naprawa.** Dostarcz `uniqueness_witness` obok deklaracji własności
uniwersalnej albo osłab twierdzenie do egzystencjalnego.

---

## AP-031 — PhantomEvolution {#ap-031}

**Ważność:** ostrzeżenie · **Faza:** bundle · **Pasmo:** mtac

**Predykat.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
!e.trigger.is_empty() ∧ e.trigger != "never"`. Każda zadeklarowana
ścieżka ewolucji musi posiadać konkretny, spełnialny wyzwalacz, a nie
pusty ciąg znaków lub `"never"`.

**Dlaczego to ma znaczenie.** Widmowa ewolucja to ścieżka ewolucji,
którą architektura *deklaruje* z wyzwalaczem, który nigdy nie może się
uruchomić. Wprowadza ona recenzentów i zautomatyzowane narzędzia w błąd,
sugerując istnienie ścieżki aktualizacji w sytuacji, gdy system nigdy nie
osiągnie warunku wyzwalającego.

**Naprawa.** Podaj konkretny warunek wyzwalający we wpisie `ArchEvolution`
albo usuń deklarację ewolucji.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Ważność:** błąd · **Faza:** bundle · **Pasmo:** mtac

**Predykat.** `forall (observer, equivalent) ∈
DiagnosticContext.yoneda_observer_diff. equivalent == true`, oraz (w ramach
sprawdzenia domknięcia AT-3 `check_yoneda_canonical_roster_complete_v`)
każdy werdykt zadeklarowany jako `equivalent: true` w `yoneda_verdicts_claimed`
musi obejmować wszystkich pięciu kanonicznych obserwatorów (`EndUser`,
`PeerCog`, `Stakeholder`, `Auditor`, `Adversary`).

**Dlaczego to ma znaczenie.** Zgodnie z architektoniczną zasadą Yonedy dwie
architektury są równoważne w sensie Yonedy wtedy i tylko wtedy, gdy
rzuty dla każdego kanonicznego obserwatora są zgodne (zob.
[`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda)). Refaktoryzacja
deklarowana jako równoważna w sensie Yonedy przy jednoczesnej zmianie rzutu
dla któregokolwiek obserwatora — lub pominięciu kanonicznych obserwatorów w
sprawdzeniu — stanowi niepoprawne roszczenie równoważności.

**Naprawa.** Zaktualizuj refaktoryzację tak, aby zgadzała się dla wszystkich
pięciu kanonicznych obserwatorów (`observer_full_canonical_roster()`), albo
obniż deklarację do słabszej relacji strukturalnej i powiadom dotkniętych
obserwatorów.

---

## Zobacz też {#see-also}

- [Przegląd katalogu antywzorców](./overview.md) — strona indeksowa z pełną
  tabelą 46 wpisów oraz pasmem uczciwości dowodowej (AP-041..AP-046).
- [Rdzeń uprawnień i kompozycji (AP-001..AP-010)](./classical.md)
- [Ontologia granic / cyklu życia / uprawnień + higiena artykulacji CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Strona architektury MTAC](../mtac.md) — prymitywy modalno-czasowe
  rozszerzane przez to pasmo.
- [Sprzężenia](../adjunctions.md) — formalne zaplecze dla
  AP-029 `MissedAdjoint`.
- [Rozumowanie kontrfaktyczne](../counterfactual.md) — formalne zaplecze dla
  AP-028 `CounterfactualBrittleness`.
