import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import defaultTo from 'lodash/defaultTo'
import { el } from '@engine/musicxml/renderToXml'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'
import { Accidental, resolveAccidentalName, nameToAlter, modifierToAlter, alterToName, alterToAccidentalName } from '@engine/pitch/Accidental'
import { numToIntOrFloat } from '@engine/common/numberTools'

/** 音名 → 半音索引。 */
const STEP_INDEX: Readonly<Record<string, number>> = {
  C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11,
}

/** 反向映射：半音索引 → 音名。 */
const INDEX_TO_STEP: readonly (string | null)[] = ['C', null, 'D', null, 'E', 'F', null, 'G', null, 'A', null, 'B']

/**
 * 序数缩写。
 * 1→st, 2→nd, 3→rd, 4→th, 21→st, 22→nd, 23→rd, 11→th, 12→th。
 */
function ordinalAbbreviation(n: number): string {
  const mod100 = n % 100
  if (mod100 >= 11 && mod100 <= 13) return 'th'
  const mod10 = n % 10
  if (mod10 === 1) return 'st'
  if (mod10 === 2) return 'nd'
  if (mod10 === 3) return 'rd'
  return 'th'
}

/** 音高配置：step（音名）/ alter（半音偏移）/ octave（八度）。 */
export interface I_PitchConfig {
  /** 音名，A-G（大小写不敏感，内部统一大写）。 */
  step?: string
  /** 半音偏移：1=升、-1=降、2=重升、0.5=半升… 不写或 0 视为本位（自然）。 */
  alter?: number
  /** 八度数（中央 C 为 octave 4）。 */
  octave?: number
}

/**
 * 音高。
 *
 * 构造支持两种形式：
 * - 字符串：`new Pitch('C#4')` / `new Pitch('Bb')` / `new Pitch('D--3')`
 * - 配置对象：`new Pitch({ step:'C', alter:1, octave:4 })`
 *
 * 值对象：持有 step / alter / octave，产出 `<pitch>` 元素。
 * 含完整属性：ps / midi / pitchClass / name / nameWithOctave / implicitOctave 等。
 */
export class Pitch {
  static className = 'Pitch'
  private _step: string
  private _alter: number | undefined
  private _octave: number | undefined
  /** 缓存的 Accidental 对象（从 alter 派生，懒创建，displayStatus 等可持久化）。 */
  private _cachedAccidental: Accidental | undefined = undefined
  /** _alter 上次的值（用于检测 alter 变化时清缓存）。 */
  private _alterForCache: number | undefined = undefined
  /** 音高拼写是否是推断的（由 ps/midi 反推时为 true）。 */
  spellingIsInferred = false

  constructor(nameOrConfig: string | I_PitchConfig = {}) {
    if (isString(nameOrConfig)) {
      const parsed = parsePitchName(nameOrConfig)
      this._step = parsed.step
      this._alter = parsed.alter
      this._octave = parsed.octave
    } else {
      this._step = normalizeStep(nameOrConfig.step)
      this._alter = nameOrConfig.alter
      this._octave = nameOrConfig.octave
    }
  }

  // ---- step ----

  get step(): string {
    return this._step
  }
  set step(value: string) {
    const upper = value.trim().toUpperCase()
    if (upper.length !== 1 || !STEP_INDEX.hasOwnProperty(upper)) {
      throw new Error(`Cannot make a step out of '${value}'`)
    }
    this._step = upper
    this.spellingIsInferred = false
  }

  // ---- octave ----

  get octave(): number | undefined {
    return this._octave
  }
  set octave(value: number | undefined) {
    this._octave = value
  }

  /** 隐含八度（octave 缺失时默认 4）。 */
  get implicitOctave(): number {
    return defaultTo(this._octave, 4)
  }

  // ---- accidental / alter ----

  /** alter（半音偏移）。 accidental.alter。 */
  get alter(): number | undefined {
    return this._alter
  }
  set alter(value: number | undefined) {
    this._alter = value
    this._cachedAccidental = undefined  // alter 变化清 accidental 缓存
  }

