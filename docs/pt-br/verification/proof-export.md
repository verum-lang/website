---
sidebar_position: 9
title: "Exportação de Provas"
description: "Formatos de exportação suportados, recusa de alvos estrangeiros de prova, caminhos de saída, arquivos auxiliares de proveniência e requisitos de admissão para verum export."
locale: "pt-br"
canonicalId: "verification/proof-export"
canonicalSha256: "681cae3cb141cef7"
slug: "/pt-br/docs/verification/proof-export"
---

# Exportação de Provas {#proof-export}

`verum export` (e seu apelido `verum export-proofs`) fornece dois alvos de
exportação habilitados — **IR tipada versionada** (`typed-ir`) e
**Sintaxe Funcional do OWL 2** (`owl2-fs`) — enquanto **recusa** alvos
estrangeiros de prova (`lean`, `coq`, `dedukti`, `agda` e `metamath`) de
forma fail-closed antes de descobrir ou criar quaisquer arquivos de saída.

:::warning{title="Alvos estrangeiros de prova são recusados antes de E/S de arquivos"}
O exportador do projeto ainda não preserva o enunciado tipado exato do
código-fonte até renderizadores de assistentes de prova externos. Imprimir
`axiom name : Prop`, `sorry`, `Admitted`, `postulate` ou `$= ? $.` não
estabeleceria o enunciado de origem, e uma citação de fonte ou arquivo
auxiliar de proveniência não pode reparar uma tradução ausente. Solicitar
`lean`, `coq`, `dedukti`, `agda` ou `metamath` encerra com código `106`
(`FeatureNotImplemented`) e deixa qualquer saída existente selecionada pelo
usuário intacta.
:::

## Início rápido {#quick-start}

Verifique um teorema aritmético limpo localmente antes de exportar sua IR de prova tipada com `verum export --to typed-ir` (ou o apelido `verum export-proofs`):

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## Sinopse do comando {#command-synopsis}

Tanto `verum export` quanto `verum export-proofs` passam pela mesma
implementação em `crates/verum_cli/src/commands/export.rs`:

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| Flag / Argumento | Obrigatório | Comportamento |
|---|---|---|
| `--to <FORMAT>` | Sim | Seleciona o formato de destino (veja a tabela de formatos abaixo). |
| `[FILE]` | Apenas para `typed-ir` | Único arquivo-fonte `.vr` para verificar tipos e exportar. Não usado por `owl2-fs`, que percorre o projeto enraizado em `Verum.toml`. |
| `-o`, `--output <PATH>` | Não | Caminho do arquivo de destino. O padrão é `<source>.vtir` para `typed-ir` e `certificates/owl2-fs/export.ofn` para `owl2-fs`. Diretórios pais são criados automaticamente. |
| `--with-provenance` | Não | Para `owl2-fs`, grava um arquivo auxiliar de atribuição em `<output>.provenance.json`. Ignorado por `typed-ir`. Não habilita alvos estrangeiros de prova recusados e não carrega autoridade de prova. |

## Formatos de destino {#target-formats}

| Destino (`--to`) | Apelidos aceitos | Extensão | Status | Caminho de saída padrão | Comportamento de saída |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`, `vtir` | `.vtir` | Habilitado | `<source>.vtir` | `0` em exportação verificada; diferente de zero se a verificação de tipos falhar ou `[FILE]` for omitido |
| `owl2-fs` | `owl2_fs`, `ofn` | `.ofn` | Habilitado | `certificates/owl2-fs/export.ofn` | `0` na exportação; diferente de zero se nenhum manifesto for encontrado ou se E/S de arquivo falhar |
| `lean` | `lean4` | `.lean` | Recusado | Nada gravado | `106` (`FeatureNotImplemented`) |
| `coq` | `v` | `.v` | Recusado | Nada gravado | `106` (`FeatureNotImplemented`) |
| `dedukti` | `dk` | `.dk` | Recusado | Nada gravado | `106` (`FeatureNotImplemented`) |
| `agda` | — | `.agda` | Recusado | Nada gravado | `106` (`FeatureNotImplemented`) |
| `metamath` | `mm` | `.mm` | Recusado | Nada gravado | `106` (`FeatureNotImplemented`) |

Qualquer nome de formato não reconhecido (por exemplo `isabelle`) é
rejeitado na análise de argumentos com um diagnóstico de argumento inválido
e código de saída `1`.

## Exportando IR tipada (`--to typed-ir`) {#exporting-typed-ir-to-typed-ir}

`typed-ir` emite uma serialização JSON canônica, versionada e
autodescritiva de um único módulo Verum verificado
(`verum_compiler::typed_export`, esquema `verum-typed-ir` versão `2.0.0`)
após a verificação de tipos do front-end e antes do rebaixamento para
bytecode ou código nativo.

```bash
# Saída padrão: src/main.vtir
verum export --to typed-ir src/main.vr

