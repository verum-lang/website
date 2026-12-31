---
sidebar_position: 8
title: "subtle — operacje stałoczasowe, zerowanie"
description: "Operacje zdefiniowane przez to, czego maszyna NIE może zrobić — ujawnić zależności czasowej ani pominąć czyszczenia pamięci."
status: partial
status_detail: "core-tests/subtle/constant_time jest stabilny w interpreterze, a core-tests/subtle/zeroize oraz core-tests/security/util/constant_time mają częściowe pokrycie w interpreterze (przy zachowaniu ulotnego memset utrwalonym na poziomie generowania kodu); core-tests/security/util/zeroize pozostaje niezweryfikowane, a parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/pl/docs/stdlib/subtle"
---

# `core.subtle` — operacje zdefiniowane przez to, co NIE może się wydarzyć {#core-subtle-operations-defined-by-what-must-not-happen}

**Ring 1.5 (`byte-primitive`) — porównanie świadome kanałów bocznych i ulotne wymazywanie pamięci**

Zwykły kod jest specyfikowany przez wartość, jaką oblicza. Prymitywy w
`core.subtle` są specyfikowane przez to, co **nie** może się wydarzyć podczas
jej obliczania — dlatego naiwne przepisanie przechodzi testy jednostkowe,
jednocześnie powodując wyciek sekretów na produkcji.

- `core.subtle.constant_time` — równość wycinków bajtów, równość napisów
  UTF-8 `Text` oraz porównanie trójwartościowe wycinków bajtów skonstruowane
  za pomocą bezrozgałęzieniowego maskowania bitowego zamiast skracającego `==`.
- `core.subtle.zeroize` — ulotne czyszczenie pamięci (`secure_zero`,
  `secure_zero_text`, `secure_zero_bytes`), które przetrwa eliminację martwych
  zapisów na wszystkich poziomach optymalizacji.

Losowość znajduje się w [`core.random`](/pl/docs/stdlib/random), gdzie
wybór między CSPRNG (`core.random.secure`) a generatorem odtwarzalnym
(`core.random.deterministic`) odbywa się jawnie w linii `mount`.

## Wybór prymitywu odpornego na kanały boczne {#choosing-a-subtle-primitive}

