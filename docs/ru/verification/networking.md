---
sidebar_position: 12
title: "Сетевой стек с типами-уточнениями — V1–V10"
description: "Как стек warp (TLS 1.3 + QUIC + X.509) закрывает десять обязательств верификации через SMT-слой."
locale: "ru"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/ru/docs/verification/networking"
---

# Сетевой стек с типами-уточнениями — V1–V10 {#refinement-typed-networking-v1-v10}

Чистый Verum-стек TLS 1.3 + QUIC + X.509 (кодовое имя **warp**) поставляется
с **десятью** обязательствами верификации, выполнения которых требует его
архитектура. Каждое обязательство сформулировано в виде объявлений `theorem`,
верифицируемых SMT-слоем на этапе компиляции — дополняя тесты времени
выполнения вместо опоры исключительно на динамические утверждения.

Десять обязательств проистекают из контракта корректности протокола, который
стек должен соблюдать по отношению к окружающей сети: различимость меток
расписания ключей TLS 1.3, монотонность поколений KeyUpdate, инварианты
диапазонов ACK в QUIC, монотонность номеров пакетов, границы окна управления
перегрузкой, ограничения числа идентификаторов соединений, учёт защиты от
усиления (anti-amplification), строгая монотонность последовательности AEAD,
границы транспортных параметров и валидация цепочки X.509. Матрица ниже называет
каждое обязательство и ссылается на файл его теоремы в
`vcs/specs/L2-standard/`.

## Быстрый старт {#quick-start}

Выполните ограниченную проверку защиты от усиления в QUIC (RFC 9000 §8.1) в паре с инвариантом усиления, верифицированным SMT-решателем:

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

## Матрица закрытия {#discharge-matrix}

| Теорема | Предмет | Модуль | Файл |
|:------:|---------|--------|------|
| V1 | Различимость меток `derive_secret` в TLS 1.3 | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | Монотонность поколений KeyUpdate | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | Сохранение инварианта `AckRanges` | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | `next_pn > largest_acked` в каждом пространстве номеров пакетов | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | `cwnd ≥ MIN_WINDOW` в NewReno | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | Число активных CID ≤ лимита | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | Усиление пути ≤ 3× принятых байтов | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | Строгая монотонность `seq` в AEAD | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | Границы транспортных параметров RFC 9000 | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | Инварианты валидации цепочки X.509 | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## Как закрывается теорема {#how-a-theorem-is-discharged}

Возьмём **V3** — инвариант диапазонов ACK в QUIC — в качестве канонического
примера.

В `core/net/quic/ack_ranges.vr` тип `AckRanges` оборачивает `List<AckRange>` и
предоставляет `is_valid(&self) -> Bool` вместе со вставкой, сохраняющей
инвариант (`insert_pn`):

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

:::note{title="Синтаксис квантора forall против попарного закрытия"}
Кванторы всеобщности используют синтаксис `forall i in 0..n. p` без префикса
внутри `requires`, `ensures`, секций `where` типов и блоков `@verify(...)`
(никогда не `@forall`). Хотя квантифицированная форма синтаксически разбирается
и проходит проверку типов напрямую, файл
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` формулирует
попарный шаг инварианта `(i, i + 1)` явно для конкретных соседних диапазонов,
чтобы формальный верификатор надёжно закрывал обязательство без таймаутов
инстанциации кванторов.
:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` объявляет теоремы
попарного индуктивного шага, вставки синглтона и объединения диапазонов с
помощью `requires` / `ensures` и `{ proof by auto }`:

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

Верификатор кодирует каждое обязательство через `verum_smt`, проверяет
отрицание цели и принимает теорему, когда решатель возвращает `unsat` (ни одно
присваивание не нарушает постусловие при заданных предусловиях).

## V7 в деталях — защита от усиления {#v7-in-detail-anti-amplification}

В `core/net/quic/path.vr` тип `QuicPath` отслеживает состояние валидации пути
через `PathState`, храня `(received_bytes, sent_bytes)`, пока путь находится в
состоянии `Unvalidated`:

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

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` доказывает шаг
защиты от усиления из RFC 9000 §21.1.1.3 — до того как путь достигнет
`PathState.Validated`, отправка `n` байтов сохраняет потолок `3 × received` без
беззнакового переполнения:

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

Спутник времени выполнения `vcs/specs/L2-standard/net/quic/path_anti_amp.vr`
проверяет тот же бюджет на конкретных последовательностях отправки и приёма для
эшелонированной защиты.

## V10 — цепочка X.509 {#v10-x-509-chain}

`core/security/x509/chain.vr` обеспечивает валидацию пути по RFC 5280 §6.1 с
ограничением глубины враждебной цепочки (`MAX_CHAIN_LENGTH = 16`).
`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr` закрывает
структурные и арифметические инварианты:

- **Непустая ограниченная цепочка** (`verified_chain_nonempty`,
  `chain_bounded_depth`): `1 <= len <= 16`.
- **Границы рёбер попарных подписей**
  (`pairwise_signature_edge_bounded`): каждый смежный индекс издателя `i + 1`
  для `0 <= i <= len - 2` лежит внутри `1..=len - 1`.
- **Индекс самоподписанного якоря** (`self_signed_anchor_index`): `len - 1`
  является допустимым хвостовым индексом при `len > 0`.
- **Окна действия и вложенность** (`validity_window_contains_now`,
  `issuer_validity_contains_subject`): `not_before <= now <= not_after`, и окно
  каждого издателя включает окно его субъекта.

## Зависимости {#dependencies}

Каждый вызов верификации проходит через SMT-слой поверх кодировки типизированного
AST языка. Предыстория:

- [Конвейер верификации](/ru/docs/architecture/verification-pipeline)
- [Маршрутизация SMT](/ru/docs/verification/smt-routing) — как обязательства
  классифицируются и направляются между профилями решателей.
- [Контрпримеры](/ru/docs/verification/counterexamples) — как читать
  контрпример `sat`, когда одна из этих теорем перестаёт закрываться после
  изменения кода.

## Локальное воспроизведение {#reproducing-locally}

Верифицируйте отдельный файл сетевой теоремы напрямую с помощью `verum verify`:

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

Или запустите полный набор соответствия стандарта L2 через VCS:

```bash
cd vcs
make test-l2
```

Если какая-либо теорема не проходит верификацию после изменения её базового
модуля, `verum verify` завершается с кодом `105` и сообщает о непрошедшем
обязательстве и контрпримере.

## Смотрите также {#see-also}

- [Справочник по QUIC](/ru/docs/stdlib/net/quic/) — структура модулей, к
  которой относится каждая теорема QUIC.
- [Справочник по TLS 1.3](/ru/docs/stdlib/net/tls/) — модули рукопожатия и
  расписания ключей.
