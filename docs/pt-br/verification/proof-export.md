---
sidebar_position: 9
title: "Exportação de provas"
description: "Documentação do Verum: Exportação de provas."
locale: "pt-br"
canonicalId: "verification/proof-export"
canonicalSha256: "f1d710e5d2eacbc7"
slug: "/pt-br/docs/verification/proof-export"
---

# Exportação de provas {#proof-export}

`verum export` atualmente **recusa** os alvos de prova Lean, Coq, Dedukti, Metamath e Agda
antes de criar arquivos de saída. O exportador do projeto ainda não
transporta o enunciado tipado exato do código-fonte até esses renderizadores. Imprimir
`axiom name : Prop`, `sorry`, `Admitted` ou um corpo de prova desconhecido não
estabeleceria esse enunciado. Uma citação de fonte ou arquivo auxiliar de proveniência não pode reparar
essa tradução ausente.

A recusa preserva a saída existente selecionada pelo usuário e emite um diagnóstico
explícito de não suporte. Repetir o comando não sobrescreve um artefato antigo
nem o substitui silenciosamente por um andaime. Andaimes históricos permanecem
entradas de migração inacabadas onde quer que tenham sido armazenados anteriormente.

## Artefatos distintos {#distinct-artifacts}

| Artefato | Significado |
|---|---|
| Julgamento `verum-native/1` | Enunciado nativo exato e certificado reproduzido pelo verificador portátil |
| Julgamento `verum-native-funext/1` | Reprodução nativa sob extensionalidade funcional dependente explicitamente selecionada |
| Portador `verum-source-pi-id/1` | Código-fonte real mais declaração selecionada, elaborado sob um perfil lógico explícito |
| Portador `verum-source-finite/1` | Corpo real de função finita e contratos, elaborados em um julgamento nativo para todas as entradas |
| `.vproof` | Certificado fechado mínimo aceito por `check-proof` sob seu próprio contrato de entrada |
| `SmtCertificate` | Envelope de resolvedor com fronteira de confiança de reprodução separada; reprodução estrutural não é autoridade de prova |
| IR tipada | Representação de programa, não uma prova de teorema estrangeira |
| Saída OWL 2 | Representação de ontologia, não automaticamente uma prova dos contratos do código-fonte |
| Arquivo auxiliar histórico de proveniência | Atribuição de fonte, não um certificado de teorema |

Os renderizadores estrangeiros mantidos são componentes de implementação, não caminhos
habilitados de admissão de prova do projeto. Aplicações suportadas preservam cada argumento
explícito. Um renderizador recusa proposições intermediárias, ligações com escopo ou
instanciações genéricas que não consiga traduzir fielmente; ele não pode descartar esses
passos e provar apenas a conclusão final. Testes de formatação por si só não
estabelecem aceitação pelo verificador-alvo. Um controle independente direcionado em Lean verifica
uma aplicação realmente renderizada e rejeita a mesma aplicação com um
argumento incorreto. Isso não estabelece a correção geral da tradução. Para verificação de código-fonte/nativa hoje, use o
[perfil de sistema de conhecimento](./knowledge-systems.md) ou o
[perfil explícito de função finita do código-fonte](../tooling/native-proof-replay.md#finite-source-function-contracts).

## Condições para habilitar um alvo de prova {#conditions-for-enabling-a-proof-target}

Uma tradução concluída deve preservar o enunciado completo do código-fonte: ligadores,
universos, tipos dependentes, premissas, definições e axiomas admitidos. Um termo de prova
deve habitar seu enunciado traduzido; uma proposição por si só não é sua
prova. O verificador-alvo deve reproduzir esse termo sem nenhuma suposição não declarada
ou lacuna admitida. Identidades de origem/destino e resultados do verificador devem ser preservados.

A preservação de provas é mais fraca do que conservatividade, fidelidade ou equivalência
de fundamentos. Essas propriedades precisam de suas próprias provas. Um único rótulo de
framework não pode estabelecer nenhuma delas.

O portão de admissão do projeto está em
[`commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs).
O elaborador independente de código-fonte está em
[`verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof).
