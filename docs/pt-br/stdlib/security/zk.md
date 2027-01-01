---
sidebar_position: 9
title: "zk — conhecimento zero Halo2 + STARK"
description: "Halo2 + KZG10 (estilo Plonk sobre BLS12-381) e STARK + FRI (seguro pós-quântico, configuração transparente). Dois sistemas complementares de provas de conhecimento zero que compartilham um design de DSL de circuitos."
status: partial
status_detail: "Ring 5 (domain). Motores Halo2 + KZG10 e STARK + FRI em Verum puro; core-tests/security/zk/halo2/{circuit, prover, srs, verifier} e core-tests/security/zk/stark/{air, prover} passam sob o interpretador, enquanto core-tests/security/zk/stark/verifier permanece não verificado e a paridade com AOT nativo é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/pt-br/docs/stdlib/security/zk"
---

# `core.security.zk` — sistemas de provas de conhecimento zero {#core-security-zk-zero-knowledge-proof-systems}

**Ring 5 (`domain`) — Motores de prova Halo2 + KZG10 e STARK + FRI em Verum puro**

O módulo fornece motores **Halo2 + KZG10** e **STARK + FRI** em Verum puro
(`core/security/zk/halo2/engine.vr` e `core/security/zk/stark/engine.vr`),
sem shims em C/C++ e sem intrínsecas de runtime não registradas. Ambos oferecem
construtores de circuitos/AIR, avaliadores iterativos, geração de provas e verificação.
A tabela apresenta as características dos sistemas de provas subjacentes.

| Sistema | Configuração (Setup) | Seguro pós-quântico | Tamanho da prova | Tempo do verificador | Melhor uso |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | SRS universal (uma cerimônia, qualquer circuito) | ✗ (BLS12-381 + DLog) | ~1–2 KB | ~3–5 ms | provas de rollup, agregação recursiva, provas de curta duração |
| **STARK + FRI** | transparente (apenas escolha de corpo e hash) | ✓ (apenas resistência a colisões) | ~50–200 KB | ~5–15 ms | atestações de longa duração, implantações pós-quânticas |

Ambos os sistemas compartilham o **padrão de design de DSL de circuitos**: o usuário
constrói uma descrição imutável da relação a ser provada
(`Circuit` para Halo2, `Air` para STARK) e, em seguida, invoca o provador
com as entradas de testemunha (witness). Os artefatos do lado do verificador (`VerifyingKey` /
`AirVk`) são endereçados por conteúdo.

---

## Quando escolher qual {#choosing-a-proof-system}

### Escolha Halo2 se {#choose-halo2-if}

* Você precisa de **provas minúsculas** na rede (1–2 KB contra 50–200 KB).
* Você precisa de **composição recursiva de provas** — provar N provas em
  uma única prova externa sucinta, usada por agregadores de rollup.
* Seu modelo de confiança aceita uma cerimônia única de SRS universal.
* Você precisa da velocidade máxima de verificação para alto volume de provas.

### Escolha STARK se {#choose-stark-if}

* Você precisa de **segurança pós-quântica** nativa. O STARK baseia-se
  apenas na resistência a colisões da função de hash subjacente; suposições de reticulados e
  pareamentos não se aplicam.
* Você precisa de **configuração transparente** — sem cerimônia, sem resíduos tóxicos.
* Você está otimizando para a taxa de transferência do provador em GPUs convencionais.
* Seu verificador comporta 50–200 KB por prova.

Os dois sistemas não são mutuamente exclusivos — uma implantação híbrida
usa Halo2 para caminhos quentes de rollup e STARK para atestações de arquivamento
de longa duração.

---

## Layout de circuito Halo2 {#halo2-circuit-layout}

`core.security.zk.halo2` exporta `CircuitColumnType`, `GateConstraint`,
`ConfigureContext`, `Circuit`, `ProvingKey`, `VerifyingKey` e `precompute`.
A configuração atribui índices consecutivos de forma independente às colunas de
advice, instance, fixed e selector. `build(k)` consome a configuração e
retorna suas colunas, seletores, portas e consultas (lookups) na ordem de declaração. A
contagem de linhas é `2^k` e deve caber em um `Int` com sinal.

### Início rápido {#quick-start}

```verum
mount core.security.zk.halo2.{ConfigureContext, GateConstraint, Gate};

fn main() {
    let mut cfg = ConfigureContext.new();
    let x = cfg.alloc_advice("x");
    let expected = cfg.alloc_instance("public x");
    let selector = cfg.alloc_selector("on");
    let equation = GateConstraint.column(x).sub(GateConstraint.column(expected));
    cfg.add_gate(Gate.new("public equality", selector, [equation]));
    match cfg.build(5) {
        Result.Ok(circuit) => {
            assert(circuit.dimension_exponent() == 5);
            assert(circuit.column_count() == 3 && circuit.gate_count() == 1);
        }
        Result.Err(_) => assert(false, "expected a valid layout"),
    }
}
```

Cada porta precisa de pelo menos uma restrição. Uma consulta (lookup) precisa de um seletor alocado
e de uma coluna fixa de tabela para cada expressão de entrada. `set_membership_constraint`
adiciona uma consulta de coluna única e rejeita uma tabela do tipo errado.
`gate_count()`, `lookup_count()`, `selector_count()` e `column_count()` inspecionam
o layout armazenado.