  /**
   * Accidental 对象。
   * 从 alter 派生，懒创建并**缓存**（displayStatus 等状态可持久化跨访问）。
   * alter 为 undefined 或 0 时返回 undefined。
   * setter 接受 Accidental / 字符串 / 数字 / undefined。
   */
  get accidental(): Accidental | undefined {
    if (isNil(this._alter) || this._alter === 0) {
      // alter=0：默认无 accidental，但若已显式设置过 natural（如 makeAccidentals）则返回它
      if (isDefined(this._cachedAccidental) && this._cachedAccidental.name === 'natural') {
        return this._cachedAccidental
      }
      return undefined
    }
    // alter 未变则复用缓存（保留 displayStatus 等）
    if (this._alterForCache === this._alter && isDefined(this._cachedAccidental)) {
      return this._cachedAccidental
    }
    this._cachedAccidental = new Accidental(this._alter)
    this._alterForCache = this._alter
    return this._cachedAccidental
  }
  set accidental(value: Accidental | string | number | undefined) {
    if (isNil(value)) {
      this._alter = undefined
      this._cachedAccidental = undefined
    } else if (value instanceof Accidental) {
      // 直接给 Accidental 实例：保留该对象（含 displayStatus 等），不清缓存
      this._alter = value.alter
      this._cachedAccidental = value
      this._alterForCache = value.alter
      return
    } else if (isString(value)) {
      this._alter = nameToAlter(resolveAccidentalName(value))
    } else {
      this._alter = value
    }
    // 非 Accidental 实例：清缓存让下次 getter 重建
    this._cachedAccidental = undefined
  }

  /** 是否带临时记号（非自然）。 */
  get hasAccidental(): boolean {
    // 有 Accidental 对象就算（含 makeAccidentals 创建的 natural，alter=0）
    if (isDefined(this.accidental)) return true
    return isDefined(this._alter) && this._alter !== 0
  }

  // ---- name ----

  /** 音名（step + accidental modifier，不含 octave）。如 'D#'、'B-'。 */
  get name(): string {
    if (this.hasAccidental) {
      return this._step + alterToModifier(this._alter!)
    }
    return this._step
  }
  set name(usrStr: string) {
    const parsed = parsePitchName(usrStr)
    this._step = parsed.step
    this._alter = parsed.alter
    if (isDefined(parsed.octave)) this._octave = parsed.octave
  }

  /** unicode 音名（如 'G♯'）。 */
  get unicodeName(): string {
    if (this.hasAccidental) {
      return this._step + alterToUnicode(this._alter!)
    }
    return this._step
  }

  // ---- nameWithOctave ----

  /** 音名 + 八度。如 'G#4'。 */
  get nameWithOctave(): string {
    if (isNil(this._octave)) return this.name
    return this.name + String(this._octave)
  }
  set nameWithOctave(value: string) {
    const parsed = parsePitchName(value)
    this._step = parsed.step
    this._alter = parsed.alter
    this._octave = parsed.octave
  }

  /** unicode 音名 + 八度。 */
  get unicodeNameWithOctave(): string {
    if (isNil(this._octave)) return this.unicodeName
    return this.unicodeName + String(this._octave)
  }

  // ---- ps ----

  /**
   * pitch space 值（浮点，C4=60.0）。
   * 公式：(implicitOctave + 1) * 12 + stepIndex + alter。
   */
  get ps(): number {
    const stepIndex = defaultTo(STEP_INDEX[this._step], 0)
    let psVal = (this.implicitOctave + 1) * 12 + stepIndex
    if (isDefined(this._alter)) psVal += this._alter
    return psVal
  }

  // ---- midi ----

  /**
   * MIDI note number（整数 0-127）。
   * schoolYardRounding：floor(ps + 0.5)，然后 clamp 到 0-127。
   */
  get midi(): number {
    const roundedPS = Math.floor(this.ps + 0.5)
    if (roundedPS > 127) {
      return Math.min((12 * 9) + (roundedPS % 12), 127)
    } else if (roundedPS < 0) {
      return 0 + (roundedPS % 12)
    }
    return roundedPS
  }
  set midi(value: number) {
    const clamped = Math.max(0, Math.min(127, Math.round(value)))
    // 通过 ps 反推 step/alter/octave（简化版）
    this.setFromPs(clamped)
    this.spellingIsInferred = true
  }

  // ---- pitchClass ----

  /** pitch class（0-11，C=0）。 */
  get pitchClass(): number {
    return Math.round(this.ps) % 12
  }
  set pitchClass(value: number) {
    //
    const clamped = ((value % 12) + 12) % 12
    this.midi = Math.floor(this.ps / 12) * 12 + clamped
  }

