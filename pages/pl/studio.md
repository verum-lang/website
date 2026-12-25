---
id: "page:/pl/studio"
slug: "/pl/studio"
title: "Verum Studio"
description: "Przeglądarkowe środowisko graficzne do lokalnej i zdalnej edycji kodu Verum, diagnostyki LSP na żywo, interaktywnego debugowania VBC, podglądu dowodów (Proof Infoview), promocji referencji CBGR, punktów kontrolnych oraz nadzorowanej współpracy z agentami."
locale: "pl"
canonicalId: "page:/studio"
canonicalSha256: "283c9e3d59756c0a"
---

# Verum Studio {#verum-studio}

**Verum Studio** to przeglądarkowe środowisko graficzne wbudowane bezpośrednio w platformę Verum (`verum_workbench`), przeznaczone zarówno dla lokalnych stacji roboczych, jak i zdalnych węzłów programistycznych lub budujących. Łączy w jednej spójnej przestrzeni roboczej wielokartową edycję kodu źródłowego, diagnostykę serwera językowego na żywo, wyszukiwanie i lintowanie w całym projekcie, punkty kontrolne, interaktywne debugowanie VBC Poziomu 0, uruchamianie testów natywnych, podgląd dowodów (Proof Infoview) i promocję CBGR, powiązane ze źródłem odtwarzanie dowodów, inspekcję architektury ATS-V oraz nadzorowane sesje z agentami — z pełną obsługą motywów **ciemnego (Dark)** i **jasnego (Light)** oraz bez żadnych zależności od sieci CDN.

<StudioGallery hydrate="load" locale="pl" />

## Dlaczego powstało Studio {#why-studio-exists}

Verum łączy programowanie systemowe, stopniową weryfikację, typy architektoniczne oraz lokalne przepływy pracy z agentami. Odczytanie błędu kompilatora, uruchomienie skryptu, odtworzenie certyfikatu twierdzenia za pomocą `verum-source-replay` oraz przegląd propozycji zmian (diff) wygenerowanej przez agenta zależą od dokładnej wersji kodu źródłowego.

Studio utrzymuje bufor edytora, analizę kompilatora, poświadczenie wykonania (execution receipt) oraz materiał dowodowy powiązane z tym samym skrótem SHA-256 źródła i rewizją projektu. Edycja pojedynczego wiersza unieważnia nieaktualne plany i jawnie oznacza starsze poświadczenia, zamiast pozwalać, by przestarzałe sprawdzenia uchodziły za aktualny dowód.

## Główne możliwości {#core-capabilities}

