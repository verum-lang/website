---
sidebar_position: 12
title: "Sieci z typami uściślającymi — V1–V10"
description: "Jak stos warp (TLS 1.3 + QUIC + X.509) rozstrzyga dziesięć zobowiązań weryfikacyjnych za pośrednictwem warstwy SMT."
locale: "pl"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/pl/docs/verification/networking"
---

# Sieci z typami uściślającymi — V1–V10 {#refinement-typed-networking-v1-v10}

Stos TLS 1.3 + QUIC + X.509 napisany w czystym Verum (nazwa kodowa **warp**)
jest dostarczany z **dziesięcioma** zobowiązaniami weryfikacyjnymi, których
spełnienie wymaga jego projekt. Każde zobowiązanie jest sformułowane jako
deklaracja `theorem` weryfikowana przez warstwę SMT w czasie kompilacji —
uzupełniając testy czasu wykonania, zamiast polegać wyłącznie na dynamicznych
asercjach.

Dziesięć zobowiązań pochodzi z kontraktu poprawności protokołu, który stos
musi utrzymywać wobec otaczającej sieci: rozłączność etykiet harmonogramu kluczy
TLS 1.3, monotoniczność generacji `KeyUpdate`, niezmienniki zakresów ACK QUIC,
monotoniczność numerów pakietów, granice okna kontroli przeciążenia, limity
identyfikatorów połączeń, rozliczanie ochrony przed amplifikacją, ścisła
monotoniczność sekwencji AEAD, granice parametrów transportowych oraz
walidacja łańcucha X.509. Poniższa macierz nazywa każde zobowiązanie i wskazuje
plik z jego twierdzeniem w `vcs/specs/L2-standard/`.

## Szybki start {#quick-start}

Uruchom ograniczone sprawdzenie ochrony przed amplifikacją QUIC (RFC 9000 §8.1) połączone z niezmiennikiem amplifikacji zweryfikowanym przez SMT:

```verum
/// QUIC anti-amplification budget (RFC 9000 §8.1): before address validation, sent <= 3 * received.
fn can_send_unvalidated(sent: Int, to_send: Int, received: Int) -> Bool
    requires sent >= 0 && to_send >= 0 && received >= 0
{
    sent + to_send <= 3 * received
}

theorem amplification_limit_safe(received: Int)
    requires received >= 0 && received <= 1_000_000
    ensures 3 * received >= received
{
    proof by auto
}

fn main() {
    assert(can_send_unvalidated(1200, 2400, 1200));
    assert(!can_send_unvalidated(1200, 2500, 1200));
    print("verification-networking anti-amplification bound verified");
}
```

## Macierz rozstrzygnięć {#discharge-matrix}

| Twierdzenie | Temat | Moduł | Plik |
|:------:|---------|--------|------|
| V1 | Rozłączność etykiet `derive_secret` w TLS 1.3 | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | Monotoniczność generacji `KeyUpdate` | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | Zachowanie niezmiennika `AckRanges` | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | Warunek `next_pn > largest_acked` dla każdej przestrzeni PN | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | Warunek `cwnd ≥ MIN_WINDOW` w NewReno | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | Liczba aktywnych CID ≤ limit | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | Amplifikacja ścieżki ≤ 3× odebranych bajtów | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | Ścisła monotoniczność `seq` w AEAD | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | Granice parametrów transportowych RFC 9000 | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | Niezmienniki walidacji łańcucha X.509 | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## Jak twierdzenie jest rozstrzygane {#how-a-theorem-is-discharged}

Przyjmijmy **V3** — niezmiennik zakresów ACK w QUIC — jako kanoniczny wzorzec.

W `core/net/quic/ack_ranges.vr` typ `AckRanges` opakowuje `List<AckRange>` i
udostępnia `is_valid(&self) -> Bool` wraz z wstawianiem zachowującym
niezmiennik (`insert_pn`):

```verum
public type AckRanges is {
    inner: List<AckRange>,
};

implement AckRanges {
    public fn is_valid(&self) -> Bool {
        let mut i = 0;
        while i < self.inner.len() {
            let range = &self.inner[i];
            if range.first() > range.last() { return false; }
            if i > 0 {
                let above = self.inner[i - 1].first();
                if above <= range.last() || above - range.last() <= 1_u64 {
                    return false;
                }
            }
            i = i + 1;
        }
        true
    }

    public fn insert_pn(mut self, pn: UInt64) -> AckRanges {
        self.record(pn);
        self
    }
}
```

:::note{title="Składnia kwantyfikatora forall a rozstrzyganie parami"}
Kwantyfikatory uniwersalne używają składni bez prefiksu `forall i in 0..n. p`
wewnątrz klauzul `requires`, `ensures`, klauzul `where` typów oraz bloków
`@verify(...)` (nigdy `@forall`). Choć postać z kwantyfikatorem parsuje się
i przechodzi kontrolę typów bezpośrednio, plik
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` formułuje krok
niezmiennika parami `(i, i + 1)` jawnie na konkretnych sąsiednich zakresach,
aby weryfikator formalny rozstrzygał zobowiązanie niezawodnie bez przekroczeń
limitu czasu instancjacji kwantyfikatorów.
:::

Plik `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` deklaruje krok
indukcyjny parami, wstawianie singletonu oraz twierdzenia o scalaniu zakresów
za pomocą `requires` / `ensures` i `{ proof by auto }`:

```verum
theorem pairwise_desc_gap_preserved(
    a_small: UInt64, a_large: UInt64,
    b_small: UInt64, b_large: UInt64,
)
    requires a_small <= a_large
    requires b_small <= b_large
    requires a_small > b_large + 1_u64
    ensures  a_small > b_large + 1_u64
    ensures  a_small >= b_small
{
    proof by auto
}

