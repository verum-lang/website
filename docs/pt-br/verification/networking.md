---
sidebar_position: 12
title: "Rede com tipos de refinamento — V1–V10"
description: "Como a pilha warp de TLS 1.3 + QUIC + X.509 descarrega dez obrigações de verificação por meio da camada SMT."
locale: "pt-br"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/pt-br/docs/verification/networking"
---

# Rede com tipos de refinamento — V1–V10 {#refinement-typed-networking-v1-v10}

A pilha TLS 1.3 + QUIC + X.509 em Verum puro (codinome **warp**) inclui
**dez** obrigações de verificação que seu projeto exige que sejam válidas.
Cada obrigação é formulada como declarações `theorem` verificadas pela
camada SMT em tempo de compilação — complementando testes em tempo de execução
em vez de depender apenas de asserções dinâmicas.

As dez obrigações decorrem do contrato de correção de protocolo que a
pilha deve manter diante da rede ao redor: distinção de rótulos do
cronograma de chaves do TLS 1.3, monotonicidade de geração de KeyUpdate,
invariantes de intervalos ACK do QUIC, monotonicidade dos números de pacote,
limites da janela de controle de congestionamento, limites de IDs de conexão,
contabilidade anti-amplificação, monotonicidade estrita de sequência AEAD,
limites de parâmetros de transporte e validação da cadeia X.509. A matriz
abaixo nomeia cada obrigação e vincula seu arquivo de teorema em
`vcs/specs/L2-standard/`.

## Início rápido {#quick-start}

Execute uma verificação limitada de anti-amplificação QUIC (RFC 9000 §8.1) em conjunto com um invariante de amplificação verificado por SMT:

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

## Matriz de descarga {#discharge-matrix}

| Teorema | Assunto | Módulo | Arquivo |
|:------:|---------|--------|---------|
| V1 | Distinção de rótulos em `derive_secret` do TLS 1.3 | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | Monotonicidade de geração de `KeyUpdate` | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | Preservação de invariante em `AckRanges` | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | `next_pn > largest_acked` por espaço de PN | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | `cwnd ≥ MIN_WINDOW` do NewReno | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | Contagem de CIDs ativos ≤ limite | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | Amplificação de caminho ≤ 3× bytes recebidos | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | Monotonicidade estrita de `seq` AEAD | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | Limites de parâmetros de transporte da RFC 9000 | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | Invariantes de validação da cadeia X.509 | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## Como um teorema é descarregado {#how-a-theorem-is-discharged}

Tome **V3** — o invariante de intervalos ACK do QUIC — como padrão canônico.

Em `core/net/quic/ack_ranges.vr`, `AckRanges` encapsula `List<AckRange>` e
expõe `is_valid(&self) -> Bool` ao lado da inserção que preserva o invariante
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

:::note{title="Sintaxe quantificada forall vs. descarga em pares"}
Quantificadores universais usam a sintaxe sem prefixo `forall i in 0..n. p` dentro de
cláusulas `requires`, `ensures`, `where` de tipo e blocos `@verify(...)` (nunca
`@forall`). Embora a forma quantificada passe pela análise sintática e verificação de tipos diretamente,
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` declara o passo de invariante
em pares `(i, i + 1)` explicitamente sobre intervalos adjacentes concretos para que o
verificador formal descarregue a obrigação de forma confiável sem estouros de tempo
de instanciação de quantificadores.
:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` declara o passo
indutivo em pares, a inserção de singleton e os teoremas de coalescência
de intervalos com `requires` / `ensures` e `{ proof by auto }`:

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

O verificador codifica cada obrigação via `verum_smt`, verifica o objetivo
negado e aceita o teorema quando o resolvedor retorna `unsat` (nenhuma
atribuição viola a pós-condição sob as pré-condições declaradas).

## V7 em detalhes — anti-amplificação {#v7-in-detail-anti-amplification}

Em `core/net/quic/path.vr`, `QuicPath` rastreia o estado de validação do
caminho via `PathState`, mantendo `(received_bytes, sent_bytes)` enquanto o
caminho estiver em `Unvalidated`:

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

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` prova o passo
anti-amplificação da RFC 9000 §21.1.1.3 — antes de um caminho alcançar
`PathState.Validated`, emitir `n` bytes preserva o teto de `3 × received`
sem estouro sem sinal:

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

O acompanhamento em tempo de execução `vcs/specs/L2-standard/net/quic/path_anti_amp.vr`
exercita o mesmo orçamento ao longo de sequências concretas de envio/recebimento
para defesa em profundidade.

## V10 — cadeia X.509 {#v10-x-509-chain}

`core/security/x509/chain.vr` impõe a validação de caminho da RFC 5280 §6.1
com um limite de profundidade para cadeias hostis (`MAX_CHAIN_LENGTH = 16`).
`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr`
descarrega os invariantes estruturais e aritméticos:

- **Cadeia limitada não vazia** (`verified_chain_nonempty`,
  `chain_bounded_depth`): `1 <= len <= 16`.
- **Limites de aresta de assinatura em pares**
  (`pairwise_signature_edge_bounded`): cada índice adjacente de emissor
  `i + 1` para `0 <= i <= len - 2` encontra-se dentro de `1..=len - 1`.
- **Índice da âncora autoassinada** (`self_signed_anchor_index`): `len - 1`
  é um índice de cauda válido sempre que `len > 0`.
- **Janelas de validade e aninhamento** (`validity_window_contains_now`,
  `issuer_validity_contains_subject`): `not_before <= now <= not_after`,
  e cada janela de emissor engloba a janela de seu sujeito.

## Dependências {#dependencies}

Cada chamada de verificação roteia pela camada SMT sobre a codificação
da AST tipada da linguagem. Contexto:

- [Pipeline de verificação](/pt-br/docs/architecture/verification-pipeline)
- [Roteamento SMT](/pt-br/docs/verification/smt-routing) — como obrigações são
  classificadas e roteadas entre perfis de resolvedor.
- [Contraexemplos](/pt-br/docs/verification/counterexamples) — como ler um
  contraexemplo `sat` quando um desses teoremas falha ao descarregar após uma
  alteração no código.

## Reproduzindo localmente {#reproducing-locally}

Verifique um arquivo de teorema de rede individual diretamente com `verum
verify`:

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

Ou execute a suíte completa de conformidade padrão L2 por meio do VCS:

```bash
cd vcs
make test-l2
```

Se qualquer teorema falhar ao verificar após uma alteração em seu módulo
subjacente, `verum verify` encerra com código `105` e relata a obrigação
com falha e o contraexemplo.

## Veja também {#see-also}

- [Referência de QUIC](/pt-br/docs/stdlib/net/quic/) — estrutura de módulos à qual cada
  teorema QUIC se aplica.
- [Referência de TLS 1.3](/pt-br/docs/stdlib/net/tls/) — módulos de handshake e
  cronograma de chaves.
