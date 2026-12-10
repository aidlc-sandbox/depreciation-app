// Stylelint of depreciation-app, the design system rule of FDS-004: no literal colour, spacing or
// typography value, nor radius or shadow, in a stylesheet; only the `--ds-` design tokens
// (FDS-003). Not disabled, inline or here (FDS-004). The tokens themselves are defined in
// design-system/tokens.css, outside src/.
const FDS_003 = 'Use a design token, var(--ds-…), not a literal value (FDS-003).';
const TOKEN = String.raw`var\(--ds-[a-z0-9-]+\)`;
const KEYWORDS = 'inherit|initial|unset';

/** Values made only of tokens and the allowed literals, separated by spaces. */
function only(...literals) {
  const term = `(?:${TOKEN}|${[...literals, KEYWORDS].join('|')})`;
  return [new RegExp(`^${term}(?:\\s+${term})*$`)];
}

export default {
  overrides: [{ files: ['**/*.scss'], customSyntax: 'postcss-scss' }],
  rules: {
    'color-no-hex': [true, { message: FDS_003 }],
    'color-named': ['never', { message: FDS_003 }],
    'function-disallowed-list': [
      ['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'color-mix'],
      { message: FDS_003 },
    ],
    'declaration-no-important': null,
    'declaration-property-value-allowed-list': [
      {
        '/^(margin|padding)(-.+)?$/': only('0', 'auto'),
        '/^(gap|row-gap|column-gap)$/': only('0'),
        '/^font-family$/': only(),
        '/^font-size$/': only(),
        '/^font-weight$/': only(),
        '/^line-height$/': only(),
        '/^font$/': only(),
        '/radius$/': only('0'),
        '/shadow$/': only('none'),
      },
      { message: FDS_003 },
    ],
  },
};
