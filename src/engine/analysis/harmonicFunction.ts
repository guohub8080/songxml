/**
 * 和声功能标记。
 *
 * 在罗马数字（Roman numerals, 'Stufentheorie'）与和声功能标记
 * （HarmonicFunction labels, 'HarmonicFunctionstheorie'，现代德国音乐理论）之间转换。
 *
 * 18 个主功能标记，三个功能类（T 主、S 下属、D 属）× 三种转换类型
 * （none、P 平行/Parallel、G 对置/Gegenklang）× 大小写（major/minor）：
 * T, Tp, Tg, t, tP, tG
 * S, Sp, Sg, s, sP, sG
 * D, Dp, Dg, d, dP, dG。
 *
 * 注：
 * - 'P'（Parallel）连接大三和弦与其下方小三度的小三和弦（如 C-a）。
 * - 'G'（Gegenklang/Gegenparallelen）；'L'（Leittonwechselklänge）与之等价。
 */

import isDefined from '@engine/common/isDefined'
import { Key } from '@engine/key/KeySignature'
import { RomanNumeral } from '@engine/roman/RomanNumeral'
import defaultTo from 'lodash/defaultTo'
import isNil from 'lodash/isNil'

/**
 * 和声功能标记枚举。
 *
 * 字符串值即标记文本（如 'T'、'Tp'）。
 */
export const HarmonicFunction = {
  TONIC_MAJOR: 'T',
  TONIC_MAJOR_PARALLELKLANG_MINOR: 'Tp',
  TONIC_MAJOR_GEGENKLANG_MINOR: 'Tg',

  TONIC_MINOR: 't',
  TONIC_MINOR_PARALLELKLANG_MAJOR: 'tP',
  TONIC_MINOR_GEGENKLANG_MAJOR: 'tG',

  SUBDOMINANT_MAJOR: 'S',
  SUBDOMINANT_MAJOR_PARALLELKLANG_MINOR: 'Sp',
  SUBDOMINANT_MAJOR_GEGENKLANG_MINOR: 'Sg',

  SUBDOMINANT_MINOR: 's',
  SUBDOMINANT_MINOR_PARALLELKLANG_MAJOR: 'sP',
  SUBDOMINANT_MINOR_GEGENKLANG_MAJOR: 'sG',

  DOMINANT_MAJOR: 'D',
  DOMINANT_MAJOR_PARALLELKLANG_MINOR: 'Dp',
  DOMINANT_MAJOR_GEGENKLANG_MINOR: 'Dg',

  DOMINANT_MINOR: 'd',
  DOMINANT_MINOR_PARALLELKLANG_MAJOR: 'dP',
  DOMINANT_MINOR_GEGENKLANG_MAJOR: 'dG',
} as const

/** HarmonicFunction 类型（字符串值）。 */
export type T_HarmonicFunction = typeof HarmonicFunction[keyof typeof HarmonicFunction]

/** 合法的功能标记集合（用于校验）。 */
const VALID_FUNCTIONS: ReadonlySet<string> = new Set(Object.values(HarmonicFunction))

/** 判断字符串是否为合法的 HarmonicFunction 标记。 */
export function isValidHarmonicFunction(value: string): boolean {
  return VALID_FUNCTIONS.has(value)
}

/**
 * 中性调（key-neutral）功能 → 罗马数字映射。
 * 这些映射在大调和小调中相同。
 */
const functionFigureTuplesKeyNeutral: Readonly<Record<string, string>> = {
  [HarmonicFunction.TONIC_MAJOR]: 'I', // 'T'
  [HarmonicFunction.TONIC_MINOR]: 'i', // 't'

  [HarmonicFunction.SUBDOMINANT_MINOR_GEGENKLANG_MAJOR]: 'bII', // 'sG'

  [HarmonicFunction.SUBDOMINANT_MAJOR_PARALLELKLANG_MINOR]: 'ii', // 'Sp'

  [HarmonicFunction.SUBDOMINANT_MAJOR]: 'IV', // 'S'
  [HarmonicFunction.SUBDOMINANT_MINOR]: 'iv', // 's'

  [HarmonicFunction.DOMINANT_MAJOR]: 'V', // 'D'
  [HarmonicFunction.DOMINANT_MINOR]: 'v', // 'd'

  [HarmonicFunction.TONIC_MAJOR_PARALLELKLANG_MINOR]: 'vi', // 'Tp'
  [HarmonicFunction.SUBDOMINANT_MAJOR_GEGENKLANG_MINOR]: 'vi', // 'Sg'

  [HarmonicFunction.DOMINANT_MAJOR_GEGENKLANG_MINOR]: 'bvii', // 'Dg'
}

/**
 * 大调专用功能 → 罗马数字映射。
 * 与中性映射合并。
 */
export const functionFigureTuplesMajor: Readonly<Record<string, string>> = {
  ...functionFigureTuplesKeyNeutral,
  [HarmonicFunction.TONIC_MINOR_PARALLELKLANG_MAJOR]: 'bIII', // 'tP'
  [HarmonicFunction.DOMINANT_MINOR_GEGENKLANG_MAJOR]: 'bIII', // 'dG'

  [HarmonicFunction.DOMINANT_MAJOR_PARALLELKLANG_MINOR]: 'iii', // 'Dp'
  [HarmonicFunction.TONIC_MAJOR_GEGENKLANG_MINOR]: 'iii', // 'Tg'

  [HarmonicFunction.SUBDOMINANT_MINOR_PARALLELKLANG_MAJOR]: 'bVI', // 'sP'
  [HarmonicFunction.TONIC_MINOR_GEGENKLANG_MAJOR]: 'bVI', // 'tG'

  [HarmonicFunction.DOMINANT_MINOR_PARALLELKLANG_MAJOR]: 'bVII', // 'dP'
}

