import defaultTo from 'lodash/defaultTo'
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'

/**
 * 和弦符号。
 *
 * 表示一个和弦标记（如 C、Dm、G7），用于和弦谱。
 * MusicXML：`<harmony><root><root-step>C</root-step></root><kind>major</kind></harmony>`
 *
 * 简化版：只支持根音 + kind（major/minor/dominant 等），不含 extension/bass。
 *
 *
 *     ChordSymbol('Dm') → root=D, kind='minor'
 *     ChordSymbol('G7') → root=G, kind='dominant'
 */

/** 和弦类型 → MusicXML kind。 */
const KIND_MAP: Readonly<Record<string, string>> = {
  '': 'major',
  'm': 'minor',
  '7': 'dominant',
  'maj7': 'major-seventh',
  'm7': 'minor-seventh',
  'dim': 'diminished',
  'dim7': 'diminished-seventh',
  'aug': 'augmented',
  'sus4': 'suspended-fourth',
  'sus2': 'suspended-second',
}

/** 和弦符号配置。 */
export interface I_ChordSymbolConfig {
  /** 根音（如 'C'、'D-'）。 */
  root?: string
  /** 和弦类型字符串（如 'm'、'7'）。 */
  kind?: string
  /** 低音（转位，可选）。 */
  bass?: string
  /** offset。 */
  offset?: number
  /** MusicXML kind 全名（如 'dominant-seventh'*/
  chordKind?: string
  /** kind 显示文本（`<kind text="...">`*/
  chordKindStr?: string
  /** 转位（0=根音位*/
  inversion?: number
  /** 垂直位置（'above'/'below'*/
  placement?: 'above' | 'below' | undefined
}

/**
 * 和弦音级修改。
 * 表示 `<degree>` 元素：add/alter/remove 指定音级。
 */
export class ChordStepModification {
  static className = 'ChordStepModification'
  /** 音级（1=根音，3=三音，5=五音，7=七音，9=九音，11=十一音，13=十三音）。 */
  degree: number | undefined
  /** 半音偏移（如 +1=升，-1=降）。*/
  interval = 0
  /** 修改类型（'add'/'alter'/'subtract'）。*/
  modType: string | undefined
}

/**
 * 和弦符号。
 */
export class ChordSymbol extends SongXmlObject {
  static className = 'ChordSymbol'
  override classSortOrder = 25

  /** 根音（不含八度）。 */
  readonly root: string
  /** 和弦类型字符串（如 ''=major, 'm'=minor, '7'=dominant）。 */
  readonly chordKindStr: string
  /** 低音（转位用，可选）。 */
  readonly bass: string | undefined
  /** MusicXML kind 全名（如 'major'、'dominant-seventh'*/
  readonly chordKindFull: string | undefined
  /** 转位（0=根音位*/
  inversion: number | undefined
  /** 垂直位置（'above'/'below'*/
  placement: 'above' | 'below' | undefined
  /** 和弦音级修改列表。 */
  readonly chordStepModifications: ChordStepModification[] = []

  constructor(valueOrConfig: string | I_ChordSymbolConfig = {}) {
    super()
    if (isString(valueOrConfig)) {
      // 解析字符串（如 'C'、'Dm'、'G7'、'Am7b5'）
      const parsed = parseChordSymbolString(valueOrConfig)
      this.root = parsed.root
      this.chordKindStr = parsed.kind
      this.bass = parsed.bass
      this.chordKindFull = undefined
      this.inversion = undefined
      this.placement = undefined
    } else {
      this.root = defaultTo(valueOrConfig.root, 'C')
      this.chordKindStr = defaultTo(valueOrConfig.kind, '')
      this.bass = valueOrConfig.bass
      this.chordKindFull = valueOrConfig.chordKind
      this.inversion = valueOrConfig.inversion
      this.placement = valueOrConfig.placement
      if (isDefined(valueOrConfig.offset)) this.offset = valueOrConfig.offset
    }
  }

  /**
   * 添加和弦音级修改。
   * @param hd ChordStepModification 对象
   */
  addChordStepModification(hd: ChordStepModification): void {
    this.chordStepModifications.push(hd)
  }

  /** MusicXML kind。 */
  get chordKind(): string {
    // 若显式设置了 chordKindFull（导入时），优先返回
    if (isDefined(this.chordKindFull)) return this.chordKindFull
    return defaultTo(KIND_MAP[this.chordKindStr], 'major')
  }

