---
sidebar_position: 6
title: "Référence API — terminal brut"
description: "RawTerminal, EscapeWriter, TermCapabilities, CursorShape, presse-papiers."
locale: "fr"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "f44869f49c157e3e"
slug: "/fr/docs/stdlib/term/reference/api-raw"
---

# Référence API — terminal brut {#api-reference-raw-terminal}

Tous les types vivent dans `core.term.raw`. Il s’agit de la couche la plus basse : si vous avez besoin
des garanties du framework (restauration à la sortie, Mode 2026, détection des
capacités) mais pas de sa boucle Elm, c’est votre niveau.

## `RawTerminal` {#rawterminal}

`TerminalMode` contient le mode sauvegardé utilisé par les moteurs d’exécution de terminal brut.
Ses champs sont restreints à `core.term.raw`. Les applications changent de mode
via les méthodes de `RawTerminal`. `TerminalSize` représente les données publiques retournées par
`size()` ; les appelants peuvent lire sa grille de cellules et ses dimensions optionnelles en pixels.

```verum
public type RawTerminal is protocol extends Read + Write { ... };

public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Chaque forme est une paire BLINKING/STEADY ; la troisième paire est `Bar`.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// UN seul modificateur par mode, prenant un Bool — il n’y a pas de paire
// enable_/disable_ pour la capture souris, le collage encadré ou les événements de focus.
implement RawTerminal {
    fn enable_raw_mode(&mut self) -> IoResult<()>
    fn disable_raw_mode(&mut self) -> IoResult<()>
    fn enter_alternate_screen(&mut self) -> IoResult<()>
    fn leave_alternate_screen(&mut self) -> IoResult<()>
    fn size(&self) -> IoResult<TerminalSize>
    fn is_tty(&self) -> Bool
    fn set_mouse_capture(&mut self, enable: Bool) -> IoResult<()>
    fn set_focus_events(&mut self, enable: Bool) -> IoResult<()>
    fn set_bracketed_paste(&mut self, enable: Bool) -> IoResult<()>
    fn set_cursor_shape(&mut self, shape: CursorShape) -> IoResult<()>
    fn set_cursor_visible(&mut self, visible: Bool) -> IoResult<()>
}
```

## `PosixTerminal` {#posixterminal}

```verum
PosixTerminal.new()                 -> IoResult<PosixTerminal>
PosixTerminal.from_fd(fd: FileDesc) -> IoResult<PosixTerminal>

implement RawTerminal for PosixTerminal { /* ... */ }
```

Sous macOS et Linux, `new()` sauvegarde les attributs actuels de l’entrée standard.
`from_fd(fd)` sauvegarde les attributs du descripteur fourni. Les deux constructeurs retournent une erreur d’E/S pour un descripteur invalide ou non rattaché à un terminal.
`enable_raw_mode()` désactive l’entrée canonique, l’écho, le traitement des signaux et le
post-traitement de sortie. Une lecture bloquante peut alors retourner un seul octet.
`disable_raw_mode()` restaure les attributs sauvegardés. La destruction d’un terminal dont
le mode brut est encore activé tente également la restauration. Appelez `disable_raw_mode()`
explicitement lorsque l’appelant doit observer une erreur de restauration.

## `EscapeWriter` {#escapewriter}

Utilisez `write_sequence` pour une séquence de contrôle UTF-8 complète. Utilisez les méthodes
typées pour les paramètres CSI ou les charges utiles OSC et DCS. Chaque appel transfère
la propriété au moteur sous-jacent, qui peut mettre les données en tampon. La méthode héritée
`Write.write_all` accepte une tranche d’octets empruntée.

```verum
public type EscapeWriter is protocol extends Write {
    fn write_sequence(&mut self, sequence: Text) -> IoResult<()>;
    fn write_csi(&mut self, params: List<Int>, final_byte: Byte) -> IoResult<()>;
    fn write_osc(&mut self, code: Int, data: Text) -> IoResult<()>;
    fn write_dcs(&mut self, data: Text) -> IoResult<()>;
    fn move_to(&mut self, col: Int, row: Int) -> IoResult<()>;
    fn clear(&mut self, mode: ClearMode) -> IoResult<()>;
    fn begin_sync(&mut self) -> IoResult<()>;
    fn end_sync(&mut self) -> IoResult<()>;
};
```

## `TermCapabilities` {#termcapabilities}

```verum
public type TermCapabilities is {
    color_profile: ColorSupportLevel,
    unicode_support: UnicodeSupport,
    mouse_protocol: MouseProtocol,
    has_alternate_screen: Bool,
    has_synchronized_output: Bool,
    has_bracketed_paste: Bool,
    has_focus_events: Bool,
    has_kitty_keyboard: Bool,
    has_kitty_graphics: Bool,
    has_sixel: Bool,
    has_iterm_images: Bool,
    has_hyperlinks: Bool,
    has_osc52_clipboard: Bool,
    has_cursor_shape: Bool,
    term_name: Text,
    term_program: Maybe<Text>,
    is_tmux: Bool,
    is_screen: Bool,
};

public fn detect_capabilities(fd: FileDesc) -> TermCapabilities;
public fn query_background_color(fd: FileDesc) -> Maybe<Rgb>;  // bloquant, délai d’expiration de 100 ms
```

Construit à partir de `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`, `$STY`,
`$NO_COLOR`, des heuristiques `$LANG` / `$LC_ALL` et de listes de programmes connus
(`iTerm.app`, `kitty`, `WezTerm`, `Alacritty`, `foot`, `ghostty`, ...).

## Presse-papiers (OSC 52) {#clipboard-osc-52}

```verum
mount core.term.raw.clipboard.*;

fn clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>;
fn clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>;
```

`clipboard_get` émet une requête de lecture ; la réponse arrive sous forme d’événement
d’entrée et doit être analysée par `InputParser`. La plupart des terminaux modernes
prennent en charge cette fonctionnalité avec une autorisation par application (Kitty, iTerm2, foot, WezTerm).