# Caminho de saída explícito
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### Contrato e bytes canônicos {#contract-and-canonical-bytes}

1. **Verificado antes da exportação.** O front-end executa parsing
   completo, registro e inferência de tipos (`check_only`) antes de
   construir o artefato. Um arquivo com qualquer erro de tipo é rejeitado
   e não grava nenhum arquivo `.vtir`.
2. **Fronteira explícita de esquema.** Tipos de transmissão são
   convertidos explicitamente em vez de serem serializados diretamente a
   partir de estruturas internas da AST.
3. **Determinismo em bytes.** Mapas usam chaves ordenadas, declarações são
   ordenadas por nome, itens aninhados preservam a ordem do código-fonte e
   a saída é JSON formatado com quebra de linha final. Nenhum carimbo de
   data/hora, caminho absoluto de sistema de arquivos ou valor de ambiente
   entra no arquivo.
4. **Expressões estruturadas com fallback sem perdas.** Contratos
   (`requires`, `ensures`, `decreases`), atributos e corpos são emitidos
   estruturalmente quando cobertos, recorrendo a um nó explícito
   `Opaque { source }` renderizado pelo formatador canônico para formas
   não cobertas.
5. **Atributos literais.** Os atributos são preservados com seus nomes e
   argumentos renderizados do código-fonte para que backends externos possam
   indexar por eles.

Envelope de nível superior representativo:

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## Exportando ontologias OWL 2 (`--to owl2-fs`) {#exporting-owl-2-ontologies-to-owl2-fs}

`owl2-fs` percorre todos os arquivos `.vr` sob o diretório do manifesto do
projeto atual (pulando diretórios ocultos, `target/` e `node_modules/`),
constrói o `Owl2Graph` canônico compartilhado com
`verum audit --owl2-classify` e grava um documento `.ofn` na Sintaxe
Funcional OWL 2 da W3C ordenado para diffs determinísticos de CI.