  /**
   * pitch class 字符串。
   * 10→'A'、11→'B'，其余为数字字符串。
   */
  get pitchClassString(): string {
    const pc = this.pitchClass
    if (pc === 10) return 'A'
    if (pc === 11) return 'B'
    return String(pc)
  }
  set pitchClassString(v: string) {
    // 字符串 → pitchClass
    const upper = v.toUpperCase()
    if (upper === 'A') this.pitchClass = 10
    else if (upper === 'B') this.pitchClass = 11
    else this.pitchClass = parseInt(v, 10)
  }

  /**
   * 自然音编号。
   * C0=1, D0=2, ..., C4=29（忽略临时记号）。
   * = octave * 7 + stepIndex(C=1,...,B=7)
   */
  get diatonicNoteNum(): number {
    const stepToNum: Record<string, number> = { C: 1, D: 2, E: 3, F: 4, G: 5, A: 6, B: 7 }
    return (this.implicitOctave * 7) + (defaultTo(stepToNum[this._step], 1))
  }
  set diatonicNoteNum(newNum: number) {
    //
    const octave = Math.floor((newNum - 1) / 7)
    const stepIdx = ((newNum - 1) % 7)
    const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
    this._step = STEPS[stepIdx]
    this._octave = octave
  }

  /**
   * 通知 client（Note）音高已变。
   * 简化：Pitch 不持 client，空操作。
   */
  informClient(): void {
    // Pitch 不直接持有 Note client，空操作
  }

  /**
   * MIDI 与 12 平均律的音分偏差。
   * 简化：十二平均律下返回 0（无微调时）。
   */
  getCentShiftFromMidi(): number {
    // ps 与 midi 的差 × 100（无 microtone 时为 0）
    return Math.round((this.ps - this.midi) * 100)
  }

  // ---- 比较运算 ----

  /** 是否小于另一个 Pitch（按 ps 比较）。 */
  lessThan(other: Pitch): boolean {
    return this.ps < other.ps
  }
  /** 是否大于。 */
  greaterThan(other: Pitch): boolean {
    return this.ps > other.ps
  }
  /** 是否等于。 */
  equals(other: Pitch): boolean {
    return this.ps === other.ps
  }

  // ---- transpose ----

  /**
   * 移调。
   * @param value 半音数（正=上行，负=下行）
   * @param inPlace 是否原地修改（默认 false，返回新 Pitch）
   */
  transpose(value: number, inPlace = false): Pitch {
    const target = inPlace ? this : this.clone()
    const newPs = target.ps + value
    target.setFromPsPublic(newPs)
    target.spellingIsInferred = true
    return target
  }

  /**
   * 公开的 setFromPs（转调用）。
   */
  private setFromPsPublic(psVal: number): void {
    this.setFromPs(psVal)
  }

  // ---- frequency----

  /** 2 的 12 次方根（十二平均律半音频率比）。 */
  private static readonly TWELFTH_ROOT_OF_TWO = Math.pow(2, 1 / 12)

  /**
   * 频率（Hz
   * 基于 A4=440Hz 等比律，由 ps 计算：440 × 2^((ps-69)/12)。
   */
  get frequency(): number {
    return this.freq440
  }
  set frequency(value: number) {
    this.freq440 = value
  }

  /**
   * A4=440Hz 等比律频率。
   * 由 ps 计算：440 × 2^((ps-69)/12)。
   */
  get freq440(): number {
    const a4offset = this.ps - 69
    return 440.0 * Math.pow(Pitch.TWELFTH_ROOT_OF_TWO, a4offset)
  }
  set freq440(value: number) {
    //
    const ps = 12 * (Math.log(value / 440.0) / Math.log(2)) + 69
    this.setFromPsPublic(ps)
    this.spellingIsInferred = true
  }

  // ---- 等音转换----

  /**
   * 是否为另一音的等音。
   * 按 ps 比较：相同 ps（或 octave 缺省时按 mod 12）即等音。
   */
  isEnharmonic(other: Pitch): boolean {
    if (isNil(other.octave) || isNil(this.octave)) {
      return (((other.ps - this.ps) % 12) + 12) % 12 === 0
    }
    return other.ps === this.ps
  }

