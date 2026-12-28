---
sidebar_position: 7
title: "Tier — miejsce wykonania"
description: "Prymityw Tier: gdzie wykonywany jest kod coga (Interp, Aot, Gpu, Check, MultiTier). Niezgodności poziomów bez jawnych mostków wyzwalają AP-004."
slug: "/pl/docs/architecture-types/primitives/tier"
locale: "pl"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "9feb6f6d317f5531"
---

# Tier — miejsce wykonania {#tier-execution-placement}

**Poziom (tier)** w ATS-V określa miejsce wykonania kodu coga: gdzie
środowisko uruchomieniowe faktycznie wykonuje kod bajtowy? Model wykonania
języka Verum obejmuje wiele poziomów, które współdzielą kod bajtowy VBC
jako kanoniczną reprezentację pośrednią (IR), różniąc się kompilacją i
dyspozycją:

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

Pięć wariantów:

- **Interp** — interpreter Poziomu 0. Natychmiastowe uruchomienie, bez kompilacji.
- **Aot** — natywne binarium Poziomu 1 kompilowane z wyprzedzeniem (AOT) przez LLVM.
- **Gpu** — kompilacja ukierunkowana na GPU za pośrednictwem backendu obniżania na GPU.
- **Check** — wyłącznie kontrola typów i analiza statyczna; bez emitowania kodu wykonywalnego.
- **MultiTier(...)** — kod celujący jednocześnie w wiele wymienionych poziomów.