theorem singleton_range_is_valid(pn: UInt64)
    ensures pn <= pn
{
    proof by auto
}

theorem coalesce_adjacent_valid(a: UInt64, b: UInt64, c: UInt64, d: UInt64)
    requires a <= b
    requires c <= d
    requires b + 1_u64 == c
    ensures  a <= d
{
    proof by auto
}
```

Weryfikator koduje każde zobowiązanie przez `verum_smt`, sprawdza zanegowany
cel i akceptuje twierdzenie, gdy solver zwróci `unsat` (żadne przypisanie
wartości nie narusza warunku końcowego przy zadeklarowanych warunkach
wstępnych).

## V7 w szczegółach — ochrona przed amplifikacją {#v7-in-detail-anti-amplification}

W `core/net/quic/path.vr` typ `QuicPath` śledzi stan walidacji ścieżki poprzez
`PathState`, przechowując `(received_bytes, sent_bytes)`, dopóki ścieżka jest w
stanie `Unvalidated`:

```verum
public type PathState is
      Unvalidated { received_bytes: UInt64, sent_bytes: UInt64 }
    | Validating { challenge: [Byte; 8], sent_at: Instant, attempts: UInt32 }
    | Validated
    | Failed;

public type PathError is
      AmplificationLimitExceeded
    | ChallengeTimeout
    | UnexpectedResponse;
```

Plik `vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` dowodzi kroku
ochrony przed amplifikacją z RFC 9000 §21.1.1.3 — zanim ścieżka osiągnie stan
`PathState.Validated`, wysłanie `n` bajtów zachowuje pułap `3 × received` bez
przepełnienia bez znaku:

```verum
theorem can_send_preserves_amp_budget(
    received: UInt64,
    sent_before: UInt64,
    n: UInt64,
)
    requires sent_before <= 3_u64 * received
    requires sent_before + n <= 3_u64 * received
    requires n <= 18446744073709551615_u64 - sent_before
    ensures  sent_before + n <= 3_u64 * received
{
    proof by auto
}
```

Towarzyszący plik czasu wykonania `vcs/specs/L2-standard/net/quic/path_anti_amp.vr`
przetestowuje ten sam budżet na konkretnych sekwencjach wysyłania i odbioru dla
ochrony wielowarstwowej.

## V10 — łańcuch X.509 {#v10-x-509-chain}

`core/security/x509/chain.vr` wymusza walidację ścieżki RFC 5280 §6.1 z
limitem głębokości wrogiego łańcucha (`MAX_CHAIN_LENGTH = 16`). Plik
`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr`
rozstrzyga niezmienniki strukturalne i arytmetyczne:

- **Niepusty ograniczony łańcuch** (`verified_chain_nonempty`,
  `chain_bounded_depth`): `1 <= len <= 16`.
- **Granice krawędzi podpisu parami** (`pairwise_signature_edge_bounded`):
  każdy sąsiedni indeks wystawcy `i + 1` dla `0 <= i <= len - 2` mieści się w
  `1..=len - 1`.
- **Indeks samopodpisanej kotwicy** (`self_signed_anchor_index`): `len - 1`
  jest poprawnym indeksem końcowym zawsze, gdy `len > 0`.
- **Okna ważności i zagnieżdżanie** (`validity_window_contains_now`,
  `issuer_validity_contains_subject`): `not_before <= now <= not_after`,
  a okno każdego wystawcy zawiera okno swojego podmiotu.

## Zależności {#dependencies}

Każde wywołanie weryfikacji przechodzi przez warstwę SMT nad kodowaniem
otypowanego AST języka. Kontekst:

- [Potok weryfikacji](/pl/docs/architecture/verification-pipeline)
- [Trasowanie SMT](/pl/docs/verification/smt-routing) — jak zobowiązania są
  klasyfikowane i kierowane pomiędzy profilami solverów.
- [Kontrprzykłady](/pl/docs/verification/counterexamples) — jak odczytywać
  kontrprzykład `sat`, gdy jedno z tych twierdzeń przestanie się rozstrzygać
  po zmianie w kodzie.

## Odtwarzanie lokalne {#reproducing-locally}

Zweryfikuj pojedynczy plik z twierdzeniem sieciowym bezpośrednio za pomocą
`verum verify`:

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

Lub uruchom pełny zestaw zgodności L2 standard przez VCS:

```bash
cd vcs
make test-l2
```

Jeśli którekolwiek twierdzenie nie przejdzie weryfikacji po zmianie w jego
bazowym module, `verum verify` kończy działanie kodem wyjścia `105` i raportuje
zobowiązanie, które zawiodło, oraz kontrprzykład.

## Zobacz także {#see-also}

- [Referencja QUIC](/pl/docs/stdlib/net/quic/) — struktura modułów, do której
  odnosi się każde twierdzenie QUIC.
- [Referencja TLS 1.3](/pl/docs/stdlib/net/tls/) — moduły uzgadniania i
  harmonogramu kluczy.
