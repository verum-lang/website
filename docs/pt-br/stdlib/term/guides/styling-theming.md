---
sidebar_position: 2
title: Estilização e temas
description: Cores, modificadores, temas e redução perceptual para terminais de 16 cores.
locale: "pt-br"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "41fab901441cd7c5"
slug: "/pt-br/docs/stdlib/term/guides/styling-theming"
status: partial
status_detail: "Guia para core.term.style; core-tests/term/style/color passa no interpretador (partial), enquanto as suítes modifier, theme e profile e a paridade AOT nativa exigem validação separada."
---

# Estilização e temas {#styling-themes}

Cada pixel visível em uma TUI Verum carrega um `Style`:

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None` significa "usar o estilo da célula ao redor". Isso permite que widgets herdem
estilos de forma elegante e que bordas de `Block` usem um estilo enquanto a área interna
usa outro.

## Início rápido {#quick-start}

Faça o parsing de uma cor hexadecimal de 24 bits com `Rgb.from_hex` e construa um valor de atributo estilizado:

```verum
mount core.term.style.{Color, Rgb, Style};

fn main() {
    let rgb = Rgb.from_hex(&"#1e90ff").unwrap();
    let style = Style.new().bold().italic().fg(Color.TrueColor(rgb));
    assert_eq(rgb.r, 30);
    assert_eq(rgb.g, 144);
    assert_eq(rgb.b, 255);
    let _s = style;
    print(f"term style ok: rgb({rgb.r},{rgb.g},{rgb.b})");
}
```

## Cores {#colors}

```verum
public type Color is
    | Reset
    | Black   | DarkGrey
    | Red     | DarkRed
    | Green   | DarkGreen
    | Yellow  | DarkYellow
    | Blue    | DarkBlue
    | Magenta | DarkMagenta
    | Cyan    | DarkCyan
    | White   | Grey
    | Ansi256(Int)              // 0..255
    | TrueColor(Rgb)
    | FromHsl(Hsl);             // convertido para Rgb na renderização
```

As dezesseis cores ANSI são **variantes**, não um índice `Base16(Int)` —
`Color.DarkRed` é um construtor, não uma constante representando um índice.
Também não há braço `Lab`: `Lab` é um tipo separado alcançado através de
`Rgb.to_lab()` para trabalho perceptual, nunca uma cor que se pede ao terminal
para renderizar.

### Conversão de hexadecimal {#parsing-hex}

```verum
// from_hex retorna Maybe<Rgb>, portanto faça unwrap ou match — não é um Result.
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // explícito
style.fg(hex("1e90ff"))                            // atalho do prelúdio
```

### Gradientes {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // List<Color>, 8 espaçadas igualmente
```

## Modificadores {#modifiers}

Conjunto de bits (bitset) de atributos do terminal:

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| as duas grafias | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | a forma abreviada |
| `Style.new().bold().underlined()` | não há outra forma: `add_modifier` é um CAMPO de `Style`, não um método |

`add_modifier` especifica o que ativar e `sub_modifier` o que desativar
explicitamente ao mesclar com o estilo ambiente — útil ao desativar
temporariamente o negrito dentro de um bloco já em negrito.

## Redução perceptual {#perceptual-downsampling}

O `ColorProfile` do terminal é detectado a partir de `TermCapabilities` uma vez na
inicialização e exposto por meio de `Terminal.color_profile()`. Qualquer cor que você
solicitar — até mesmo um RGB de 24 bits — é rebaixada para esse perfil por `adapt_color`:

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N["Correspondência mais próxima na paleta"]
    N --> Out["Base16 / Ansi256 / passagem direta"]