| Potrzeba | Naiwna alternatywa, która zawodzi | Czego użyć zamiast |
|---|---|---|
| Porównanie tajnego znacznika lub klucza z niezaufanymi bajtami | `==` (przerywa na pierwszym różnym bajcie) | [`constant_time_eq`](#constant-time-equality) |
| Porównanie tajnych napisów UTF-8 (skrótów szesnastkowych, tokenów nośnikowych, MAC w base64) | `==` na `Text` (skraca na pierwszym różnym bajcie) | [`constant_time_eq_text`](#constant-time-equality) |
| Porównanie dużych liczb całkowitych lub tajnych tablic bajtów o stałej długości | Pętla leksykograficzna `<` / `==` | [`constant_time_compare`](#constant-time-equality) |
| Wymazanie tajnych wycinków lub buforów bajtów przed porzuceniem | Zwykłe przypisanie lub nieulotne `memset` (usuwane przez DSE) | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| Wymazanie tajnych buforów `Text` UTF-8 przed porzuceniem | Ponowne przypisanie lub porzucenie `Text` bez wyczyszczenia | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| Weryfikacja znacznika uwierzytelniającego HMAC lub Poly1305 z kluczem | Obliczenie znacznika i sprawdzenie przez `==` | [`core.mac`](/pl/docs/stdlib/mac) (`verify_hmac_*` / `poly1305_verify` delegują do `constant_time_eq`) |

## Szybki start {#quick-start}

```verum
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};
mount core.subtle.zeroize.secure_zero;

fn main() {
    let expected: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    let candidate: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    assert(constant_time_eq(&expected[..], &candidate[..]));
    assert(constant_time_eq_text(&"tok_abc", &"tok_abc"));
    assert(!constant_time_eq_text(&"tok_abc", &"tok_xyz"));

    let mut key: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    secure_zero(&mut key[..]);
    assert_eq(key[0], 0_u8);
    assert_eq(key[3], 0_u8);
}
```

---

## Równość stałoczasowa {#constant-time-equality}

### Dlaczego zwykłe `==` zawodzi {#why-ordinary-fails}

Porównywanie dwóch wycinków bajtów za pomocą `==` przerywa działanie przy
pierwszej niezgodności. Czas wykonania skaluje się z długością pasującego
prefiksu, co pozwala atakującemu wysyłającemu wielokrotne próby odzyskać
tajny znacznik MAC lub token bajt po bajcie.

### Bezrozgałęzieniowa implementacja na poziomie źródła {#source-level-branchless-implementation}

`core.subtle.constant_time` unika rozgałęzień zależnych od sekretów oraz
odczytów pamięci indeksowanych sekretami na poziomie kodu źródłowego Verum:

- `constant_time_eq(a, b)` sprawdza najpierw publiczne długości, a następnie
  iteruje po każdym bajcie, akumulując
  `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))`
  i testuje `diff == 0` jednokrotnie po zakończeniu pętli.
- `constant_time_eq_text(a, b)` deleguje bezpośrednio do
  `constant_time_eq(a.as_bytes(), b.as_bytes())` na leżących u podstaw
  wycinkach bajtów UTF-8, dzięki czemu porównania tajnych napisów współdzielą
  ten sam bezrozgałęzieniowy akumulator.
- `constant_time_compare(a, b)` iteruje po każdym bajcie wycinków o równej
  długości i używa bezrozgałęzieniowej maski zerowej
  `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`
  dzięki czemu pierwsza niezerowa różnica bajtów jest zatrzaskiwana bez
  rozgałęziania wewnątrz pętli; na końcu klasyfikowana jest wyłącznie
  ostateczna publiczna wartość zwracana (`-1`, `0` lub `1`).

### Powierzchnia API {#api-surface}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_eq_text,
    constant_time_compare,
};

@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

@verify(constant_time)
public fn constant_time_eq_text(a: &Text, b: &Text) -> Bool;

@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

| Funkcja | Zwraca | Zachowanie przy nierównych długościach |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | Natychmiast zwraca `false`; długość jest traktowana jako jawna |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | Natychmiast zwraca `false`; długość w bajtach UTF-8 jest traktowana jako jawna |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | Natychmiast porównuje długości (`-1`, jeśli `a.len() < b.len()`, `1` w przeciwnym razie) |

:::warning{title="Bieżąca granica generowania kodu dla @verify(constant_time)"}
Wszystkie trzy funkcje posiadają w kodzie źródłowym adnotację
`@verify(constant_time)` dokumentującą intencję oraz wykorzystują napisane
w czystym Verum algorytmy masek bitowych unikające rozgałęzień zależnych od
sekretów na poziomie źródła. **Automatyczna weryfikacja kompilatora/generatora
kodu dla stałoczasowego obniżania maszynowego nie jest jeszcze wymuszana**:
przebiegi optymalizacyjne LLVM nie są obecnie bramkowane ani automatycznie
audytowane przez `@verify(constant_time)` w celu udowodnienia, że żadna
instrukcja docelowa nie wprowadza rozgałęzienia zależnego od sekretu. Tam,
gdzie krytyczne są gwarancje czasowe na poziomie sprzętu, sprawdź wygenerowany
asembler docelowy dla swojej platformy i poziomu optymalizacji.
:::

### Kiedy używać {#when-to-use}

Zawsze używaj `constant_time_eq` (dla wycinków bajtów) lub
`constant_time_eq_text` (dla wartości `Text` UTF-8) zamiast `==` przy
porównywaniu:

- Znaczników uwierzytelniania HMAC, Poly1305 lub BLAKE3 z kluczem (surowe
  bajty, szesnastkowo lub base64).
- Skrótów haseł, tokenów nośnikowych (bearer), kluczy API oraz identyfikatorów sesji.
- Odcisków certyfikatów i bajtowych składowych podpisu.

Wysokopoziomowe deszyfrowanie AEAD (`Aes128Gcm.decrypt`, `Aes256Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) już wywołuje `constant_time_eq` wewnętrznie.
Jeśli same długości są tajne, przed porównaniem dopełnij oba wejścia do
wspólnej stałej długości.

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};

fn verify_tag(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)
}

fn verify_bearer_token(expected: &Text, provided: &Text) -> Bool {
    constant_time_eq_text(expected, provided)
}
```

---

## Zerowanie — usuwanie sekretów z pamięci {#zeroise-clearing-secrets-from-memory}

### Dlaczego zwykłe zerowanie zawodzi {#why-plain-zeroing-fails}

Zapisywanie zer do bufora tuż przed wyjściem z zakresu to martwy zapis:
przebiegi optymalizujące (`DeadStoreElimination`, `MemCpyOpt`) mogą całkowicie
pominąć nieulotne zapisy, pozostawiając klucze lub tekst jawny w pamięci
procesu, przestrzeni wymiany lub zrzutach po awarii.

### Powierzchnia API — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize` kieruje wywołania przez operację wbudowaną VBC `secure_zero`,
która obniża się do ulotnego `memset` LLVM
(`llvm.memset.p0.i64(..., i1 true)`). Ponieważ zapis jest ulotny, przebiegi
optymalizacyjne od `-O0` do `-O3` oraz LTO zachowują nadpisanie.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Zeruje wycinek bajtów poprzez ulotny memset. Puste wycinki nie robią nic.
public fn secure_zero(slice: &mut [Byte]);

/// Zastępuje każdy bajt w `text` znakiem NUL, zachowując długość w bajtach.
/// Pamięć posiadana na własność jest wymazywana ulotnymi zapisami; pamięć
/// oparta na literałach lub współdzielona jest zastępowana nowym buforem zer.
public fn secure_zero_text(text: &mut Text);

/// Zeruje `n` bajtów pod `ptr` poprzez ulotny memset.
/// Bezpieczeństwo: `ptr` nie może być null i musi wskazywać na zapisywalny,
/// wyłączny obszar o rozmiarze co najmniej `n` bajtów.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Szybki przykład — wymazywanie ulotnego materiału klucza {#quick-example-wiping-ephemeral-key-material}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

### Niezmienniki i pułapki {#invariants-and-pitfalls}

- **Nie zwalnia pamięci.** `secure_zero` nadpisuje bajty w miejscu bez
  zwalniania kontenera. Porzuć lub zwolnij obiekt po wymazaniu.
- **Obejmuje wyłącznie dostarczony bufor.** Wszelkie sklonowane wcześniej
  kopie zachowują swoje oryginalne bajty; unikaj przypadkowego klonowania
  tajnych buforów.
- **Wymagany dostęp wyłączny.** Zerowanie wycinków wymusza wyłączny mutowalny
  dostęp; `secure_zero_bytes` wymaga od wywołującego zachowania ważności i
  wyłączności dla `n` bajtów.
- **Krótko żyjące sekrety i czyszczenie na ścieżkach błędów.** Wczytuj
  materiał klucza tylko na minimalny potrzebny zakres i wymazuj go zarówno
  na ścieżkach błędów, jak i przy normalnych powrotach. Unikaj wypisywania
  tajnych buforów w dziennikach i komunikatach diagnostycznych.

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/subtle/mod.vr` | Moduł parasolowy eksportujący `constant_time` oraz `zeroize` |
| `core/subtle/constant_time.vr` | `constant_time_eq`, `constant_time_eq_text` i `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text` oraz `secure_zero_bytes` |

## Zobacz też {#see-also}

- [`core.mac`](/pl/docs/stdlib/mac) — generowanie znaczników HMAC i Poly1305 (łącz weryfikację z `constant_time_eq`)
- [`core.security.aead`](/pl/docs/stdlib/security/aead) — uwierzytelnione szyfrowanie wykorzystujące wewnętrznie `constant_time_eq`
- [`core.security.spiffe`](/pl/docs/stdlib/security/spiffe) — poświadczenia tożsamości obciążenia wymazywane przez `secure_zero`
- [`core.random`](/pl/docs/stdlib/random) — CSPRNG `core.random.secure` oraz `core.random.deterministic`
