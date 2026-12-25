---
sidebar_position: 12
title: "Rede com tipos de refinamento — V1–V10"
description: "Como a pilha warp de TLS 1.3 + QUIC + X.509 descarrega dez obrigações de verificação por meio da camada SMT."
locale: "pt-br"
canonicalId: "verification/networking"
canonicalSha256: "e31a8992e63afe61"
slug: "/pt-br/docs/verification/networking"
---

# Rede com tipos de refinamento — V1–V10 {#refinement-typed-networking-v1-v10}

A pilha TLS 1.3 + QUIC + X.509 em Verum puro (codinome **warp**) inclui
**dez** obrigações de verificação que seu projeto exige que sejam válidas.
Cada uma possui um tipo de refinamento no local de chamada, de modo que a camada SMT as descarrega
em tempo de compilação — não são asserções em tempo de execução nem testes de unidade.

As dez obrigações decorrem do contrato de correção de protocolo que a
pilha deve manter diante da rede ao redor: boa formação da máquina de estados
do handshake TLS 1.3, monotonicidade dos números de pacote QUIC,
limites não degenerados da janela de controle de congestionamento, contabilidade
anti-amplificação, monotonicidade estrita de sequência AEAD, limites de
parâmetros de transporte e validação da cadeia X.509. A matriz abaixo nomeia
cada uma delas e vincula sua prova.

Esta página mapeia cada obrigação para seu arquivo de teorema, o tipo que
carrega o contrato e a tática de prova usada pelo resolvedor.

## Matriz de descarga {#discharge-matrix}

| Teorema | Assunto | Arquivo | Tempo de prova |
|:------:|---------|------|:----------:|
| V1 | Distinção de rótulos em `derive_secret` do TLS 1.3 | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2,4 s |
| V2 | Monotonicidade de geração de `KeyUpdate` | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2,7 s |
| V3 | Preservação de invariante em `AckRanges.insert` | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3,1 s |
| V4 | `next_pn > largest_acked` por espaço de PN | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1,8 s |
| V5 | `cwnd ≥ MIN_WINDOW` do NewReno | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2,2 s |
| V6 | Contagem de CIDs ativos ≤ limite | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1,9 s |
| V7 | Amplificação de caminho ≤ 3× bytes recebidos | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2,0 s |
| V8 | `seq` AEAD estritamente monotônico | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1,6 s |
| V9 | Limites de parâmetros de transporte | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2,5 s |
| V10 | Validação de cadeia X.509 | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3,4 s |

## Como um teorema é descarregado {#how-a-theorem-is-discharged}

Tome **V3** — o invariante de intervalos ACK — como padrão canônico.

O tipo `AckRanges` carrega seu invariante em um refinamento:

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // estritamente decrescente, lacuna ≥ 2
```

:::note{title="Sintaxe quantificada `forall` vs. descarga em pares"}

Quantificadores universais usam a sintaxe sem prefixo `forall i in 0..n. p` dentro de
cláusulas `requires`, `ensures`, `where` de tipo e blocos `@verify(...)` (nunca
`@forall`). Embora a forma quantificada passe pela análise sintática e verificação de tipos diretamente,
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` declara o passo de invariante
em pares `(i, i + 1)` explicitamente sobre intervalos adjacentes concretos para que o
verificador formal descarregue a obrigação de forma confiável sem estouros de tempo
de instanciação de quantificadores.

:::

`AckRanges.insert(pn)` carrega uma pós-condição:

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr` declara a obrigação:

```verum
@verify(formal)
theorem v3_insert_preserves_invariant
    (ranges: AckRanges, pn: UInt64) -> Bool
{
    let mut copy = ranges.clone();
    match copy.insert(pn) {
        Ok(_) => well_formed(&copy),
        Err(_) => true,
    }
}
```

`well_formed` é o mesmo predicado `forall` que o tipo carrega. O
verificador obtém a AST de `insert` (que reside em
`core/net/quic/ack_ranges.vr`), codifica-a via `verum_smt::backend`
e emite a condição de verificação
sobre `(ranges, pn)`. O compilador roteia por meio da estratégia
`refinement_reflection` de
[`verification/smt-routing`](/pt-br/docs/verification/smt-routing) e
retorna `unsat` (a negação da pós-condição é insatisfatível),
o que constitui a prova de validade.

## V7 em detalhes — anti-amplificação {#v7-in-detail-anti-amplification}

`Path` rastreia `bytes_sent` e `bytes_received` e controla a emissão
de saída:

```verum
public type Path is {
    state:           PathState,
    bytes_sent:      UInt64,
    bytes_received:  UInt64,
    // ...
};