```

A etapa CIELAB importa porque a distância euclidiana em RGB erra feio a busca de cores
em entradas muito escuras ou muito saturadas (duas cores visualmente
idênticas podem estar distantes em RGB; duas cores diferentes podem estar
próximas). O CIELAB foi projetado para ser aproximadamente uniforme do ponto de vista perceptual.

:::caution{title="O perfil não pode ser forçado"}

`Terminal.new()` detecta automaticamente `color_profile` a partir de `detect_capabilities(...)`
(`core/term/render/frame.vr`) e expõe apenas um getter —
`t.color_profile() -> ColorProfile`. Não existe um setter `set_color_profile`,
portanto um programa pode inspecionar qual perfil foi detectado, mas não pode sobrescrevê-lo
em uma instância de `Terminal`.

Para desenvolvimento/testes, degrade no ponto de uso: leia
`t.color_profile()` e escolha sua própria paleta a partir dele, ou renderize
através de um `Style` construído para a profundidade desejada. Forçar o terminal
para Base16 não está disponível atualmente.

:::

## Temas {#themes}

Um `Theme` atribui cores a papéis semânticos:

```verum
// Cada papel é um `Style` completo, não uma `Color`: um papel carrega
// primeiro plano, plano de fundo, cor de sublinhado e modificadores juntos, de modo que um
// tema possa dizer "texto esmaecido é cinza fosco em itálico" em um único campo.
public type Theme is {
    // Superfícies
    surface: Style, surface_dim: Style, on_surface: Style,
    // Interativos
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // Semânticos
    error: Style, warning: Style, success: Style, info: Style,
    // Bordas
    border: Style, border_focused: Style, divider: Style,
    // Ênfase de texto
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // Seleção
    selection: Style, cursor: Style,
};
```

Não há `surface_alt`, `muted` ou `accent`. Os nomes mais próximos são
`surface_dim`, `text_muted` e `primary`, e os papéis `on_*` dizem o que
desenhar SOBRE um fundo colorido — uma combinação que a paleta de três nomes
não conseguia expressar.

Dois temas integrados: `Theme.dark()` e `Theme.light()`. Todos os 20 campos de papel em
`Theme` são privados e `Theme` não implementa `PartialEq` — acompanhe a
polaridade ativa no seu modelo e inspecione os papéis por meio de `t.role(&name) -> Maybe<Style>`:

```verum
type Msg is ToggleTheme;

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        ToggleTheme => {
            self.is_dark = !self.is_dark;
            self.theme = if self.is_dark { Theme.dark() } else { Theme.light() };
            none()
        }
    }
}

fn view(&self, f: &mut Frame) {
    let t = &self.theme;
    let surface = t.role(&"surface").unwrap_or(Style.new());
    let border = t.role(&"border").unwrap_or(Style.new());
    let block = Block.new()
        .title("Dashboard")
        .borders(Borders.ALL)
        .style(surface)
        .border_style(border);
    f.render_widget(&block, f.size());
}
```

Como os campos de papel de `Theme` são privados (nenhum construtor literal de estrutura público
ou modificador (`wither`) é exposto ainda), construa paletas personalizadas como o seu próprio registro de valores `Style`
usando `Color.TrueColor(Rgb.new(...))`:

```verum
type BrandPalette is {
    public surface: Style,
    public primary: Style,
    public text: Style,
};

let corporate = BrandPalette {
    surface: Style.new().bg(Color.TrueColor(Rgb.new(18, 18, 24))),
    primary: Style.new().fg(Color.TrueColor(Rgb.new(0, 180, 216))),
    text:    Style.new().fg(Color.TrueColor(Rgb.new(230, 230, 240))),
};
```

## A DSL de construção de texto {#the-text-builder-dsl}

Para trechos estilizados em linha, evite o código repetitivo de `Line.styled(...)`:

O construtor é `Line.from(spans)` — não existe `Line.new` — e
o tipo do span é `TextSpan`, não `Span`.

```verum
mount core.term.style.text_builder.*;
mount core.term.widget.paragraph.{Line, TextSpan};

let line = Line.from([
    bold("Status: "),
    green("online"),
    TextSpan.raw(" ("),
    italic("3 peers"),
    TextSpan.raw(")"),
]);
```

Os auxiliares `bold` / `green` / `italic` retornam valores `TextSpan` no Nível 0.
A página [DSL de construção de texto](/pt-br/docs/stdlib/term/reference/api-style) documenta os controles
para seus modificadores e cores de primeiro plano resultantes.

## Hiperlinks {#hyperlinks}

Hiperlinks são anexados a valores `TextSpan` por meio de `TextSpan.hyperlink(uri)` (`core.term.style.hyperlink`), retornando um `HyperlinkSpan`:

```verum
mount core.term.style.hyperlink;
mount core.term.widget.paragraph.TextSpan;

let link = TextSpan.styled("Verum", Style.new().fg(Color.Blue).underlined())
    .hyperlink("https://verum-lang.org");
```

Usa OSC 8 internamente. Terminais que não suportam OSC 8 ignoram o comando e
renderizam o texto sem alterações.
