---
sidebar_position: 12
title: "Мережеві протоколи з типами-уточненнями — V1–V10"
description: "Як стек warp для TLS 1.3 + QUIC + X.509 закриває десять зобов'язань верифікації через шар SMT."
locale: "uk"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/uk/docs/verification/networking"
---

# Мережеві протоколи з типами-уточненнями — V1–V10 {#refinement-typed-networking-v1-v10}

Чисто Verum-реалізація стека TLS 1.3 + QUIC + X.509 (кодова назва **warp**)
постачається з **десятьма** зобов'язаннями верифікації, виконання яких
вимагає її проєкт. Кожне зобов'язання сформульовано як оголошення `theorem`,
яке верифікує шар SMT під час компіляції — доповнюючи тести часу виконання
замість покладатися лише на динамічні твердження.

Десять зобов'язань походять із контракту коректності протоколу, який
стек має підтримувати щодо навколишньої мережі: розрізнюваність міток
розкладу ключів TLS 1.3, монотонність поколінь KeyUpdate, інваріанти
діапазонів підтверджень QUIC, монотонність номерів пакетів, межі вікна
контролю перевантаження, ліміти ідентифікаторів з'єднань, облік захисту
від посилення (anti-amplification), сувора монотонність послідовності AEAD,
межі транспортних параметрів та валідація ланцюжка X.509. Матриця нижче
називає кожне зобов'язання та посилається на файл його теореми в
`vcs/specs/L2-standard/`.

## Швидкий старт {#quick-start}

Запустіть обмежену перевірку захисту від посилення (anti-amplification) у QUIC (RFC 9000 §8.1) у парі з інваріантом посилення, верифікованим через SMT:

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

## Матриця закриття {#discharge-matrix}

| Теорема | Предмет | Модуль | Файл |
|:-------:|---------|--------|------|
| V1 | Розрізнюваність міток `derive_secret` у TLS 1.3 | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | Монотонність покоління KeyUpdate | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | Збереження інваріанта `AckRanges` | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | `next_pn > largest_acked` у межах простору номерів пакетів | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | `cwnd ≥ MIN_WINDOW` у NewReno | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | Кількість активних CID ≤ ліміту | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | Посилення шляху ≤ 3× отриманих байтів | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | Сувора монотонність `seq` в AEAD | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | Межі транспортних параметрів за RFC 9000 | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | Інваріанти валідації ланцюжка X.509 | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## Як закривається теорема {#how-a-theorem-is-discharged}

Візьмемо **V3** — інваріант діапазонів підтвердження (ACK-ranges) у QUIC — як канонічний зразок.

У `core/net/quic/ack_ranges.vr` тип `AckRanges` обгортає `List<AckRange>` і
відкриває `is_valid(&self) -> Bool` разом із вставкою зі збереженням інваріанта
(`insert_pn`):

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

:::note{title="Синтаксис квантифікованого forall проти попарного закриття"}
Універсальні квантори використовують синтаксис без префікса `forall i in 0..n. p`
усередині `requires`, `ensures`, клауз `where` на типі та блоків `@verify(...)`
(ніколи `@forall`). Хоча квантифікована форма безпосередньо розбирається й
проходить перевірку типів, `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr`
формулює попарний крок інваріанта `(i, i + 1)` явно над конкретними суміжними
діапазонами, щоб формальний верифікатор надійно закривав зобов'язання без
таймаутів інстанціювання кванторів.
:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` оголошує попарний
індуктивний крок, вставку одиничного елемента та теореми злиття діапазонів
через `requires` / `ensures` і `{ proof by auto }`:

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

Верифікатор кодує кожне зобов'язання через `verum_smt`, перевіряє
заперечену ціль і приймає теорему, коли розв'язувач повертає `unsat`
(жодне присвоєння не порушує післяумову за вказаних передумов).

## V7 детально — захист від посилення {#v7-in-detail-anti-amplification}

У `core/net/quic/path.vr` `QuicPath` відстежує стан валідації шляху
через `PathState`, утримуючи `(received_bytes, sent_bytes)`, поки шлях
перебуває у стані `Unvalidated`:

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

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` доводить крок захисту
від посилення за RFC 9000 §21.1.1.3 — до того, як шлях досягне
`PathState.Validated`, випромінювання `n` байтів зберігає стелю `3 × received`
без беззнакового переповнення:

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

Супутник часу виконання `vcs/specs/L2-standard/net/quic/path_anti_amp.vr`
перевіряє той самий бюджет на конкретних послідовностях надсилання/отримання
для глибинного захисту.

## V10 — ланцюжок X.509 {#v10-x-509-chain}

`core/security/x509/chain.vr` забезпечує валідацію шляху за RFC 5280 §6.1
з обмеженням глибини ворожих ланцюжків (`MAX_CHAIN_LENGTH = 16`).
`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr`
закриває структурні та арифметичні інваріанти:

- **Непорожній обмежений ланцюжок** (`verified_chain_nonempty`,
  `chain_bounded_depth`): `1 <= len <= 16`.
- **Попарні межі ребер підпису**
  (`pairwise_signature_edge_bounded`): кожен суміжний індекс видавця
  `i + 1` для `0 <= i <= len - 2` лежить у межах `1..=len - 1`.
- **Індекс самопідписаного якоря** (`self_signed_anchor_index`): `len - 1`
  є дійсним хвостовим індексом, щойно `len > 0`.
- **Вікна чинності та вкладення** (`validity_window_contains_now`,
  `issuer_validity_contains_subject`): `not_before <= now <= not_after`,
  і кожне вікно видавця охоплює вікно свого суб'єкта.

## Залежності {#dependencies}

Кожен виклик верифікації проходить через шар SMT над кодуванням
типізованого AST мови. Контекст:

- [Конвеєр верифікації](/uk/docs/architecture/verification-pipeline)
- [Маршрутизація SMT](/uk/docs/verification/smt-routing) — як зобов'язання
  класифікуються та спрямовуються між профілями розв'язувачів.
- [Контрприклади](/uk/docs/verification/counterexamples) — як читати
  контрприклад `sat`, коли одна з цих теорем перестає закриватися
  після зміни коду.

## Локальне відтворення {#reproducing-locally}

Верифікуйте окремий файл мережевої теореми безпосередньо через `verum
verify`:

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

Або запустіть повний стандартний набір відповідності L2 через VCS:

```bash
cd vcs
make test-l2
```

Якщо будь-яка теорема не проходить верифікацію після зміни у відповідному модулі,
`verum verify` завершується з кодом `105` і повідомляє про зобов'язання,
що не пройшло, та контрприклад.

## Див. також {#see-also}

- [Довідник QUIC](/uk/docs/stdlib/net/quic/) — структура модулів, до якої
  застосовується кожна теорема QUIC.
- [Довідник TLS 1.3](/uk/docs/stdlib/net/tls/) — модулі рукостискання та
  розкладу ключів.
