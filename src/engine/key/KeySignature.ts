import defaultTo from 'lodash/defaultTo'
import isDefined from '@engine/common/isDefined'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { printStyleAttrs } from '@engine/musicxml/exportStyle'
import { SongXmlObject } from '@engine/base'
import { Pitch } from '@engine/pitch/Pitch'
import isNil from 'lodash/isNil'

/** KeyException。 */
export class KeyException extends Error {
  static className = 'KeyException'
  constructor(message: string) { super(message); this.name = 'KeyException' }
}

/** 调号配置。 */
export interface I_KeySignatureConfig {
  /** 升号/降号数。正=升，负=降。默认 0。 */
  fifths?: number
}

/** 五度圈升号顺序。 */
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B']

/** 五度圈降号顺序。 */
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F']

/** 大调主音 → fifths 映射。 */
const MAJOR_SHARPS: Record<string, number> = {
  'C': 0, 'G': 1, 'D': 2, 'A': 3, 'E': 4, 'B': 5, 'F#': 6, 'C#': 7,
  'F': -1, 'B-': -2, 'E-': -3, 'A-': -4, 'D-': -5, 'G-': -6, 'C-': -7,
}

/** 调式偏移。 */
const MODE_ALTER: Record<string, number> = {
  major: 0, ionian: 0,
  minor: -3, aeolian: -3,
  dorian: -2, phrygian: -4,
  lydian: 1, mixolydian: -1,
  locrian: -5,
}

/** fifths → 大调主音名（反向映射）。 */
const FIFTHS_TO_MAJOR: Record<number, string> = {}
for (const [k, v] of Object.entries(MAJOR_SHARPS)) {
  FIFTHS_TO_MAJOR[v] = k
}

/**
 * 调号。
 */
export class KeySignature extends SongXmlObject {
  static className = 'KeySignature'
  override classSortOrder = 2
  readonly fifths: number
  protected _alteredPitches: Pitch[] | undefined

  constructor(config: I_KeySignatureConfig = {}) {
    super()
    this.fifths = defaultTo(config.fifths, 0)
  }

  /** sharps 别名。 */
  get sharps(): number { return this.fifths }

  /**
   * 被改变的音高列表。
   * 升号：F# C# G# D# A# E# B#
   * 降号：B- E- A- D- G- C- F-
   */
  get alteredPitches(): Pitch[] {
    if (isDefined(this._alteredPitches)) return this._alteredPitches
    const post: Pitch[] = []
    if (this.fifths > 0) {
      for (let i = 0; i < this.fifths && i < SHARP_ORDER.length; i++) {
        post.push(new Pitch({ step: SHARP_ORDER[i], alter: 1 }))
      }
    } else if (this.fifths < 0) {
      for (let i = 0; i < Math.abs(this.fifths) && i < FLAT_ORDER.length; i++) {
        post.push(new Pitch({ step: FLAT_ORDER[i], alter: -1 }))
      }
    }
    return post
  }
  set alteredPitches(value: Pitch[]) {
    this._alteredPitches = value
  }

  /**
   * 转为 Key。
   */
  asKey(mode?: string): Key {
    const m = defaultTo(mode, 'major')
    const tonicName = defaultTo(FIFTHS_TO_MAJOR[this.fifths], 'C')
    return new Key({ tonic: tonicName, mode: m })
  }

  /** 子类（Key）可覆盖。 */
  protected modeChildren(): ReactElement[] {
    return []
  }

  override toElement(): ReactElement {
    const children: ReactElement[] = [el('fifths', undefined, this.fifths)]
    const mode = this.modeChildren()
    if (mode.length > 0) children.push(...mode)
    // print-style
    const attrs = printStyleAttrs(this)
    return el('key', Object.keys(attrs).length > 0 ? attrs : undefined, ...children)
  }

  protected override _reprInternal(): string {
    const ns = this.fifths
    if (ns > 1) return `of ${ns} sharps`
    if (ns === 1) return 'of 1 sharp'
    if (ns === 0) return 'of no sharps or flats'
    if (ns === -1) return 'of 1 flat'
    return `of ${Math.abs(ns)} flats`
  }
}

/** 调式配置。 */
export interface I_KeyConfig {
  tonic?: string
  alter?: number
  mode?: string
}

/**
 * 调。
 *
 * Key 继承 KeySignature（多继承 DiatonicScale 在 TS 中简化）。
 */
export class Key extends KeySignature {
  static className = 'Key'
  readonly tonic: string
  readonly mode: string

  constructor(config: I_KeyConfig = {}) {
    const tonic = normalizeStep(defaultTo(config.tonic, 'C'))
    const alter = defaultTo(config.alter, 0)
    const mode = defaultTo(config.mode, 'major').toLowerCase()
    const fifths = computeFifths(tonic, alter, mode)
    super({ fifths })
    this.tonic = tonic
    this.mode = mode
  }

  /** 主音名（含大小写：大调用大写，小调用小写首字母）。 */
  get tonicPitchNameWithCase(): string {
    if (this.mode === 'minor' || this.mode === 'aeolian') {
      return this.tonic.toLowerCase()
    }
    return this.tonic
  }

  /**
   * 关系调。
   * 大调 → 关系小调，小调 → 关系大调。
   */
  get relative(): Key {
    if (this.mode === 'major') {
      return this.asKey('minor')
    } else if (this.mode === 'minor') {
      return this.asKey('major')
    }
    return this
  }

