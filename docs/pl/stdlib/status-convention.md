---
sidebar_position: 0
title: Konwencja statusów
description: Etykiety zgodności, pokrycie API i backendów oraz dowody wymagane do aktualizacji statusu modułu.
locale: "pl"
canonicalId: "stdlib/status-convention"
canonicalSha256: "89b5242854b8e97a"
slug: "/pl/docs/stdlib/status-convention"
---

# Konwencja statusów modułów biblioteki standardowej {#stdlib-module-status-convention}

Strony modułów opisują interfejsy API oraz backendy wykonawcze objęte
zestawami testów zgodności w `core-tests/`. Status ma znaczenie wyłącznie w połączeniu
z tym zakresem oraz pozostałymi ograniczeniami.

Audyt poszczególnych modułów rejestruje dowody, `core-tests/INVENTORY.md`
je podsumowuje, a witryna prezentuje użytkownikom wspierane zachowanie.
Sama edycja dokumentacji nie ustanawia nowego wyniku zgodności.

## Słowa kluczowe statusów {#status-keywords}

Wiersze inwentarza oraz frontmatter stron używają następujących etykiet:

| Status | Znaczenie |
|---|---|
| `complete` | Zachowanie publicznego API, prawa algebraiczne i integracja międzymodułowa są objęte testami, a ustalenia z audytu zostały rozwiązane lub jawnie uwzględnione. Status kompletności wymaga sprawdzeń end-to-end zarówno na ścieżce interpretera, jak i natywnej ścieżce AOT. |
| `stable` | Objęty testami zestaw interpretera przechodzi pomyślnie. Szersze pokrycie i parytet natywny wymagają osobnych dowodów. |
| `partial` | Podzbiór API ma pokrycie testami zgodności. Strona oraz audyt wskazują ścieżki nieprzetestowane lub kończące się niepowodzeniem. |
| `regression-only` | Błędy w komponentach nadrzędnych blokują większość użyć publicznego API. Testy regresyjne dokumentują niedziałające przypadki oraz ewentualny działający podzbiór. |
| `undocumented` | Dowody zgodności nie zostały udokumentowane dla powierzchni API modułu. Samo odniesienie do kodu źródłowego nie potwierdza zachowania w czasie wykonania. |
| `unverified` | Inwentarz nie odnotowuje żadnego potwierdzonego wyniku zgodności. Jest to brak dowodu, a nie wynik pozytywny lub negatywny. |

Panel statusu wyświetla etykietę `undocumented` z inwentarza jako
**`unaudited`**: dla tej powierzchni nie opublikowano żadnej oceny zgodności;
sprawdź dokumentację modułu i testy. Nie oznacza to, że nie istnieją żadne
testy. Pozostałe etykiety zachowują swoje nazwy z inwentarza oraz znaczenie.

Strony zbiorcze nie mogą deklarować pokrycia silniejszego niż ich podmoduły.
Wiersz `unverified` nie może być traktowany jako wynik pozytywny przy ocenie
strony zbiorczej. Skorzystaj z bramki porównawczej repozytorium przy uzgadnianiu
metadanych stron z inwentarzem:

```sh
python3 scripts/ci/check_doc_status_matches_inventory.py
```

## Odczytywanie panelu statusu {#reading-the-status-panel}

Status określa poziom pokrycia. Jego opis szczegółowy wskazuje interfejsy API,
backend wykonawczy oraz pozostałe ograniczenia. Tam, gdzie panel wymienia znane
ograniczenia, każdy wiersz identyfikuje dotknięty obszar oraz obserwowalne zachowanie.
Wiersze te pozostają częścią kontraktu modułu, nawet gdy inne testy przechodzą.

Brak panelu nie oznacza kompletnego ani stabilnego pokrycia. Przed poleganiem na konkretnej ścieżce zapoznaj się z uwagami dotyczącymi API modułu oraz audytem zgodności.

## Konwencja stron zbiorczych {#aggregate-page-convention}

Strony rodzin modułów, takie jak `base`, `collections` i `async`, zawierają tabelę
pokrycia podmodułów. Każdy wiersz odsyła do odpowiedniego zestawu testów zgodności i wskazuje
backend oraz otwarte ścieżki objęte tymi dowodami.

Przechodzący konstruktor nie dowodzi poprawności cyklu życia. Wynik z
interpretera nie dowodzi parytetu natywnego. Ukierunkowany test natywny
nie dowodzi poprawności każdego API w module.

## Procedura aktualizacji {#update-procedure}

Gdy zweryfikowane pokrycie ulega zmianie:

1. Zapisz polecenie, testowany artefakt lub zakres źródeł, wyniki oraz pozostałe
   ograniczenia w odpowiednim zestawie testów zgodności pod `core-tests/`.
2. Zaktualizuj pasujący wiersz w `core-tests/INVENTORY.md` o te dowody.
3. Zaktualizuj deklarację pokrycia i ograniczenia API na stronie, aby odzwierciedlały
   zweryfikowane zachowanie. Zachowaj nierozwiązane ograniczenia, dopóki dowody ich nie zamkną.
4. Utrzymuj spójność panelu statusu i tabel podmodułów z tymi dowodami.
5. Zatwierdź spójną zmianę dokumentacji i sprawdź jej odnośniki.

Dowody weryfikacji poprzedzają inwentarz i publiczną dokumentację referencyjną. Zmiana słowa kluczowego statusu
wymaga aktualizacji jego odbiorców oraz sprawdzenia wyrenderowanej dokumentacji;
sama etykieta nie zastępuje walidacji.