implement Path {
    public fn can_send(&self, requested: UInt64) -> Result<(), PathError>
        ensures match state {
            PathState.Validated => true,
            _ => self.bytes_sent + requested <= 3 * self.bytes_received,
        };
}
```

V7 estabelece: enquanto o caminho não estiver validado, nenhuma chamada `can_send` pode retornar
`Ok(_)` se isso fizer `bytes_sent` ultrapassar o teto de 3×. O
resolvedor descarrega isso provando a implicação: `requested ≤
3*bytes_received - bytes_sent` (o único ramo que retorna Ok).

Acompanhamento em tempo de execução: `path_anti_amp.vr` exercita a mesma propriedade
por meio de dezenas de sequências de inserção para defesa em profundidade
com dupla leitura visual.

## V10 — cadeia X.509 {#v10-x-509-chain}

O mais estrutural dos dez. `VerifiedChain` carrega:

```verum
public type VerifiedChain is List<Certificate>
    where self.len() > 0
       && forall i in 0..self.len()-2.
              self[i+1].public_key.verify(
                  self[i].tbs_signed,
                  self[i].signature,
                  self[i].signature_alg)
       && (self[self.len()-1] in trust_store);
```

Três subcondições: não vazia, toda assinatura de aresta adjacente válida,
âncora no repositório de confiança. `chain.validate(chain, &trust)` é a
função construtiva cujo tipo de retorno é o `VerifiedChain` refinado
— portanto, chamá-la e desembrulhar o resultado produz o artefato de prova.

## Dependências {#dependencies}

Cada chamada de verificação roteia pela camada SMT sobre QF_AUFLIA módulo
a codificação da AST tipada da linguagem. Contexto:

- [Pipeline de verificação](/pt-br/docs/architecture/verification-pipeline)
- [Roteamento SMT](/pt-br/docs/verification/smt-routing) — quando usar SMT vs.
  reflexão de refinamento vs. o interpretador abstrato de fallback.
- [Contraexemplos](/pt-br/docs/verification/counterexamples) — como
  interpretar uma falha `unsat` quando um desses teoremas falha ao
  descarregar após uma alteração de código.

## Reproduzindo localmente {#reproducing-locally}

```bash
$ cd vcs
$ make test-l2-net
[…]
v1_derive_secret_theorem.vr      verify-pass   (2412 ms)
v2_key_update_theorem.vr         verify-pass   (2737 ms)
v3_ackranges_theorem.vr          verify-pass   (3104 ms)
v4_pn_monotonic_theorem.vr       verify-pass   (1851 ms)
v5_newreno_window_theorem.vr     verify-pass   (2189 ms)
v6_cid_cap_theorem.vr            verify-pass   (1923 ms)
v7_anti_amp_theorem.vr           verify-pass   (2037 ms)
v8_aead_seq_theorem.vr           verify-pass   (1647 ms)
v9_transport_params_theorem.vr   verify-pass   (2519 ms)
v10_chain_validation_theorem.vr  verify-pass   (3389 ms)
```

Se qualquer um dos dez mudar para `verify-fail` após uma alteração em seu
módulo subjacente, a alteração é rejeitada em tempo de compilação — a mesma
disciplina de um erro de tipo. O portão de CI executa cada obrigação contra
o corpus de rede `warp` a cada commit.

## Veja também {#see-also}

- [Referência de QUIC](/pt-br/docs/stdlib/net/quic/) — estrutura de módulos à qual cada
  teorema se aplica.
- [Referência de TLS 1.3](/pt-br/docs/stdlib/net/tls/) — lado do handshake.