Cog deklaruje swój poziom poprzez `@arch_module(at_tier: Tier.Aot)`.
Niezgodne kompozycje poziomów oraz wywołania międzypoziomowe wyzwalają
[`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004).

:::note{title="Spójność między obiema stronami"}
Wariant służący wyłącznie do sprawdzania ma pisownię `Tier.Check` zarówno
w `core.architecture.types.Tier`, jak i w `verum_kernel::arch::Tier::Check`,
a parsowany jest przez `verum_kernel::arch_parse::parse_tier`. Każda nierozpoznana nazwa
wariantu kończy parsowanie błędem `ArchParseError.UnknownVariant`. Zobacz
[test przypięcia obu stron](../cross-side-pin.md), aby poznać dyscyplinę
utrzymywania spójności.
:::

## 1. Krajobraz poziomów wykonania {#1-the-execution-tier-landscape}

Ścieżki wykonania języka Verum współdzielą kod bajtowy VBC jako kanoniczną
reprezentację pośrednią:

```text
   .vr source
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     VBC bytecode (canonical IR)
        ↓
   ┌────┴────┬─────────┬──────────┐
   │         │         │          │
   ▼         ▼         ▼          ▼
 Interp    Aot       Gpu        Check
 (tier 0)  (tier 1)  (GPU)      (no exec)
```

Reprezentacja kodu bajtowego jest wspólna, podczas gdy dyspozycja,
opóźnienie rozruchu oraz charakterystyka wykonania różnią się w zależności
od backendu. Zobacz
[Poziomy i profile wykonania](../../architecture/runtime-tiers.md), aby
poznać aktualne granice wykonania backendów oraz znane rozbieżności między
interpreterem a AOT.

## 2. `Tier.Interp` — interpreter {#2-tier-interp-the-interpreter}

Interpreter Poziomu 0 wykonuje kod bajtowy VBC bezpośrednio:

- **Rozruch:** natychmiastowy, bez etapu kompilacji LLVM.
- **Szybkość w stanie ustalonym:** przepustowość interpretera, odpowiednia
  do pracy interaktywnej.
- **Zastosowania:** iteracje rozwojowe, REPL, skrypty oraz szybkie pętle
  informacji zwrotnej.

Cogi zadeklarowane jako `Tier.Interp` komunikują wykonanie interpretowane
jako swoje miejsce wykonania.

## 3. `Tier.Aot` — kompilator AOT {#3-tier-aot-the-aot-compiler}

Ścieżka Poziomu 1 obniża kod bajtowy VBC do LLVM IR i emituje natywne
binarium:

- **Rozruch:** kompilacja LLVM z wyprzedzeniem (AOT), amortyzowana przez
  budowanie przyrostowe.
- **Szybkość w stanie ustalonym:** cel parytetu z natywnym C (poprzeczka 1×).
- **Zastosowania:** produkcyjne binaria, długotrwałe usługi oraz kod wrażliwy
  na wydajność.

Cogi bez adnotacji przyjmują domyślnie
`Tier.MultiTier([Tier.Interp, Tier.Aot])` (zgodnie z
`shape_default_for_unannotated()`), podczas gdy moduły produkcyjne, które
nigdy nie mogą spaść do wykonania interpretowanego, jawnie przypinają
`Tier.Aot`. Środowisko uruchomieniowe AOT musi przestrzegać
[kontraktu bez libc](/pl/docs/architecture/no-libc-architecture):
bezpośrednie wywołania systemowe w systemach Linux/FreeBSD, `libSystem` w
macOS, `kernel32`/`ntdll` w Windows oraz mechanizmy bare-metal na platformach
wbudowanych. Samo wybranie `Tier.Aot` nie dowodzi jeszcze zgodności:
pozostają luki w środowisku uruchomieniowym i konsolidatorze, a wynikowy
artefakt wymaga inspekcji.

## 4. `Tier.Gpu` — obniżanie na GPU {#4-tier-gpu-gpu-lowering}

Poziom GPU oznacza kompilację i wykonanie ukierunkowane na GPU:

- **Rozruch:** czas kompilacji backendu GPU.
- **Stan ustalony:** równoległe, zwektoryzowane wykonanie natywne dla GPU.
- **Zastosowania:** operacje tensorowe, symulacje równoległe oraz obciążenia
  równoległe na poziomie danych.

Poziom GPU obsługuje podzbiór operacji VBC. W interpreterze Poziomu 0
`GpuSubOpcode::Launch` i `GpuSubOpcode::LaunchCooperative` działają jako
zaślepki zapasowe na CPU zwracające `0`, `GpuSubOpcode::LaunchMultiDevice`
uruchamia symulator wątków CPU, a nieznane podkody GPU zwracają
`NotImplemented`; natywne obciążenia GPU kompiluje się przez ścieżkę
backendu AOT/GPU (`verum run --aot --gpu` lub `verum build`).

## 5. `Tier.Check` — wyłącznie interpretacja abstrakcyjna {#5-tier-check-abstract-interpretation-only}

Poziom Check sprawdza cog statycznie bez emitowania kodu wykonywalnego.
Używany jest do:

- Cogów specyfikacyjnych, których rolą jest dokumentowanie interfejsu lub
  teorii.
- Cogów zaślepek oczekujących na implementację czasu wykonania.
- Rusztowań weryfikacji statycznej, które nigdy nie działają w czasie
  wykonania.

Cog `Tier.Check` jest dopuszczalny w czasie sprawdzania i audytu, ale nie
wytwarza artefaktu czasu wykonania. Ponieważ
`tier_compatible_with(Tier.Check, other)` zwraca `false` dla każdego
poziomu wykonywalnego (`Interp`, `Aot`, `Gpu`), komponowanie coga
`Tier.Check` z cogiem wykonywalnym wyzwala `AP-004`.

## 6. `Tier.MultiTier([...])` — cele wielopoziomowe {#6-tier-multitier-multi-tier-targets}

Cog, który zasadnie celuje w wiele poziomów — na przykład biblioteka
matematyczna używana zarówno na Poziomie 0 (do ewaluacji w REPL), jak i na
Poziomie 1 (w produkcji) — deklaruje `Tier.MultiTier([Tier.Interp, Tier.Aot])`.

W ramach `tier_compatible_with` (oraz jądrowego
`verum_kernel::arch::Tier::compatible_with`) cog `MultiTier` komponuje się bezpośrednio z dowolnym cogiem, którego poziom
znajduje się na jego liście dozwolonych poziomów, bez wyzwalania `AP-004`.
Gdy dwa kształty `MultiTier` komponują się w ramach `A ⊗ B`, ich listy
dozwolonych poziomów ulegają przecięciu.

## 7. Kontrola mieszania poziomów {#7-the-tier-mixing-check}

`AP-004 TierMixing` (`ATS-V-AP-004`) wyzwala się, gdy cog na poziomie `T1`
zależy od coga na niezgodnym poziomie `T2` lub się z nim komponuje (to
znaczy `!tier_compatible_with(T1, T2)`):

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // triggers AP-004 when repl_helpers is Tier.Interp
}
```

Gdy wyzwoli się `AP-004`, rozwiąż niezgodność poprzez:

1. Usunięcie zależności międzypoziomowej (kod produkcyjny nie powinien
   zależeć od funkcji pomocniczych przeznaczonych wyłącznie dla interpretera).
2. Awansowanie wywoływanego coga do `Tier.MultiTier([Tier.Interp, Tier.Aot])`,
   gdy oba poziomy są rzeczywiście obsługiwane.
3. Udokumentowanie jawnej granicy mostka za pomocą `@bridge_tier(...)`
   (zob. §8 poniżej dotyczący obecnego podpięcia w kompilatorze).

## 8. Atrybut `@bridge_tier(...)` {#8-the-bridgetier-attribute}

Gdy granica międzypoziomowa jest zamierzona, Verum rozpoznaje typowany
atrybut `@bridge_tier(from: ..., to: ...)`:

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

Parser atrybutów (`verum_kernel::arch_parse::parse_bridge_tier`) waliduje
oba wymagane argumenty nazwane (`from` oraz `to`) względem typu `Tier` i
wytwarza wartość `verum_kernel::arch::BridgeTier` (obecnie sprawdzaną w
testach jednostkowych jądra, bez wywołujących jeszcze w kompilatorze ani
CLI).

:::caution{title="Obecne ograniczenie"}
`parse_bridge_tier` nie jest jeszcze podpięty do kompilatora ani
sterownika CLI, kompilator nie syntetyzuje automatycznie w miejscu
wywołania kodu przejścia w czasie wykonania z AOT do interpretera, a
`check_tier_mixing` sprawdza `verum_kernel::arch::Tier::compatible_with`
dla zadeklarowanych kształtów modułów oraz rozwiązanych poziomów
równorzędnych `callee_tiers` bez uwzględniania `@bridge_tier(...)`. Dla
kodu współdzielonego między kompilacjami interpretera a natywnymi zaleca
się `Tier.MultiTier([Tier.Interp, Tier.Aot])`.
:::

## 9. Interakcja Tier i cyklu życia CVE {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` nie emituje kodu wykonywalnego, natomiast
`Lifecycle.Theorem(...)` zobowiązuje się do pełnego domknięcia CVE+ na
wszystkich trzech osiach — Konstruktywnej (`C`), Weryfikowalnej (`V`) oraz
Wykonywalnej (`E`).

Dwie niezależne kontrole egzekwują tę granicę:

- **`AP-004 TierMixing`:** `Tier.Check` jest niezgodny z `Tier.Interp`,
  `Tier.Aot` oraz `Tier.Gpu`, co zapobiega cichemu przedostaniu się modułu
  specyfikacyjnego typu wyłącznie-sprawdzanie do kompozycji wykonywalnej.
- **`AP-010 CveIncomplete` (`check_theorem_cve_required_v`):** każdy cog
  deklarujący `Lifecycle.Theorem(...)` musi dostarczyć wszystkie trzy osie
  CVE (`constructive`, `verifiable_strategy` oraz `executable`), niezależnie
  od flagi `strict`.

Moduł specyfikacyjny typu wyłącznie-sprawdzanie bez artefaktu wykonywalnego
używa zatem `Lifecycle.Definition` lub `Lifecycle.Postulate(...)`:

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Ortogonalność Tier i Foundation {#10-tier-and-foundation-orthogonality}

Tier oraz [Foundation](./foundation.md) są ortogonalne — każda kombinacja
jest dopuszczalna:

| Fundament | Poziom | Typowe zastosowanie |
|-----------|--------|---------------------|
| ZfcTwoInacc | Aot | Kod produkcyjny |
| ZfcTwoInacc | Interp | Skrypty rozwojowe |
| Hott | Check | Badania wyłącznie twierdzeniowe |
| Cic | Aot | Zweryfikowany kod produkcyjny |
| Cubical | Interp | REPL ewaluatora kubicznego |

Tabele zgodności dla Foundation i Tier są niezależne. Cog o profilu
`(Foundation.Hott, Tier.Aot)` podlega ograniczeniom ekstrakcji AOT właściwym
dla HoTT (fragment konstruktywny wspiera ekstrakcję). Kontrakt bez libc
generowanego środowiska uruchomieniowego AOT jest dodatkowym wymaganiem
implementacyjnym i artefaktowym; samo sprawdzenie typów nie dowodzi, że
skonsolidowane wyjście go spełnia.

## 11. Odsyłacze {#11-cross-references}

- [Prymityw Stratum](./stratum.md) — warstwa dopuszczalności logicznej
  wymuszana przez `AP-011 AbsoluteBoundaryAttempt` (oraz
  `CorpusInvariant.NoLAbsClaim`).
- [Prymityw Lifecycle](./lifecycle.md) — taksonomia 7 symboli CVE
  współdziałająca z Tier.
- [Prymityw Foundation](./foundation.md) — profil metateoretyczny
  ortogonalny do Tier.
- [Antywzorzec AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Architektura → poziomy wykonania](../../architecture/runtime-tiers.md)
  — szczegóły implementacyjne każdego poziomu.
- [Architektura → kod bajtowy VBC](../../architecture/vbc-bytecode.md)
  — współdzielona reprezentacja pośrednia (IR).
