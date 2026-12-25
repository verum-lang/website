---
sidebar_position: 90
title: "ATS-V-2 — architektura zorientowana na wnioskowanie"
description: "Typowanie architektoniczne zorientowane na wnioskowanie: wyliczane wiersze uprawnień, przypięta intencja, osąd dwukierunkowy, ograniczone szwy protokołów oraz kontrakt verum arch query."
locale: "pl"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "5949aad80f6b36bd"
slug: "/pl/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — przede wszystkim wnioskowanie {#ats-v-2-inference-first}

ATS-V-1, opisany w całej tej sekcji, jest systemem *deklaratywnym*:
autor pisze `@arch_module(...)`, a kompilator przeprowadza audyt
zadeklarowanego twierdzenia. Doświadczenia z adnotacjami deklaratywnymi
pokazują tryb awarii, jaki wywołuje taki kierunek — warstwa adnotacji,
która nie jest na bieżąco porównywana z rzeczywistym kodem, gromadzi
pewne siebie nieprawdy (zobacz notatkę aktualizacyjną we
[wpisie na blogu o Architecture-as-Types](/pl/blog/architecture-as-types)).

ATS-V-2 odwraca kierunek prawdy: kompilator najpierw wnioskuje fakty
dotyczące uprawnień bezpośrednio z kodu, a następnie porównuje te
wywnioskowane fakty z dowolnym przypięciem `@arch_module(...)`
wprowadzonym przez autora.

## Prawo dwóch warstw {#the-two-layer-law}

1. **Wywnioskowany kształt (Inferred Shape).** Kompilator gromadzi fakty
   dotyczące uprawnień dla rozpoznanych operacji i propaguje je przez
   rozwiązane wywołania, w tym funkcje pomocnicze wzajemnie rekurencyjne.
   Sesja kompilacji może dostarczyć podsumowania dla wcześniej
   skompilowanych modułów. Zapytanie dla pojedynczego pliku wymienia
   zamontowane wywoływane jednostki, których nie udało się rozwiązać.
   Podsumowanie wyższego rzędu może zachować otwarty wiersz dla wywołania
   zwrotnego (callback), dopóki wywołujący nie dostarczy argumentu.
2. **Przypięty kształt (Pinned Shape).** Moduł może ograniczyć wymagane
   uprawnienia za pomocą `requires`. Porównanie identyfikuje wywnioskowane
   uprawnienia wykraczające poza to ograniczenie (`escalations`). Gdy
   wszystkie śledzone krawędzie i zmienne wierszowe zostaną rozwiązane,
   identyfikuje również zadeklarowane prawa nieobecne w wyodrębnionych
   faktach (`dead_rights`). Pominięte `requires` nie ogranicza tej
   powierzchni; `requires: []` jawnie zezwala na brak wymaganych
   uprawnień. `exposes` niezależnie deklaruje oferowaną powierzchnię
   i nie daje pozwolenia na korzystanie z tych uprawnień w ciele.

Każdy fakt niesie swoje pochodzenie. Fakt `computed` pochodzi
bezpośrednio z analizy ciała. Fakt `cited` opiera się na zadeklarowanym
ograniczeniu (na przykład `@max_shape` protokołu lub adnotacji FFI).
Cytowanie napotkane w dowolnym miejscu łańcucha wywołań rekurencyjnych
propaguje się do wywołujących, którzy od niego zależą. Brakujący argument
wywołania zwrotnego utrzymuje swój wiersz otwarty; aby domknąć wywołanie
zwrotne jako czyste, jego rzeczywisty argument musi dostarczyć pusty wiersz.

## Ograniczone szwy {#bounded-seams}

- **Protokoły deklarują `@max_shape(...)`** — górne ograniczenie swoich
  implementacji (na przykład
  `@max_shape(requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])`).
  Wywołanie przez parametr o typie protokołu wnosi to ograniczenie jako
  fakt `cited` i utrzymuje podsumowanie wywołującego domkniętym.
  Wymazywanie typów nie pozwala na przemycanie uprawnień: zapisanie do
  pola o typie protokołu jest oceniane według tego samego ograniczenia.
- **Extern / FFI** nigdy nie jest wnioskowane przez obcą granicę: niesie
  obowiązkowe przypięcie, rejestrowane jako `cited` na odpowiedzialność
  autora.

## Granica wymuszania na poziomie procesu {#process-level-enforcement-boundary}

Kolejnym celem projektowym ATS-V-2 jest kompilowanie zadeklarowanych
kształtów uprawnień do wymuszania na poziomie systemu operacyjnego —
filtrów wywołań systemowych procesu wyprowadzanych z `Shape`, połączonych
ze statycznym sprawdzaniem przepływu wartości między domenami, które
w czasie kompilacji odrzuca ładunki niosące prawa niedozwolone przez
domenę docelową. Ponieważ filtry wywołań systemowych OS mogą jedynie
zawężać uprawnienia, rozszerzanie praw wymaga nowej granicy procesu
zamiast mutowania istniejącego filtra.

**Obecne ograniczenie:** emisja filtrów wywołań systemowych na poziomie
procesu oraz wymuszanie przepływu uprawnień między domenami są
specyfikacjami projektowymi i nie są jeszcze emitowane przez kompilator.
Zaimplementowaną powierzchnię stanowią statyczne wnioskowanie, szwy
`@max_shape` protokołów oraz porównanie `verum arch query`.

## Obecna powierzchnia zapytań i wnioskowania {#what-ships-today}

- **`verum arch query --at FILE [--json]`** — raportuje wywnioskowaną
  powierzchnię uprawnień, przypięcie autora, pochodzenie każdego atomu
  (`computed` lub `cited: <source>`), podsumowania dla poszczególnych
  funkcji (`function`, `atoms`, `open_over`) oraz `unresolved_calls`.
  W wyjściu JSON:
  - `comparison` rozróżnia `unpinned`, `partial`, `ground_match` oraz
    `ground_difference`.
  - Wynik `partial` zachowuje znane `escalations` i pozostawia
    `dead_rights` jako `null` (otwarte wiersze lub nierozwiązane
    wywołania uniemożliwiają stwierdzenie, że prawo jest martwe).
  - `pinned` raportuje przypisane przez autora ograniczenie `requires`;
    `pinned_exposes` raportuje `exposes` osobno. W obu polach `null`
    oznacza pominięcie, a `[]` oznacza jawnie pustą listę. Same
    metadane niezwiązane z uprawnieniami nie tworzą pustego ograniczenia.
  - Nieprawidłowe deklaracje `@arch_module(...)` powodują błąd zapytania.
  - `ground_match` porównuje wyodrębnione fakty uprawnień z ograniczeniem
    `requires`; nie ustanawia równoważności behawioralnej ani nie
    weryfikuje powierzchni `exposes`.
- **Przechodnie, międzymodułowe wnioskowanie** w fazie ATS-V kompilatora
  (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`), dostarczające
  te same diagnostyki `ATS-V-AP-001` (`CapabilityEscalation`) opisane
  w tej sekcji.
- **Deklaracje `@max_shape` protokołów**, zbierane dla każdego modułu
  w sesji kompilatora i wymuszane na szwach wywołań typowanych protokołem.