  /**
   * 更高一个等音（减二度上方
   * 如 C# → D-。inPlace=true 原地修改返回 undefined。
   */
  getHigherEnharmonic(inPlace = false): Pitch | undefined {
    return this.getEnharmonicHelper(inPlace, true)
  }

  /**
   * 更低一个等音（减二度下方
   * 如 D- → C#。inPlace=true 原地修改返回 undefined。
   */
  getLowerEnharmonic(inPlace = false): Pitch | undefined {
    return this.getEnharmonicHelper(inPlace, false)
  }

  /**
   * 等音转换的辅助。
   * 减二度(d2)上下移。简化版：基于 ps 不变直接推算。
   *
   * up=true：音名升一级（C# → D-）
   * up=false：音名降一级（D- → C#）
   *
   * 不变量：目标 ps == 原 ps。由 (octave+1)*12 + stepSemi + alter = ps 反推 alter 和 octave。
   */
  private getEnharmonicHelper(inPlace: boolean, up: boolean): Pitch | undefined {
    const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
    const idx = STEPS.indexOf(this._step)
    const newStepIdx = up ? (idx + 1) % 7 : (idx - 1 + 7) % 7
    const newStep = STEPS[newStepIdx]
    const newStepSemi = defaultTo(STEP_INDEX[newStep], 0)

    const targetPs = this.ps  // 不变量
    const target = inPlace ? this : this.clone()
    target._step = newStep

    if (isDefined(target._octave)) {
      // 由 ps 反推 octave + alter：ps = (octave+1)*12 + newStepSemi + alter
      // 按 alter 最接近 0 估 octave（偏好最小 |alter|）
      const approxOctave = Math.round((targetPs - newStepSemi) / 12) - 1
      target._octave = approxOctave
      const newAlter = targetPs - ((approxOctave + 1) * 12 + newStepSemi)
      target._alter = newAlter
    } else {
      // octaveless：只算 alter（按 octave=4 估，但不存）
      const newAlter = targetPs - (5 * 12 + newStepSemi)
      target._alter = ((newAlter % 12) + 12) % 12 > 6
        ? ((newAlter % 12) + 12) % 12 - 12
        : ((newAlter % 12) + 12) % 12
    }
    return inPlace ? undefined : target
  }

  /**
   * 返回最常见的等音拼写。
   * 通常返回减少临时记号的拼写。
   */
  getEnharmonic(inPlace = false): Pitch | undefined {
    // ：在两个等音中选 |alter| 较小者
    const higher = this.getHigherEnharmonic(false)!
    const currentAbs = Math.abs(defaultTo(this._alter, 0))
    const higherAbs = Math.abs(defaultTo(higher._alter, 0))
    if (higherAbs < currentAbs) {
      if (inPlace) {
        this._step = higher._step
        this._alter = higher._alter
        return undefined
      }
      return higher
    }
    const lower = this.getLowerEnharmonic(false)!
    const lowerAbs = Math.abs(defaultTo(lower._alter, 0))
    if (lowerAbs < currentAbs && lowerAbs <= higherAbs) {
      if (inPlace) {
        this._step = lower._step
        this._alter = lower._alter
        return undefined
      }
      return lower
    }
    return inPlace ? undefined : this.clone()
  }

  /**
   * 简化等音拼写。
   * 把 triple-sharp 等极端拼写简化为最简形式。
   */
  simplifyEnharmonic(inPlace = false): Pitch | undefined {
    return this.getEnharmonic(inPlace)
  }

  /**
   * 返回所有常见等音。
   * alterLimit 限制返回的 |alter| 上限（默认 2）。
   * 注意： 返回的列表不含自身；本实现同。
   */
  getAllCommonEnharmonics(alterLimit = 2): Pitch[] {
    const result: Pitch[] = []
    // 向上和向下反复等音转换，收集 |alter| <= alterLimit 的
    let up = this.getHigherEnharmonic(false)
    let count = 0
    while (isDefined(up) && Math.abs(defaultTo(up._alter, 0)) <= alterLimit && count < 12) {
      result.push(up)
      up = up.getHigherEnharmonic(false)
      count++
    }
    let down = this.getLowerEnharmonic(false)
    count = 0
    while (isDefined(down) && Math.abs(defaultTo(down._alter, 0)) <= alterLimit && count < 12) {
      result.push(down)
      down = down.getLowerEnharmonic(false)
      count++
    }
    return result
  }