  override modeChildren(): ReactElement[] {
    return [el('mode', undefined, this.mode)]
  }

  /**
   * 获取调式音阶。
   * 返回 Pitch 数组（含八度音），如 C 大调 → [C4,D4,E4,F4,G4,A4,B4,C5]。
   */
  getScale(): { pitches: Pitch[] } {
    const stepNames = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
    // 音阶间隔模式（全全半全全全半 = 大调，全半全全半全全 = 小调）
    const majorPattern = [2, 2, 1, 2, 2, 2, 1]
    const minorPattern = [2, 1, 2, 2, 1, 2, 2]
    const pattern = (this.mode === 'minor' || this.mode === 'aeolian') ? minorPattern : majorPattern
    const tonicStep = this.tonic[0].toUpperCase()
    const tonicAlter = this.tonic.length > 1 ? (this.tonic[1] === '#' ? 1 : -1) : 0
    const startIdx = stepNames.indexOf(tonicStep)
    const startOctave = 4
    // 构建 Pitch 数组
    const pitches: Pitch[] = []
    let currentStep = startIdx
    let currentOctave = startOctave
    for (let i = 0; i < 8; i++) {
      const stepName = stepNames[currentStep]
      const alter = i === 0 ? tonicAlter : this.getAlterForStep(stepName)
      pitches.push(new Pitch({ step: stepName, octave: currentOctave, alter }))
      if (i < 7) {
        const interval = pattern[i]
        currentStep += interval === 2 ? (currentStep === 2 || currentStep === 6 ? 1 : 2) : 1
        if (currentStep === 2 && interval === 1) currentStep = 2 // E-F
        if (currentStep === 6 && interval === 1) currentStep = 6 // B-C
        // 更准确的步进
        const stepAdvance = (interval === 2 && (currentStep === 2 || currentStep === 6 || currentStep === 1 || currentStep === 5)) ? 1 : 1
        // 实际上：2 半音 = +2 步（E→F#除外），1 半音 = +1 步
        // E→F 是 1 半音但只 1 步，B→C 同理。F→G 是 2 半音 2 步。
        // 重新用更简单的方法
        currentStep = startIdx
        currentOctave = startOctave
        // 重算到第 i+1 个音
        let semis = 0
        for (let j = 0; j <= i; j++) semis += pattern[j]
        // 找正确的 step
        const tonicPs = new Pitch({ step: tonicStep, octave: startOctave, alter: tonicAlter }).ps
        const targetPs = tonicPs + semis
        // 在 stepNames 中找最接近的
        for (let o = startOctave; o <= startOctave + 2; o++) {
          for (let s = 0; s < 7; s++) {
            const p0 = new Pitch({ step: stepNames[s], octave: o, alter: 0 })
            const diff = targetPs - p0.ps
            if (diff >= -2 && diff <= 2) {
              currentStep = s
              currentOctave = o
            }
          }
        }
      }
    }
    // 用更直接的方式重新构建
    const tonicPitch = new Pitch({ step: tonicStep, octave: startOctave, alter: tonicAlter })
    const tonicPs = tonicPitch.ps
    const result: Pitch[] = [tonicPitch.clone()]
    let cumSemis = 0
    for (let i = 0; i < 7; i++) {
      cumSemis += pattern[i]
      const targetPs = tonicPs + cumSemis
      // 找音阶音的 step 和 alter
      const nextStepIdx = (startIdx + i + 1) % 7
      const octAdj = Math.floor((startIdx + i + 1) / 7)
      const stepName = stepNames[nextStepIdx]
      const natPs = new Pitch({ step: stepName, octave: startOctave + octAdj, alter: 0 }).ps
      const alter = targetPs - natPs
      result.push(new Pitch({ step: stepName, octave: startOctave + octAdj, alter }))
    }
    return { pitches: result }
  }

  /** 根据 KeySignature 的 fifths 获取某 step 的 alter 值 */
  private getAlterForStep(step: string): number {
    const sharps = ['F', 'C', 'G', 'D', 'A', 'E', 'B']
    const flats = ['B', 'E', 'A', 'D', 'G', 'C', 'F']
    if (this.fifths > 0) {
      return step && sharps.indexOf(step) < this.fifths ? 1 : 0
    } else if (this.fifths < 0) {
      return step && flats.indexOf(step) < Math.abs(this.fifths) ? -1 : 0
    }
    return 0
  }

  override equals(other: unknown): boolean {
    if (!(other instanceof Key)) return false
    return this.tonic === other.tonic && this.mode === other.mode
  }

  toString(): string {
    return `${this.tonicPitchNameWithCase} ${this.mode}`
  }

  protected override _reprInternal(): string {
    return `of ${this.toString()}`
  }
}

// ---- 辅助函数 ----

const FIFTHS_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B']
type T_FifthStep = (typeof FIFTHS_ORDER)[number]

function computeFifths(step: string, alter: number, mode: string): number {
  const idx = FIFTHS_ORDER.indexOf(step as T_FifthStep)
  let sharps = idx - 1
  sharps += 7 * alter
  sharps += defaultTo(MODE_ALTER[mode], 0)
  return sharps
}

function normalizeStep(step: string): string {
  const upper = step.toUpperCase()
  if (!/^[A-G]$/.test(upper)) {
    throw new Error(`无效的主音音名：${step}（应为 A-G）`)
  }
  return upper
}