| Obszar roboczy | Co sprawdza i wykonuje | Odnośnik |
| --- | --- | --- |
| **Eksplorator, wyszukiwanie i Git** | Leniwie ładowane drzewo katalogów z operacjami CRUD na plikach, filtrem ścieżek (`Cmd/Ctrl+P`), dokowalnym wyszukiwaniem w przestrzeni roboczej (`Cmd/Ctrl+Shift+F`, filtry wyrażeń regularnych / całych słów / wielkości liter / ścieżek), oznaczeniami Git (`M`, `A`, `D`, `R`, `??`), przeglądem różnic (diff), dodawaniem i wycofywaniem zmian z poczekalni (staging/unstaging) oraz zatwierdzaniem (commit) | [Nawigacja po projekcie](/pl/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Współdzielony edytor LSP** | Wielokartowy edytor napędzany przez `verum lsp` z priorytetowymi kolejkami szybką i wolną, podświetlaniem semantycznym (`&checked`/`&unsafe`/`deprecated`/`async`), zwijaniem kodu, podpowiedziami typów w linii (inlay hints), podpowiedziami sygnatur, hierarchią wywołań i typów, symbolami, referencjami, szybkimi poprawkami (`Cmd/Ctrl+.`) oraz atomową zmianą nazwy w wielu plikach (`F2`) | [Analiza języka](/pl/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Punkty kontrolne i aktualizacje na żywo** | Punkty kontrolne przestrzeni roboczej (`.verum-studio/checkpoints/`) z podglądem różnic, przywracaniem wielu kart oraz automatycznymi migawkami przed zastosowaniem zmian, wraz z uwierzytelnionymi aktualizacjami na żywo przez SSE (`GET /events`) | [Punkty kontrolne i wyszukiwanie w przestrzeni roboczej](/pl/docs/tooling/studio#checkpoints-and-workspace-search) |
| **Lint projektu i testy natywne** | Linter obejmujący całą przestrzeń roboczą z wyszukiwaniem fraz, filtrami ważności oraz podglądem edycji z możliwością cofnięcia jednym krokiem, a także zintegrowany moduł uruchamiania testów natywnych (Native Test Runner) | [Przegląd lintowania projektu](/pl/docs/tooling/studio#review-project-lint) |
| **Proof Infoview i mapa cieplna CBGR** | Interaktywny panel Proof Infoview (`Alt+Shift+P`) z niezależnymi od solvera sugestiami taktyk, wbudowanym REPL-em taktyk oraz ostrzeżeniami o aksjomatach i zależnościach, a także mapa cieplna referencji CBGR (`Alt+Shift+E`) z bezpieczną promocją jednym kliknięciem (`&T → &checked T`, `Alt+Shift+C`) | [Proof Infoview i mapa cieplna CBGR](/pl/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **Interaktywny debugger VBC** | Debugger Poziomu 0 z punktami przerwania na marginesie (`F9`), pracą krokową (`F5`/`F10`/`F11`/`Shift+F11`), bieżącym stosem wywołań, zmiennymi i rejestrami z etykietami referencji CBGR, ewaluatorem wyrażeń, przechwyconą konsolą oraz telemetrią CBGR | [Interaktywny debugger VBC](/pl/docs/tooling/studio#interactive-vbc-debugger) |
| **Powiązane ze źródłem odtwarzanie dowodów** | Uruchamia `verum-source-replay` dla twierdzeń logicznych (`verum-source-pi-id/1`) i skończonych kontraktów funkcji, wyświetlając zakresy zobowiązań dowodowych oraz pakiety weryfikatorów | [Inspekcja materiału dowodowego](/pl/docs/tooling/studio#inspect-proof-evidence) |
| **Struktura i ATS-V** | Drzewo deklaracji AST z kontekstami `using`, klauzulami `requires`/`ensures`, interpretacjami jądra `@arch_module` i wartościami domyślnymi, synchroniczną bramką weryfikacji oraz pakietami dowodów dokumentu w formacie maszynowym | [Struktura projektu](/pl/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Wykonanie i diagnostyka środowiska uruchomieniowego** | Uruchamia skrypty i moduły za pośrednictwem CLI z konfigurowalnymi budżetami czasu zegarowego (wall-time), trybami uprawnień, migawkami wywołań metod / CBGR / zadań w formacie `verum.runtime-report/2` oraz utrwalonymi poświadczeniami w `.verum-studio/runs/` | [Diagnostyka środowiska uruchomieniowego](/pl/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Współpraca z nadzorowanym agentem** | Łączy dostawców Codex lub Antigravity (`agy acp`) z rozdzielonymi rolami Autora i Recenzenta (Author/Reviewer), synchroniczną weryfikacją propozycji, jawną inspekcją planu przed wysłaniem, przekazywaniem zadań przez skrzynkę (mailbox) oraz zweryfikowanymi śladami kolejności działań | [Praca z agentem](/pl/docs/tooling/studio#work-with-an-agent) |
| **Hosting lokalny i na węzłach zdalnych** | Bezpieczny domyślny interfejs pętli zwrotnej `127.0.0.1` z tunelowaniem SSH, bezpośrednim powiązaniem LAN/Tailscale/WireGuard (`--host`, `--port`), przypinaniem źródła dla odwrotnego proxy HTTPS (`--public-origin`) oraz obowiązkowym uwierzytelnianiem tokenem Bearer o stałym czasie porównania (`--token`) | [Hosting lokalny i na węzłach zdalnych](/pl/docs/tooling/studio#local-and-remote-node-hosting) |
| **Obsługa klawiaturą i podwójny motyw** | Paleta poleceń (`Cmd/Ctrl+Shift+P`), konfigurowalny rejestr skrótów (`F1`), sterowanie rozmiarem czcionki i ligaturami, motywy System / Light / Dark oraz przełączanie języka interfejsu (angielski / rosyjski) na żywo bez utraty wersji roboczych | [Polecenia klawiaturowe](/pl/docs/tooling/studio#keyboard-commands) |

## Szybki start {#quick-start}

Zbuduj samodzielny host Studio oraz natywny proces roboczy dowodzenia ze źródeł z repozytorium Verum:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Otwórz wypisany adres URL w przeglądarce. Domyślnie Studio wiąże się z adresem `127.0.0.1` i generuje świeży 256-bitowy token sesji z CSPRNG sprawdzany przy każdym żądaniu `/api` oraz `/events`. Kompilacje CLI zawierające Studio udostępniają również polecenie `verum studio [WORKSPACE]` (alias `verum playground`).

Zarówno `verum studio`, jak i samodzielny plik binarny `verum-studio` obsługują także hostowanie na zdalnych węzłach programistycznych, budujących lub GPU za pomocą opcji `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`) oraz `--token` (`VERUM_STUDIO_TOKEN`, co najmniej 24 znaki):

```bash
# Za odwrotnym proxy HTTPS na węźle zdalnym
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

Zobacz [Hosting lokalny i na węzłach zdalnych](/pl/docs/tooling/studio#local-and-remote-node-hosting), aby zapoznać się z przekierowywaniem portów SSH, bezpośrednim powiązaniem WireGuard/Tailscale oraz konfiguracją odwrotnego proxy.

:::note{title="Bezpieczeństwo i granica wykonania"}
Verum Studio wiąże się domyślnie z `127.0.0.1`, stosując ścisłą ochronę przed atakami DNS rebinding oraz wymagając uwierzytelniania tokenem Bearer o stałym czasie porównania dla każdego żądania `/api` i `/events`, odrzucając żądania międzyźródłowe CSRF. Podczas hostowania na węźle zdalnym zakończ połączenie TLS przez odwrotne proxy HTTPS, WireGuard, Tailscale lub tunel SSH. Przesłane programy Verum wykonują się z uprawnieniami konta systemu operacyjnego hosta; limity czasu zegarowego (wall-time) i strumieni są ograniczeniami zasobów, a nie piaskownicą systemu operacyjnego. Otwieraj i uruchamiaj wyłącznie kod, któremu ufasz.
:::

## Zgodność motywów jasnego i ciemnego {#light-and-dark-theme-parity}

Każdy panel w Verum Studio — Eksplorator, edytor CodeMirror, Diagnostyka, Materiał dowodowy (Proof Evidence), Struktura, Przegląd różnic (Diff Review), Paleta poleceń oraz Ustawienia — został zaprojektowany w oparciu o jedną tabelę semantycznych tokenów CSS obsługującą tryby **System**, **Light** i **Dark**. Użyj przycisku **Compare both** w powyższej galerii zrzutów na żywo, aby porównać tryb jasny i ciemny obok siebie, lub kliknij dowolny zrzut, aby obejrzeć go na pełnym ekranie.

## Czytaj dalej {#continue-reading}

- [Kompletny podręcznik referencyjny Verum Studio](/pl/docs/tooling/studio) — skróty klawiszowe, kontrakty odtwarzania dowodów, diagnostyka środowiska uruchomieniowego, role agentów oraz porównania kompilacji biblioteki standardowej
- [Natywne odtwarzanie dowodów (`verum-native/1`)](/pl/docs/tooling/native-proof-replay) — dokładne reguły jądra łączącego podstawianie dualne z NbE używane przez proces roboczy dowodzenia
- [Language Server Protocol (`verum lsp`)](/pl/docs/tooling/lsp) — współdzielona usługa analizy kompilatora
- [CLI i narzędzia](/pl/docs/tooling/cli) — wiersz poleceń dla przepływów pracy związanych z budowaniem, sprawdzaniem, weryfikacją i zgodnością poziomów wykonania