`UniversalSrs.capacity_exponent()` fornece sua dimensão suportada. `precompute`
valida esse expoente em relação ao circuito antes de derivar as chaves de prova e
de verificação. O motor Halo2 em Verum puro (`core/security/zk/halo2/engine.vr`)
implementa NTT/INTT radix-2 de Cooley-Tukey em BLS12-381 `F_r` e LDE em coset,
cerimônia universal SRS KZG10 (`setup`, `setup_with_entropy`, `verify`,
`serialize`, `load`) sobre BLS12-381 `G1`/`G2`, um achatador e avaliador iterativo (sem recursão)
de `GateConstraint`, portas customizadas, booleanidade de seletores,
argumentos de permutação de restrição de cópia Plonk, argumentos de consulta Halo2, fragmentação
de quociente, além de abertura multiponto em lote KZG10 e verificação em lote.

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

Reed-Solomon IOP com teste de baixo grau FRI. Seguro pós-quântico
sob resistência a colisões da função de hash. Configuração
transparente. Usado por StarkWare, RISC Zero, Plonky3 e designs recursivos de zk-VM.

### Submódulos {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — AIR DSL: Expr (polinômio sobre células do traço) /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — Motor STARK + FRI em Verum puro (corpos, NTT, Merkle, DEEP-ALI, FRI)
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — Representação Algébrica Intermediária {#air-algebraic-intermediate-representation}

Em um STARK, a afirmação do provador é "existe um *traço* (uma
sequência de N linhas de K elementos de corpo cada) tal que:

1. toda linha, exceto a última, satisfaz a *restrição de transição*
   em relação à sua sucessora;
2. algumas células específicas satisfazem as *restrições de fronteira*."

A AIR é a *linguagem* na qual ambos os tipos de restrição são
expressos: polinômios multivariados de baixo grau sobre as colunas do traço.

### Escolha de corpo {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — amigável a SIMD, família M31
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — amigável a NTT, Plonky3
    | Custom { public modulus: List<Byte> };
```

### Superfície da API {#api-surface}

```verum
mount core.security.zk.stark.{
    Air, AirBuilder, AirError, BoundaryConstraint, Expr,
    FieldChoice, TraceLayout, TransitionConstraint,
};

fn relation() -> Result<Air, AirError> {
    let mut builder = AirBuilder.new(FieldChoice.Goldilocks, TraceLayout.new(4, 2));
    let step = Expr.next(1).sub(Expr.cell(0).mul(Expr.cell(1)));
    builder.add_transition(TransitionConstraint.new("step", step));
    let value: List<Byte> = [0; 8];
    builder.add_boundary(BoundaryConstraint.new("initial", 1, 0, value));
    builder.with_public_input_arity(1).build()
}
```

`build()` consome o construtor. Ele verifica a contagem de linhas em potência de dois, a contagem
positiva de colunas, o comprimento em bytes representável e a aridade da entrada pública. Cada transição
pode referenciar a linha atual ou a próxima. Colunas, linhas de fronteira e expoentes
polinomiais são verificados antes de a AIR ser retornada. `prove()` verifica a contagem de
entradas e o formato do traço antes de solicitar a geração da prova. Uma linha final parcial
relata o comprimento real do traço em bytes e os bytes necessários por linha.


### Parâmetros de prova {#proof-params}

`ProofParams.{fast, production}` são orçamentos predefinidos para o compromisso entre
solidez (soundness) e tamanho:

* `fast()` — solidez de 100 bits, provador rápido. Adequado para testnet,
  ambientes de desenvolvimento e provas de baixo risco.
* `production()` — solidez de 128 bits, provador mais lento, provas maiores.

Ou construa um literal de registro diretamente (`ProofParams { blowup_factor, num_queries, grinding_factor }`; todos os três campos são `public`).

### Geração e verificação de provas {#proof-generation-and-verification}

O motor STARK em Verum puro (`core/security/zk/stark/engine.vr`) implementa
todo o pipeline de geração e verificação de provas diretamente em Verum, sem vínculos
com provadores externos:

- **Corpos finitos**: Goldilocks (`p = 2^64 - 2^32 + 1`), BabyBear (`2^31 - 2^27 + 1`), extensão quadrática de Mersenne31 `F_{p^2}` (2-adicidade 32) e módulos primos arbitrários customizados via `BigUint`.
- **Aritmética polinomial e de traço**: NTT/INTT radix-2 iterativa de Cooley-Tukey, extensão de baixo grau em coset e avaliação e limitação de grau iterativas em pré-ordem de `AirTerm` (sem recursão).
- **Compromissos e FRI**: árvores de Merkle BLAKE3 com separação de domínio RFC 6962, transcrição de esponja Fiat-Shamir, polinômio de composição DEEP-ALI, dobramento FRI, proof-of-work grinding e verificação única ou em lote.

## Módulos relacionados {#related-modules}

* [`core.security.ecc.bls12_381`](/pt-br/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  — backend de pareamento para Halo2 + KZG10.
* [`core.hash.crypto.blake3`](/pt-br/docs/stdlib/hash#blake3) —
  backend de compromisso Merkle para STARK.

---

## Referências {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, "[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)" (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, "Constant-Size Commitments to Polynomials and Their Applications" (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, "[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)" (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, "[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)" (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, "[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)" (FRI, 2018)
* StarkWare, "[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)" (2021)