```bash
# Saída padrão: certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# Caminho de saída personalizado mais arquivo auxiliar de proveniência (build/domain.ofn.provenance.json)
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

Consulte [Integração com OWL 2](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)
para o mapeamento exato de atributo para axioma, regras de IRI base e o
fluxo de ida e volta com `verum import --from owl2-fs`.

### Arquivo auxiliar de proveniência (`--with-provenance`) {#provenance-sidecar-with-provenance}

Quando `--with-provenance` é passado com `--to owl2-fs`, o Verum grava
`<output>.provenance.json` ao lado do arquivo `.ofn`.
Cada entrada registra a atribuição da declaração descoberta durante o
percurso do projeto:

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

O arquivo auxiliar abrange os axiomas, teoremas, lemas e corolários declarados no nível superior dos arquivos-fonte encontrados. Com `--with-provenance`, um erro ao percorrer ou analisar os arquivos, um marcador `@framework` malformado em qualquer uma dessas declarações ou um intervalo ambíguo no código-fonte interrompe a exportação antes que qualquer um dos dois arquivos de saída seja gravado.

| Campo do arquivo auxiliar | Significado |
|---|---|
| `schema_version` | Se alguma declaração tiver vários marcadores `@framework`, o arquivo inteiro usa a versão `2`. Caso contrário, usa a versão `1`. |
| `target_format` | String canônica do destino (`"owl2-fs"`). |
| `declaration_count` | Número de declarações `axiom`, `theorem`, `lemma` e `corollary` coletadas. |
| `declarations[].name`, `kind`, `source_file` | Identificador declarado, palavra-chave do tipo de declaração e caminho relativo ao manifesto. |
| `declarations[].framework_name`, `framework_citation` | Os dois campos descrevem o único marcador. Se não houver marcadores ou houver mais de um, ambos valem `null`. |
| `declarations[].frameworks` | Somente na versão `2`. Cada declaração lista os pares `{name, citation}` na ordem do código-fonte, incluindo repetições e nomes desconhecidos. Sem marcadores, a lista é `[]`. |
| `declarations[].discharge_strategy` | Sempre `"statement_only"` — indica metadados de atribuição sem termo de prova rebaixado. |
| `declarations[].obligation_hash`, `proof_term` | Campos reservados (`null`); proveniência não certifica nem reproduz provas. |

## Recusa de alvos estrangeiros de prova {#refusal-of-foreign-proof-targets}

Invocar `verum export` ou `verum export-proofs` com `lean`, `coq`, `dedukti`,
`agda` ou `metamath` falha imediatamente antes de varrer arquivos do
projeto ou modificar o sistema de arquivos:

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

Repetir o comando nunca sobrescreve um artefato existente e nunca o
substitui por um andaime admitido. Quaisquer andaimes históricos armazenados
em outro lugar permanecem entradas de migração não verificadas em vez de
certificados de prova.

## Artefatos distintos {#distinct-artifacts}

| Artefato | Significado |
|---|---|
| Julgamento `verum-native/1` | Enunciado nativo exato e certificado reproduzido pelo verificador portátil |
| Julgamento `verum-native-funext/1` | Reprodução nativa sob extensionalidade funcional dependente explicitamente selecionada |
| Portador `verum-source-pi-id/1` | Código-fonte real mais declaração selecionada, elaborado sob um perfil lógico explícito |
| Portador `verum-source-finite/1` | Corpo real de função finita e contratos, elaborados em um julgamento nativo para todas as entradas |
| `.vproof` | Certificado fechado mínimo aceito por `verum check-proof` sob seu próprio contrato de entrada |
| `SmtCertificate` | Envelope não confiável de solucionador carregando bytes de rastro opacos e um hash de obrigação; recusado por `replay_smt_cert` com `UnsupportedSmtCertificate` |
| IR tipada (`.vtir`) | Representação canônica de programa verificado (`verum-typed-ir` v`2.0.0`), não uma prova de teorema estrangeira |
| Saída OWL 2 (`.ofn`) | Representação de ontologia emitida a partir de atributos `@owl2_*`, não uma prova de contratos do código-fonte |
| Arquivo auxiliar de proveniência (`.provenance.json`) | Metadados de atribuição de código-fonte e `@framework(...)`, não um certificado de teorema |

## Renderizadores estrangeiros mantidos vs. caminhos de admissão habilitados {#retained-foreign-renderers-vs-enabled-admission-paths}

Os renderizadores estrangeiros internos mantidos na base de código são
componentes de implementação exercitados por controles de regressão de
renderização, e não caminhos habilitados de admissão de provas do projeto.
Aplicações suportadas preservam cada argumento explícito, e os
renderizadores recusam proposições intermediárias, vinculações com escopo ou
instanciações genéricas que não consigam traduzir fielmente, em vez de
descartar essas etapas para provar apenas uma conclusão final.

Verificações de formatação isoladas não estabelecem aceitação pelo
verificador de destino. Um controle independente e direcionado no Lean
verifica uma aplicação renderizada real e rejeita a mesma aplicação com um
argumento alterado, sem reivindicar solidez geral da tradução.

Para verificação de provas no código-fonte e nativas, use o
[perfil de sistemas de conhecimento](./knowledge-systems.md) ou o
[perfil explícito de função finita do código-fonte](../tooling/native-proof-replay.md#finite-source-function-contracts).

## Condições para habilitar um destino de prova {#conditions-for-enabling-a-proof-target}

Habilitar um destino de prova estrangeiro como exportador de certificados
de projeto exige todas as condições a seguir:

1. **Preservação completa do enunciado.** Vinculadores, níveis de universo,
   tipos dependentes, premissas, definições e axiomas admitidos devem ser
   traduzidos fielmente sem colapsar enunciados em marcadores vazios de `Prop`.
2. **Termos de prova habitados.** Um termo de prova deve habitar seu
   enunciado traduzido; um enunciado de proposição não é prova de si mesmo.
3. **Reprodução pelo verificador de destino.** O verificador de destino
   deve reproduzir o termo emitido sem suposição não declarada ou lacuna
   admitida.
4. **Proveniência e desfechos retidos.** Identidades de origem, identidades
   de destino e desfechos do verificador devem ser registrados junto ao
   certificado.

A preservação de provas é mais fraca do que conservatividade, fidelidade
ou equivalência de fundações. Cada propriedade metateórica mais forte exige
sua própria prova; um rótulo de framework não pode estabelecer nenhuma delas.

## Implementação e documentação relacionada {#implementation-and-related-documentation}

- Porta de admissão de exportação do projeto:
  [`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- Serializador de IR tipada:
  [`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- Elaborador independente de código-fonte:
  [`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [Fluxo de trabalho de verificação na CLI](./cli-workflow.md): códigos de saída (`101`, `105`, `106`) e contratos de comando.
- [Perfil de sistemas de conhecimento](./knowledge-systems.md): reprodução nativa e vinculada ao código-fonte reproduzível.
- [Integração com OWL 2](./owl2.md): fluxo de exportação e importação em Sintaxe Funcional.