  /**
   * 返回第 number 泛音。
   * number=2 → 高八度，number=3 → 十二度（+2 cents，含 microtone，本实现简化为最近十二平均律音）。
   * 简化：不含 microtone（cents 偏移），返回最近的十二平均律 Pitch。
   */
  getHarmonic(number: number): Pitch {
    // 泛音 number 的频率比 = number，半音数 = 12 * log2(number)
    const semitones = 12 * Math.log(number) / Math.log(2)
    const target = this.clone()
    const newPs = target.ps + semitones
    target.setFromPsPublic(newPs)
    target.spellingIsInferred = true
    return target
  }

  /**
   * 反复下移八度，直到不高于 target。
   *
   *
   * 已在 target 之下（含相等）则不变。`minimize=true` 时，已在下方者会上移到最接近 target 的八度。
   * @param target 目标音（octaveless 时按默认 4 处理）
   * @param minimize 已在下方时上移到最近八度
   * @param inPlace 原地修改（返回 undefined）
   */
  transposeBelowTarget(target: Pitch, minimize = false, inPlace = false): Pitch | undefined {
    const src = inPlace ? this : this.clone()
    const targetPs = isNil(target.octave) ? target.psForOctave(4) : target.ps
    // 反复下移直到 src.ps <= targetPs
    while (src.ps - targetPs > 0) {
      src.octave = src.octave! - 1
    }
    // minimize：已在下方者上移到最近八度（与 target 间距 < 12 半音即停）
    if (minimize) {
      while (targetPs - src.ps >= 12) {
        src.octave = src.octave! + 1
      }
    }
    return inPlace ? undefined : src
  }

  /**
   * 反复上移八度，直到不低于 target。
   *
   *
   * `minimize=true` 时，已在上方者会下移到最近八度。
   *
   * 注意：本实现与 一致——source 必须有 octave，否则抛异常
   * target 若 octaveless 按默认 4 处理。
   * @param target 目标音
   * @param minimize 已在上方时下移到最近八度
   * @param inPlace 原地修改（返回 undefined）
   */
  transposeAboveTarget(target: Pitch, minimize = false, inPlace = false): Pitch | undefined {
    if (isNil(this.octave)) {
      throw new Error('Cannot call transposeAboveTarget with an octaveless Pitch.')
    }
    const src = inPlace ? this : this.clone()
    const targetPs = isNil(target.octave) ? target.psForOctave(4) : target.ps
    // 反复上移直到 src.ps >= targetPs
    while (src.ps - targetPs < 0) {
      src.octave = src.octave! + 1
    }
    // minimize：已在上方者下移到最近八度（与 target 间距 < 12 半音即停）
    if (minimize) {
      while (src.ps - targetPs >= 12) {
        src.octave = src.octave! - 1
      }
    }
    return inPlace ? undefined : src
  }

  /**
   * 返回本音相对 fundamental 的泛音编号与音分偏移。
   *
   *
   *     G5.harmonicFromFundamental(C4) → (3, 2.0)（第 3 泛音，偏高 2 cents）
   *     E6.harmonicFromFundamental(C4) → (5, -14.0)
   *
   * 本实现不含 microtone（cents 来自 ps 差 × 100， 的 round(gap, sig) * 100）。
   * 若本音不高于 fundamental，抛异常（与 一致）。
   * @param fundamental 基音（字符串或 Pitch）
   * @returns [泛音编号, 音分偏移]
   */
  harmonicFromFundamental(fundamental: string | Pitch): [number, number] {
    const fund = isString(fundamental) ? new Pitch(fundamental) : fundamental
    if (this.ps <= fund.ps) {
      throw new Error(
        `cannot find an equivalent harmonic for a fundamental (${fund}) that is not above this Pitch (${this})`,
      )
    }
    // 收集 fundamental 各阶泛音的精确（小数）ps，直到首次超过本音 ps。
    // 用精确 ps 而非 getHarmonic（后者四舍五入到十二平均律）以保留 cents 偏移。
    const found: Array<[number, number]> = []
    for (let i = 1; i < 32; i++) {
      const hPs = fund.harmonicPs(i)
      found.push([i, hPs])
      if (hPs > this.ps) break
    }
    let harmonicMatch: number
    let gap: number
    if (found.length < 2) {
      const [hm, hPs] = found[0]
      harmonicMatch = hm
      gap = hPs > this.ps ? hPs - this.ps
        : hPs < this.ps ? this.ps - hPs
          : 0
    } else {
      const [harmonicLower, lowerPs] = found[found.length - 2]
      const [harmonicHigher, higherPs] = found[found.length - 1]
      const distanceLower = this.ps - lowerPs
      const distanceHigher = higherPs - this.ps
      if (distanceLower <= distanceHigher) {
        harmonicMatch = harmonicLower
        gap = -Math.abs(distanceLower)
      } else {
        harmonicMatch = harmonicHigher
        gap = Math.abs(distanceHigher)
      }
    }
    //  默认四舍五入到最近的音分（cents），故把 ps 差 ×100 后取整。
    gap = Math.round(gap * 100)
    return [harmonicMatch, gap]
  }

