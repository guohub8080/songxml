/**
 * 导入辅助常量和函数。
 * 从 toSongXml.ts 原样提取，严格原始实现。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import { Clef, TrebleClef, BassClef, AltoClef, TenorClef, PercussionClef, TabClef,
  Treble8vbClef, Treble8vaClef, Bass8vbClef, Bass8vaClef,
  GSopranoClef, SopranoClef, MezzoSopranoClef, CBaritoneClef, FBaritoneClef } from '@engine/clef/Clef'
import { durationTupleFromTypeDots } from '@engine/duration/Duration'

import { MusicXMLImportException } from './exceptions'

/**
 * MusicXML accidental 名称 → songxml 名称映射。
 * MusicXML 的名称与 songxml 大部分一致，以下是需要转换的特殊名称。
 */
export const MX_ACCIDENTAL_NAME_MAP: Readonly<Record<string, string>> = {
  'quarter-sharp': 'half-sharp',
  'three-quarters-sharp': 'one-and-a-half-sharp',
  'quarter-flat': 'half-flat',
  'three-quarters-flat': 'one-and-a-half-flat',
  'flat-flat': 'double-flat',
  'sharp-sharp': 'double-sharp',
}

/**
 * 和弦别名映射。
 * MusicXML kind 中有些是别名，需转为完整 kind 名。
 */
export const CHORD_ALIASES: Readonly<Record<string, string>> = {
  'dominant': 'dominant-seventh',
  'major-minor': 'minor-major-seventh',
  'half-diminished': 'half-diminished-seventh',
}

/**
 * setStyleAttributes 中按数字解析的 style 字段集合。
 * MusicXML 中这些属性通常是数字串，转 int/float；font-size 支持百分比字符串故单独处理。
 */
export const STYLE_NUMERIC_FIELDS: ReadonlySet<string> = new Set([
  'absoluteX', 'absoluteY', 'relativeX', 'relativeY',
  'fontSize', 'textRotation', 'letterSpacing', 'lineHeight',
  'dashLength', 'spaceLength',
])

/**
 * 把 MusicXML `<type>` 文本转为 duration type。
 * 处理 'long'→'longa' 和 Guitar Pro 5.2 的 '32th'→'32nd' bug。
 * 其余 type 名 MusicXML 与内部完全一致；未知 type 抛异常。
 */
export function musicXMLTypeToType(value: string): string {
  if (value === 'long') return 'longa'
  if (value === '32th') return '32nd'
  // 校验：用 durationTupleFromTypeDots 探测是否为已知 type，未知则抛异常
  try {
    durationTupleFromTypeDots(value, 0)
    return value
  } catch {
    throw new MusicXMLImportException(`found unknown MusicXML type: ${value}`)
  }
}

/** MusicXML kind → kind 字符串。 */
export function xmlKindToKindStr(xmlKind: string): string {
  const map: Record<string, string> = {
    'major': '', 'minor': 'm', 'dominant': '7', 'dominant-seventh': '7',
    'major-seventh': 'maj7', 'minor-seventh': 'm7',
    'diminished': 'dim', 'diminished-seventh': 'dim7',
    'augmented': 'aug', 'augmented-seventh': 'aug7',
    'suspended-fourth': 'sus4', 'suspended-second': 'sus2',
    'minor-major-seventh': 'mMaj7',
    'major-sixth': '6', 'minor-sixth': 'm6',
    'half-diminished': 'm7b5', 'half-diminished-seventh': 'm7b5',
    'major-minor': 'mMaj7',
    'none': '',
  }
  return defaultTo(map[xmlKind], '')
}

/** 从 sign 字符串判断基础 Clef。 */
export function clefFromSign(sign: string): Clef {
  const normalized = sign.toUpperCase()
  switch (normalized) {
    case 'G': return new TrebleClef()
    case 'F': return new BassClef()
    case 'C': return new AltoClef()
    case 'PERCUSSION': return new PercussionClef()
    case 'TAB': return new TabClef()
    case 'NONE': return new PercussionClef()  // 无谱号简化为打击谱号
    default: return new TrebleClef()
  }
}

/**
 * 从 sign + line + octaveChange 创建 Clef。
 *
 * @param sign G/F/C/TAB/PERCUSSION/NONE
 * @param line 谱号线（G 默认 2，F/C 默认 4）
 * @param octaveChange 八度偏移（-1=8vb, 1=8va, -2=15mb, 2=15ma）
 */
export function clefFromString(sign: string, line: string | undefined, octaveChange: number): Clef {
  const normalized = sign.toUpperCase()
  // 特殊谱号
  if (normalized === 'TAB') return new TabClef()
  if (normalized === 'PERCUSSION' || normalized === 'NONE') return new PercussionClef()
  // 确定 line
  const lineStr = isDefined(line) ? line : (normalized === 'G' ? '2' : '4')
  const key = normalized + lineStr
  // 按 sign+line 分发到具体 Clef 子类
  let clefObj: Clef
  switch (key) {
    case 'G1': clefObj = new GSopranoClef(); break
    case 'G2': clefObj = new TrebleClef(); break
    case 'C1': clefObj = new SopranoClef(); break
    case 'C2': clefObj = new MezzoSopranoClef(); break
    case 'C3': clefObj = new AltoClef(); break
    case 'C4': clefObj = new TenorClef(); break
    case 'C5': clefObj = new CBaritoneClef(); break
    case 'F3': clefObj = new FBaritoneClef(); break
    case 'F4': clefObj = new BassClef(); break
    case 'F5': clefObj = new FBaritoneClef(); break
    default: clefObj = new TrebleClef()
  }
  // 应用 octaveChange
  if (octaveChange === -1) {
    if (clefObj instanceof TrebleClef) clefObj = new Treble8vbClef()
    else if (clefObj instanceof BassClef) clefObj = new Bass8vbClef()
  } else if (octaveChange === 1) {
    if (clefObj instanceof TrebleClef) clefObj = new Treble8vaClef()
    else if (clefObj instanceof BassClef) clefObj = new Bass8vaClef()
  }
  return clefObj
}

/**
 * fifths → tonic 音名。
 * 注意：原始实现未使用 mode 参数（保留参数以兼容调用处签名）。
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function fifthsToTonic(fifths: number, mode: string): string {
  const sharpKeys = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#']
  const flatKeys = ['C', 'F', 'B-', 'E-', 'A-', 'D-', 'G-', 'C-']
  const idx = Math.abs(fifths)
  if (fifths >= 0 && idx < sharpKeys.length) return sharpKeys[idx]
  if (fifths < 0 && idx < flatKeys.length) return flatKeys[idx]
  return 'C'
}