/**
 * 小调专用功能 → 罗马数字映射。
 * 与中性映射合并。
 */
export const functionFigureTuplesMinor: Readonly<Record<string, string>> = {
  ...functionFigureTuplesKeyNeutral,
  [HarmonicFunction.TONIC_MINOR_PARALLELKLANG_MAJOR]: 'III', // 'tP'
  [HarmonicFunction.DOMINANT_MINOR_GEGENKLANG_MAJOR]: 'III', // 'dG'

  [HarmonicFunction.DOMINANT_MAJOR_PARALLELKLANG_MINOR]: '#iii', // 'Dp'
  [HarmonicFunction.TONIC_MAJOR_GEGENKLANG_MINOR]: '#iii', // 'Tg'

  [HarmonicFunction.SUBDOMINANT_MINOR_PARALLELKLANG_MAJOR]: 'VI', // 'sP'
  [HarmonicFunction.TONIC_MINOR_GEGENKLANG_MAJOR]: 'VI', // 'tG'

  [HarmonicFunction.DOMINANT_MINOR_PARALLELKLANG_MAJOR]: 'VII', // 'dP'
}

/**
 * 解析 keyOrScale 参数为 Key（字符串 → Key，'C' → C major，'a' → a minor）。
 * 字符串默认按大调解析（除非传入 Key 对象）。
 */
function resolveKey(keyOrScale: Key | string): Key {
  if (keyOrScale instanceof Key) return keyOrScale
  // 字符串：小写字母开头的小写名视为小调 行为）
  const trimmed = keyOrScale.trim()
  const isMinor = trimmed.length > 0 && trimmed[0] === trimmed[0].toLowerCase()
    && trimmed[0] !== trimmed[0].toUpperCase()
  const tonicStep = trimmed[0].toUpperCase()
  const alter = trimmed.length > 1 ? (trimmed[1] === '#' ? 1 : (trimmed[1] === '-' ? -1 : 0)) : 0
  return new Key({ tonic: tonicStep, alter, mode: isMinor ? 'minor' : 'major' })
}

/**
 * 把和声功能标记转为罗马数字。
 *
 * @param thisHarmonicFunction 功能标记（如 'T'、'tP'）
 * @param keyOrScale 调性（Key 对象或字符串，默认 'C'）
 * @returns 的 RomanNumeral，或 undefined（标记无映射）
 *
 *  doctest:
 * ```
 * functionToRoman('T').figure           // 'I'
 * functionToRoman('t').figure           // 'i'
 * functionToRoman('sP', 'C').figure     // 'bVI'
 * functionToRoman('sP', 'a').figure     // 'VI'
 * ```
 */
export function functionToRoman(
  thisHarmonicFunction: string,
  keyOrScale: Key | string = 'C',
): RomanNumeral | undefined {
  const resolvedKey = resolveKey(keyOrScale)
  const referenceTuples = resolvedKey.mode === 'minor'
    ? functionFigureTuplesMinor
    : functionFigureTuplesMajor

  const figure = referenceTuples[thisHarmonicFunction]
  if (isNil(figure)) return undefined
  return new RomanNumeral(figure, resolvedKey)
}

/**
 * 从罗马数字标记字符串中提取 romanNumeral 部分
 * （前置变音记号 + 罗马数字，去掉转位/七和弦后缀）。
 *  RomanNumeral.romanNumeral 属性。
 *
 * 例：'bII6' → 'bII'，'viio' → 'viio'（此处简化：保留前置 b/#，去掉尾部 6/64/7/65 等）。
 */
function extractRomanNumeral(figure: string): string {
  // 匹配：可选前置 b/# + 罗马数字(IVXLCDM 大小写) + 可选 °/o/+，去掉转位/七和弦后缀
  const match = figure.match(/^([b#]?[ivxlcdmIVXLCDM]+[°o+]?)/)
  return match ? match[1] : figure
}

/**
 * 把罗马数字转为和声功能标记。
 *
 * @param rn RomanNumeral 对象
 * @param onlyHauptHarmonicFunction 是否仅返回主功能（t/T/s/S/d/D 之一）
 * @returns 的 HarmonicFunction 字符串，或 undefined
 *
 *  doctest:
 * ```
 * romanToFunction(RomanNumeral('VI', 'a'))   // 'sP'
 * romanToFunction(RomanNumeral('VI', 'a'), true)  // 's'
 * romanToFunction(RomanNumeral('bII6', 'g')) // 'sG'
 * ```
 *
 * 转位不参与判定，仅用 romanNumeral 部分。
 */
export function romanToFunction(
  rn: RomanNumeral,
  onlyHauptHarmonicFunction = false,
): string | undefined {
  const referenceTuples = isDefined(rn.key) && rn.key.mode === 'minor'
    ? functionFigureTuplesMinor
    : functionFigureTuplesMajor

  const rnFigure = extractRomanNumeral(rn.figure)
  for (const [func, figure] of Object.entries(referenceTuples)) {
    if (rnFigure === figure) {
      //
      return onlyHauptHarmonicFunction ? func[0] : func
    }
  }
  return undefined
}