  /**
   * 第 number 泛音的精确（小数）ps。
   * 与 {@link getHarmonic} 的区别：不四舍五入到十二平均律，保留 cents 偏移信息。
   * 用于 harmonicFromFundamental / harmonicString 的音分计算。
   */
  private harmonicPs(number: number): number {
    const semitones = 12 * Math.log(number) / Math.log(2)
    return this.ps + semitones
  }

  /**
   * 返回泛音等价的字符串表示。
   *
   *
   *     C4.harmonicString('c3') → '2ndH/C3'
   *
   * 无 fundamental 且未设置本音 fundamental 时抛异常（与 一致）。
   * @param fundamental 基音（字符串/Pitch/undefined）
   */
  harmonicString(fundamental: string | Pitch | undefined = undefined): string {
    const fund = isNil(fundamental)
      ? this.fundamental
      : isString(fundamental) ? new Pitch(fundamental) : fundamental
    if (isNil(fund)) {
      throw new Error('no fundamental is defined for this Pitch: provide one as an argument')
    }
    const [harmonic, cents] = this.harmonicFromFundamental(fund)
    const abbr = ordinalAbbreviation(harmonic)
    if (cents === 0) {
      return `${harmonic}${abbr}H/${fund.nameWithOctave}`
    }
    // microtone 符号取反（建议偏移的泛音），格式 '(+Nc)'/'(-Nc)'
    const shiftedCents = -cents
    const sign = shiftedCents > 0 ? '+' : '-'
    return `${harmonic}${abbr}H(${sign}${Math.abs(shiftedCents)}c)/${fund.nameWithOctave}`
  }

  /**
   * 按指定八度返回 ps（不依赖本音 octave，用于 octaveless target 处理）。
   */
  private psForOctave(octave: number): number {
    const stepSemi = defaultTo(STEP_INDEX[this._step], 0)
    return (octave + 1) * 12 + stepSemi + defaultTo(this._alter, 0)
  }

  // ---- fundamental / groups----

  /** 基音。 */
  fundamental: Pitch | undefined
  /** 音高分组。 */
  groups: Pitch[] = []

  /**
   * 克隆（返回值相等的独立 Pitch）。
   */
  clone(): Pitch {
    const p = new Pitch()
    p._step = this._step
    p._alter = this._alter
    p._octave = this._octave
    p.spellingIsInferred = this.spellingIsInferred
    // 保留缓存的 Accidental（含 makeAccidentals 设的 displayStatus 等）
    // 否则 clone 后丢掉临时记号显示状态。
    // 深拷贝 Accidental：多个 clone 共享同一 Accidental 对象会导致 displayStatus 串扰
    // （如 splitAtDurations 拆出多个子音，改一个的 ds 会影响全部）。
    if (isDefined(this._cachedAccidental)) {
      // 深拷贝：new Accidental(name) + 复制 displayStatus/displayType/displayStyle
      const acc = new Accidental(this._cachedAccidental.name)
      acc.displayStatus = this._cachedAccidental.displayStatus
      acc.displayType = this._cachedAccidental.displayType
      acc.displayStyle = this._cachedAccidental.displayStyle
      p._cachedAccidental = acc
      p._alterForCache = this._alterForCache
    }
    return p
  }

  // ---- fullName ----

  /** 完整名。如 'A-flat in octave 3'。 */
  get fullName(): string {
    let name = this._step
    if (this.hasAccidental) {
      name += `-${alterToFullName(this._alter!)}`
    }
    if (isDefined(this._octave)) {
      name += ` in octave ${this._octave}`
    }
    return name
  }

