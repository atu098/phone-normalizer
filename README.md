# Fastest Phone Normalizer

[![make.fun · u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/atu098/phone-normalizer/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/atu098/phone-normalizer/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)

Normalizes messy international phone numbers to E.164 form (or `INVALID`), one output line per input line, under the bounty's exact seven-step rules and its table of 46 calling codes.

`main.ts` (Node.js 22, no dependencies) reads the single `.in` file from `$MAKEFUN_INPUT_DIR` (default `/input`) and writes the matching `.out` file to `$MAKEFUN_OUTPUT_DIR` (default `/output`). It makes one pass over the raw input bytes: digits collect in a reused scratch array, noise is skipped in place, extensions (`x`, `ext`, `ext.`, `extension`, `#`) are validated and dropped, and answers are written straight into a preallocated output buffer, so the hot loop allocates nothing and builds no strings. Calling-code lookup is O(1) through two flat tables (the codes are prefix-free), and each row packs its trunk flag and a bitmask of allowed national lengths, so length validation is a single bit test.

To verify locally against the kit's public examples, copy an example input into a scratch directory and compare byte for byte:

```sh
mkdir -p /tmp/pn-in /tmp/pn-out
cp <kit>/examples/input/p1-practice.in /tmp/pn-in/
MAKEFUN_INPUT_DIR=/tmp/pn-in MAKEFUN_OUTPUT_DIR=/tmp/pn-out node main.ts
cmp /tmp/pn-out/p1-practice.out <kit>/examples/reference/p1-practice.out
```

All four public examples (the brief's five lines, the 83 rule lines, the 276 country-table lines, and the 52,000-line practice test) match the reference output byte-identically.