  /**
   * 产出 `<harmony><root><root-step>...</root-step></root><kind>...</kind></harmony>`。
   *
   */
  override toElement(): ReactElement {
    // 解析根音 step + alter
    const stepMatch = this.root.match(/^([A-G])([#-]?)/)
    const rootStep = stepMatch ? stepMatch[1] : defaultTo(this.root[0], 'C')
    const rootAlter = stepMatch && stepMatch[2] === '#' ? 1 : stepMatch && stepMatch[2] === '-' ? -1 : undefined

    const rootChildren: ReactElement[] = [el('root-step', undefined, rootStep)]
    if (isDefined(rootAlter)) rootChildren.push(el('root-alter', undefined, rootAlter))

    const children: ReactElement[] = [
      el('root', undefined, ...rootChildren),
      el('kind', undefined, this.chordKind),
    ]

    // inversion
    if (isDefined(this.inversion)) {
      children.push(el('inversion', undefined, this.inversion))
    }

    // bass（转位）
    if (isDefined(this.bass)) {
      const bassStepMatch = this.bass.match(/^([A-G])([#-]?)/)
      const bassStep = bassStepMatch ? bassStepMatch[1] : this.bass[0]
      const bassAlter = bassStepMatch && bassStepMatch[2] === '#' ? 1 : bassStepMatch && bassStepMatch[2] === '-' ? -1 : undefined
      const bassChildren: ReactElement[] = [el('bass-step', undefined, bassStep)]
      if (isDefined(bassAlter)) bassChildren.push(el('bass-alter', undefined, bassAlter))
      children.push(el('bass', undefined, ...bassChildren))
    }

    // degree
    for (const hd of this.chordStepModifications) {
      if (isNil(hd.degree)) continue
      const degChildren: ReactElement[] = [
        el('degree-value', undefined, hd.degree),
        el('degree-alter', undefined, hd.interval),
        el('degree-type', { type: hd.modType }, hd.modType),
      ]
      children.push(el('degree', undefined, ...degChildren))
    }

    // placement 属性
    const harmonyAttrs: Record<string, string> = {}
    if (isDefined(this.placement)) harmonyAttrs.placement = this.placement

    return el('harmony', Object.keys(harmonyAttrs).length > 0 ? harmonyAttrs : undefined, ...children)
  }

  protected override _reprInternal(): string {
    return this.root + this.chordKindStr + (isNil(this.bass) ? '' : `/${this.bass}`)
  }
}

/**
 * NoChord ——「无和弦」标记。
 *
 * 用于显式标注某处无和弦（终止前一个 ChordSymbol 的延续）。chordKind 固定 'none'
 * chordKindStr 默认 'N.C.'。导出 `<harmony><root><root-step text="">C</root-step>
 * </root><kind text="N.C.">none</kind></harmony>`。
 */
export class NoChord extends ChordSymbol {
  static className = 'NoChord'
  /** 是否写成 rest（writeAsChord=true 时导出为 Rest*/
  writeAsChord = false

  constructor(text: string = 'N.C.') {
    super('C')
    // NoChord 不生成 pitches；chordKind 在 toElement 内硬编码为 'none'
    ;(this as { chordKindStr: string }).chordKindStr = text
  }

  /** 显示文本。 */
  get text(): string {
    return this.chordKindStr
  }
  set text(value: string) {
    ;(this as { chordKindStr: string }).chordKindStr = value
  }

  /**
   * 产出 `<harmony><root><root-step text="">C</root-step></root>
   * <kind text="N.C.">none</kind></harmony>`。
   */
  override toElement(): ReactElement {
    return el('harmony', undefined,
      el('root', undefined,
        el('root-step', { text: '' }, 'C'),
      ),
      el('kind', { text: this.chordKindStr }, 'none'),
    )
  }

  protected override _reprInternal(): string {
    return this.chordKindStr
  }
}

/**
 * 解析和弦符号字符串。
 * 'C' → {root:'C', kind:'', bass:undefined}
 * 'Dm' → {root:'D', kind:'m', bass:undefined}
 * 'G7' → {root:'G', kind:'7', bass:undefined}
 * 'C/E' → {root:'C', kind:'', bass:'E'}
 */
function parseChordSymbolString(s: string): { root: string; kind: string; bass: string | undefined } {
  // 分离 bass（/后面）
  let bass: string | undefined
  let main = s
  const slashIdx = s.indexOf('/')
  if (slashIdx >= 0) {
    main = s.substring(0, slashIdx)
    bass = s.substring(slashIdx + 1)
  }
  // 根音 = 字母 + 可选升降号
  const rootMatch = main.match(/^([A-G][#-]?)/)
  const root = rootMatch ? rootMatch[1] : defaultTo(main[0], 'C')
  // kind = 剩余部分
  const kind = main.substring(root.length)
  return { root, kind, bass }
}