  /**
   * 由 ps 值反推 step/alter/octave（简化版 _convertPsToStep）。
   */
  private setFromPs(psVal: number): void {
    const octave = Math.floor(psVal / 12) - 1
    const pc = Math.round(psVal) % 12
    const stepName = INDEX_TO_STEP[pc]
    if (isDefined(stepName)) {
      this._step = stepName
      this._alter = undefined
    } else {
      // 半音位置（C#/D- 等）：选 C/D/F/G/A 加升号
      const flatStep = INDEX_TO_STEP[pc - 1 < 0 ? 11 : pc - 1]
      if (isDefined(flatStep)) {
        this._step = flatStep
        this._alter = 1 // 升号
      }
    }
    this._octave = octave
  }

  // ---- toString ----

  toString(): string {
    return this.nameWithOctave
  }

  // ---- toElement（产出 MusicXML）----

  /** 产出 `<pitch><step>[<alter>]<octave></pitch>`。 */
  toElement(): ReactElement {
    const children: ReactElement[] = [el('step', undefined, this._step)]
    // 只在有 Accidental 对象时输出 alter。
    if (isDefined(this.accidental)) {
      children.push(el('alter', undefined, numToIntOrFloat(defaultTo(this._alter, 0))))
    }
    if (isDefined(this._octave)) {
      children.push(el('octave', undefined, this._octave))
    }
    return el('pitch', undefined, ...children)
  }
}

// ===================== 辅助函数 =====================

/** 音名解析结果。 */
interface ParsedPitch {
  step: string
  alter: number | undefined
  octave: number | undefined
}

/**
 * 解析音名字符串。
 */
export function parsePitchName(usrStr: string): ParsedPitch {
  const trimmed = usrStr.trim()
  const octChars: string[] = []
  const nameChars: string[] = []
  let foundNonOctave = false
  for (const char of trimmed) {
    if (char >= '0' && char <= '9') {
      if (!foundNonOctave) throw new Error(`音名里 octave 不能在 pitch 之前：${usrStr}`)
      octChars.push(char)
    } else {
      foundNonOctave = true
      nameChars.push(char)
    }
  }
  const nameStr = nameChars.join('')
  const octStr = octChars.join('')
  if (nameStr.length === 0) throw new Error(`无法从字符串解析音名：${usrStr}`)

  const step = normalizeStep(nameStr[0])
  let alter: number = 0  // ：自然音 alter=0（不是 undefined）
  if (nameStr.length > 1) {
    const modifier = nameStr.slice(1)
    const name = resolveAccidentalName(modifier)
    alter = nameToAlter(name)
  }
  const octave = octStr ? parseInt(octStr, 10) : undefined
  return { step, alter, octave }
}

/** 规约 step 为单字母大写。 */
function normalizeStep(step?: string): string {
  if (isNil(step) || step === '') return 'C'
  const upper = step.toUpperCase()
  if (!/^[A-G]$/.test(upper)) throw new Error(`无效的音名 step：${step}（应为 A-G）`)
  return upper
}

/** alter → modifier 字符串（如 1→'#', -1→'-', -2→'--'）。 */
const ALTER_TO_MODIFIER: Readonly<Record<string, string>> = {
  '0': '', '1': '#', '2': '##', '3': '###', '4': '####',
  '-1': '-', '-2': '--', '-3': '---', '-4': '----',
  '0.5': '~', '1.5': '#~', '-0.5': '`', '-1.5': '-`',
}
function alterToModifier(alter: number): string {
  return defaultTo(ALTER_TO_MODIFIER[String(alter)], '')
}

/** alter → unicode 符号（如 1→'♯', -1→'♭'）。 */
const ALTER_TO_UNICODE: Readonly<Record<string, string>> = {
  '1': '♯', '-1': '♭', '2': '♯♯', '-2': '♭♭',
  '0.5': '¼', '-0.5': '¼♭',
}
function alterToUnicode(alter: number): string {
  return defaultTo(ALTER_TO_UNICODE[String(alter)], '')
}

/** alter → 全名（如 1→'sharp', -1→'flat'）。 */
function alterToFullName(alter: number): string {
  return alterToName(alter)
}
