---
sidebar_position: 20
title: "Inspeção de certificados SMT"
description: "Documentação do Verum: inspeção de certificados SMT — formatos, pipeline de reprodução estrutural, backends, esquema JSON e limites de autoridade."
locale: "pt-br"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/pt-br/docs/tooling/cert-replay"
---

# `verum cert-replay` — Inspeção de certificados SMT {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay` inspeciona envelopes de certificados SMT (`SmtCertificate`),
executa o verificador estrutural intrínseco do Verum (`kernel_only`) e coleta
vereditos de reprodução por backend nos slots de verificadores reconhecidos.

O adaptador `kernel_only` verifica a integridade de conteúdo (`body_hash`
BLAKE3), a pertinência à teoria SMT-LIB, a decomposição de passos específica
do formato e a pertinência dos nomes de regras no registro canônico de regras.
Ele **não** verifica a validade lógica de cada passo de inferência desde suas
premissas até sua conclusão. Seu resultado bem-sucedido é, portanto,
`StructuralOnly`, e nunca `Accepted`.

Um certificado pode conter uma conclusão falsa pareada com um hash BLAKE3
recém-calculado e correspondente. Da mesma forma, reconhecer um nome de regra
como `refl` não estabelece que os dois termos na conclusão daquele passo
sejam iguais. Integridade e cobertura de nomes de regras são diagnósticos
úteis para detectar saída corrompida ou malformada de solucionadores, mas
nenhum dos dois remove um solucionador SMT da base de computação confiável.

Para termos de prova nativos verificados contra declarações exatas pelos
verificadores nativos confiáveis do Verum, use a
[reprodução nativa de provas](./native-proof-replay.md).

## Início rápido {#quick-start}

Modele o veredito de envelope `StructuralOnly` vs `Rejected` retornado por `verum cert-replay` antes de invocar backends externos de reprodução:

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## Referência de subcomandos {#subcommand-reference}

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### Modos de entrada (`--cert` vs. flags em linha) {#input-modes-cert-vs-inline-flags}

Tanto `replay` quanto `cross-check` aceitam um certificado de uma de duas
maneiras mutuamente exclusivas:

- **Entrada por arquivo (`--cert <FILE>`)**: lê um `SmtCertificate`
  serializado em JSON do disco e verifica seu `body_hash` armazenado contra
  o resumo BLAKE3 de `body`. Preferido para certificados persistidos e
  detecção de adulteração.
- **Entrada em linha (`--format`, `--theory`, `--conclusion`, `--body`)**:
  constrói um `SmtCertificate` em memória e calcula `body_hash`
  automaticamente a partir de `--body`. Todos dentre `--format`, `--theory`,
  `--conclusion` e `--body` devem ser fornecidos e não vazios.

Quando `--cert` é passado, as flags em linha são ignoradas.

### Opções comuns {#common-options}

| Flag | Padrão | Significado |
| --- | --- | --- |
| `--backend <BACKEND>` | *(obrigatório em `replay`; opcional e repetível em `cross-check`)* | Slot de backend a invocar. Em `cross-check`, omitir `--backend` executa todos os slots de backend externos ao lado da linha de base sempre ativa `kernel_only`. |
| `--cert <FILE>` | — | Caminho para um arquivo JSON `SmtCertificate` (por exemplo `proof.cert.json`). |
| `--format <FMT>` | `""` | Tag de formato de certificado em linha (obrigatória quando `--cert` é omitido). |
| `--theory <TH>` | `""` | Nome da teoria SMT-LIB em linha (obrigatório quando `--cert` é omitido). |
| `--conclusion <C>` | `""` | String de conclusão em forma de teorema em linha (obrigatória quando `--cert` é omitido). |
| `--body <BODY>` | `""` | Texto bruto do corpo do certificado em linha (obrigatório quando `--cert` é omitido). |
| `--require-consensus` | `false` | Em `cross-check`, afirma adicionalmente que todo backend diferente de `ToolMissing` retornou `Accepted`. |
| `--output <FMT>` | `plain` | Formato do relatório: `plain`, `json` ou `markdown`. |

## Esquema JSON do certificado (`proof.cert.json`) {#certificate-json-schema-proof-cert-json}

Arquivos passados para `--cert` desserializam diretamente em
`verum_verification::cert_replay::SmtCertificate`:

| Campo | Tipo | Obrigatório | Descrição |
| --- | --- | --- | --- |
| `format` | string | sim | Identificador de formato canônico em `snake_case` (veja `verum cert-replay formats`). |
| `theory` | string | sim | Tag de teoria SMT-LIB declarada (validada contra a lista de permissão `KNOWN_THEORIES` de 20 entradas). |
| `conclusion` | string | sim | Conclusão em forma de teorema reivindicada pelo certificado (deve ser não vazia). |
| `body` | string | sim | Carga útil bruta do rastro de prova específica do formato (deve ser não vazia). |
| `body_hash` | string | sim | Resumo BLAKE3 hexadecimal em minúsculas de 64 caracteres de `body`. Verificado por `kernel_only` para detectar modificação após a emissão. |
| `source_solver` | string \| `null` | não | String opcional de proveniência em formato livre identificando a compilação do verificador de origem. |

Exemplo de `proof.cert.json` usando o formato `verum_canonical`
independente de backend:

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## Formatos de certificado suportados (`verum cert-replay formats`) {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats` enumera os **6** formatos de certificado
reconhecidos pelo decompositor estrutural: quatro formatos de rastro neutros
em relação ao backend ou entre solucionadores, além de dois formatos de prova
nativos para os backends SMT primário e secundário.

| Formato / apelido | Sintaxe de rastro analisada por `decompose_cert` | Sintaxe de comentário |
| --- | --- | --- |
| `verum_canonical` (apelidos: `canonical`, `verum`) | Orientado a linhas: `step <id> <rule> [<premise>...] : <conclusion>` | `;` até o fim da linha |
| `alethe` | Formas entre parênteses: `(assume <id> <expr>)`, `(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`, `(anchor ...)` | `;` até o fim da linha |
| `lfsc_pattern` (apelido: `lfsc`) | S-expressões aninhadas cujos átomos de cabeçalho de lista resolvem no registro canônico de regras | `;` até o fim da linha |
| `open_smt` (apelidos: `opensmt`, `opensmt2`) | Orientado a linhas: `<id> := <rule> [<premise>...] : <conclusion>` | `;` até o fim da linha |
| `mathsat` (apelido: `mathsat5`) | Orientado a linhas: `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` até o fim da linha |
| Formato de prova nativo do solucionador primário | Árvore de S-expressões aninhadas `(rule_name <subproof>* <conclusion>)` percorrida em profundidade | `;` até o fim da linha |

Execute `verum cert-replay formats --output json` para inspecionar os 6
identificadores exatos de formato registrados na sua compilação da cadeia de
ferramentas:

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

Listar um formato significa que o decompositor estrutural consegue analisar sua
sintaxe de passos e verificar seus nomes de regras — isso **não** implica
reprodução semântica de inferências.

## Backends de reprodução reconhecidos (`verum cert-replay backends`) {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends` enumera os **6** slots de backend reconhecidos:

- **`kernel_only`** (apelido: `kernel`, `is_intrinsic: true`): linha de base
  integrada de inspeção estrutural do Verum. Sempre executa primeiro tanto em
  `replay` quanto em `cross-check`. Retorna `StructuralOnly` ou `Rejected`
  (nunca `Accepted`).
- **Slots de adaptadores externos** (`is_intrinsic: false`): `verit`,
  `open_smt` (apelidos: `opensmt`, `opensmt2`), `mathsat` (apelido:
  `mathsat5`), além dos slots de solucionador SMT primário e secundário
  impressos por `verum cert-replay backends`.

:::warning{title="Adaptadores externos de reprodução de inferência não estão implementados"}
Selecionar qualquer backend externo produz `ReplayVerdict::Error` com a
mensagem `certificate inference replay adapter for <backend> is not implemented`.
Instalar um executável de solucionador no `PATH` **não** implementa o
adaptador. Dublês de teste (`MockReplayEngine`) existem apenas em testes
unitários de crate e não podem ser selecionados pela CLI.
:::

Formato de exemplo de `verum cert-replay backends --output json`:

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## Estágios de inspeção estrutural e diagnósticos `Rejected` {#structural-inspection-stages-and-rejected-diagnostics}

Toda execução de `replay` e `cross-check` executa `KernelOnlyReplayEngine`
primeiro por meio de seis verificações sequenciais. Falhar em qualquer
verificação retorna `ReplayVerdict::Rejected` com um `reason` específico do
estágio:

| Estágio | Verificação realizada | `reason` de rejeição |
| --- | --- | --- |
| 1. Presença do corpo | `body` é não vazio | `empty body` |
| 2. Presença da conclusão | `conclusion` é não vazia | `empty conclusion` |
| 3. Lista de permissão de teoria | `theory` está em `KNOWN_THEORIES` (20 lógicas SMT-LIB: `QF_BV`, `QF_LIA`, `QF_LRA`, `QF_NIA`, `QF_NRA`, `QF_UF`, `QF_UFLIA`, `QF_UFLRA`, `QF_UFNIA`, `QF_UFNRA`, `LIA`, `LRA`, `NIA`, `NRA`, `UF`, `UFLIA`, `UFLRA`, `UFNIA`, `UFNRA`, `ALL`) | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. Integridade BLAKE3 | O resumo hexadecimal BLAKE3 recalculado de `body` é igual a `body_hash` | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. Decomposição de passos | `decompose_cert` analisa `body` para `format` em um ou mais registros `InferenceStep` | `cert body malformed (line N): <detail>` ou `cert body decomposed to zero steps` |
| 6. Registro de nomes de regras | A `rule` de cada passo mapeia para uma entrada em `KERNEL_RULE_REGISTRY` (proposicional/resolução, De Morgan/ITE/XOR, igualdade, modus ponens/suposições, quantificadores/vinculadores, aritmética linear/não linear, arrays, reescritas, definições e marcadores de fechamento) | `rules not in canonical kernel-rule registry: <sorted list>` |

Quando todas as seis verificações passam, `kernel_only` emite
`StructuralOnly` com `detail`:

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## Exemplos práticos {#worked-examples}

### Inspeção estrutural em linha (texto simples) {#inline-structural-inspection-plain-text}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

O comando imprime o relatório completo e sai com código diferente de zero porque
a inspeção estrutural por si só não estabelece autoridade de prova.

### Relatório JSON (`--output json`) {#json-report-output-json}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Relatório Markdown (`--output markdown`) {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### Certificado rejeitado (regra não registrada) {#rejected-certificate-unregistered-rule}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### Relatório de verificação cruzada (`verum cert-replay cross-check`) {#cross-check-report-verum-cert-replay-cross-check}

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## Autoridade do resultado e status de saída {#result-authority-and-exit-status}

| Resultado | Significado | Estabelece autoridade de prova? |
| --- | --- | --- |
| `StructuralOnly` | Integridade, teoria, sintaxe e nomes de regras inspecionados; validade lógica da inferência não verificada. | Não |
| `Accepted` | O adaptador selecionado reverificou os passos da prova e aceitou o certificado (exige um adaptador de reprodução de inferência implementado com um limite de confiança explícito). | Depende do adaptador |
| `Rejected` | A inspeção ou reprodução rejeitou o artefato; inspecione `reason` para ver o estágio que falhou. | Não |
| `ToolMissing` | O executável de reprodução externo solicitado não estava disponível no `PATH`. | Não |
| `Error` | O adaptador de reprodução não está implementado ou falhou com um erro interno/de transporte. | Não |

### Contrato de código de saída {#exit-code-contract}

- `verum cert-replay formats` e `verum cert-replay backends` saem com `0`
  quando `--output` é válido.
- `verum cert-replay replay` e `verum cert-replay cross-check` sempre
  imprimem seu relatório (`plain`, `json` ou `markdown`) antes de retornar o
  status. Ambos saem com **código diferente de zero** sempre que a autoridade
  de prova está ausente — inclusive quando `kernel_only` retorna
  `StructuralOnly`, quando um backend externo retorna `Error` ou
  `ToolMissing`, ou quando `cross-check` é executado sem
  `--require-consensus`. Remover `--require-consensus` nunca transforma
  inspeção estrutural ou adaptadores ausentes em um código de saída de sucesso.

A certificação nativa de teoremas exige uma declaração bem formada, um termo
de prova verificado contra ela, suposições explícitas e elaboração fiel a
partir do código-fonte. A certificação entre formatos exige adicionalmente
tradução que preserve a declaração e verificação pelo sistema de destino. Nem
um nome de arquivo de certificado nem uma aprovação em inspeção estrutural
estabelecem essas obrigações.

## Contrato de validação {#validation-contract}

| Regra | Erro |
| --- | --- |
| `--output` não é `plain` / `json` / `markdown` | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| `--format` desconhecido | Erro de argumento inválido listando nomes e apelidos de formato reconhecidos |
| `--backend` desconhecido | Erro de argumento inválido listando nomes de backend reconhecidos |
| `--theory`, `--conclusion` ou `--body` em linha vazio | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| Arquivo `--cert` ilegível ou JSON inválido | Falha de E/S ou `cert file <path> must be valid SmtCertificate JSON: ...` |

## Veja também {#see-also}

- **[Reprodução nativa de provas](./native-proof-replay.md)** — julgamentos
  nativos verificados pelo núcleo (`verum-native/1`) e portadores de prova do
  código-fonte.
- **[Verificação → exportação de provas](../verification/proof-export.md)** —
  tabela de distinção de artefatos e fronteiras atuais de exportação.
- **[Verificação → núcleo confiável](../verification/trusted-kernel.md)** —
  o `proof_checker` nativo portável e a base de computação confiável.
- **[Referência da CLI](./cli.md#smt-certificate-replay)** — resumo da CLI de
  nível superior.
