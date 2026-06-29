import { opFrac, type OffsetQL } from '@engine/common/numberTools'
import defaultTo from 'lodash/defaultTo'
import isDefined from '@engine/common/isDefined'
import isString from 'lodash/isString'
import isNil from 'lodash/isNil'
import isNumber from 'lodash/isNumber'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { NotRest } from '@engine/note/GeneralNote'
import { Duration, type T_DurationValue } from '@engine/duration/Duration'
import { Note } from '@engine/note/Note'
import { Pitch } from '@engine/pitch/Pitch'
import { Tie } from '@engine/note/Tie'
import { Volume } from '@engine/volume'

/** ChordException。 */
export class ChordException extends Error {
  static className = 'ChordException'
  constructor(message: string) { super(message); this.name = 'ChordException' }
}

/**
 * step 字母 → diatonic note number offset。
 * C=0, D=1, E=2, F=3, G=4, A=5, B=6。用于 root 算法的字母三度叠置判定。
 */
const STEP_TO_DNN_OFFSET: Record<string, number> = {
  C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6,
}

/** Chord 配置。 */
export interface I_ChordConfig {
  duration?: T_DurationValue
  voice?: number
}

/**
 * 和弦基类。
 *
 * 继承 NotRest，持有一组 Note。
 * ChordBase 是 Chord 和 PercussionChord 的共同基类。
 */
export abstract class ChordBase extends NotRest {
  static className = 'ChordBase'
  override readonly isNote: boolean = false
  override readonly isRest: boolean = false
  override readonly isChord: boolean = false
  protected _notes: Note[] = []
  protected _chordDuration: Duration

  protected _overrides: Record<string, unknown> = {}
  /**
   * 分析结果缓存。
   * key 如 'root'/'inversion'/'quality'，分析后缓存避免重算。
   * _notes 变动时需 clearCache（add/remove/sortPitches 等会触发）。
   */
  protected _cache: Record<string, unknown> = {}

  /** 清空分析缓存（add/remove/pitches 变动后调用）。 */
  override clearCache(): void {
    this._cache = {}
  }

  constructor(notes: Array<string | Note | Pitch> = [], config: I_ChordConfig = {}) {
    super()
    this._chordDuration = new Duration(defaultTo(config.duration, 1))
    // 将输入转为 Note 数组
    for (const n of notes) {
      if (n instanceof Note) {
        this._notes.push(n)
      } else if (n instanceof Pitch) {
        this._notes.push(new Note(n))
      } else if (isString(n)) {
        this._notes.push(new Note(n))
      } else if (isNumber(n)) {
        // 数字 → MIDI 或 pitchClass
        this._notes.push(new Note(n < 12 ? new Pitch({ step: 'C', octave: 4 }) : String(n)))
      }
    }
  }

  // ---- duration ----

  override get duration(): Duration { return this._chordDuration }
  override set duration(value: Duration) { this._chordDuration = value }

  override get quarterLength(): OffsetQL {
    return opFrac(this._chordDuration.quarterLength)
  }

  /**
   * 深拷贝（覆盖 base.clone，确保 _notes 内的 Note 独立）。
   */
  override clone(): this {
    const newChord = super.clone()
    newChord._notes = this._notes.map(n => n.clone())
    return newChord
  }

  // ---- notes / pitches ----

  get notes(): readonly Note[] {
    return this._notes
  }

  /** 所有 Pitch。 */
  get pitches(): Pitch[] {
    return this._notes.map(n => n.pitch)
  }
  set pitches(value: Pitch[]) {
    this._notes = value.map(p => new Note(p))
    this.clearCache()
  }

  // ---- 迭代/长度 ----

  get length(): number {
    return this._notes.length
  }

  [Symbol.iterator](): Iterator<Note> {
    let i = 0
    const notes = this._notes
    return {
      next() {
        return i < notes.length
          ? { value: notes[i++], done: false }
          : { value: undefined, done: true }
      },
    }
  }

  /** 按索引取。 */
  get(index: number): Note {
    return this._notes[index]
  }

  // ---- add / remove ----

  /**
   * 添加音符。
   */
  add(note: string | Note | Pitch, runSort = true): void {
    if (isString(note)) {
      this._notes.push(new Note(note))
    } else if (note instanceof Note) {
      this._notes.push(note)
    } else if (note instanceof Pitch) {
      this._notes.push(new Note(note))
    }
    this.clearCache()
    if (runSort) this.sortPitches()
  }

  /**
   * 移除音符。
   */
  remove(removeItem: string | Pitch | Note): void {
    if (isString(removeItem)) {
      const idx = this._notes.findIndex(n => n.pitch.nameWithOctave === removeItem)
      if (idx >= 0) { this._notes.splice(idx, 1); this.clearCache(); return }
      throw new Error('Chord.remove(x), x not in chord')
    }
    if (removeItem instanceof Pitch) {
      const idx = this._notes.findIndex(n => n.pitch.equals(removeItem))
      if (idx >= 0) { this._notes.splice(idx, 1); this.clearCache(); return }
      throw new Error('Chord.remove(x), x not in chord')
    }
    if (removeItem instanceof Note) {
      const idx = this._notes.findIndex(n => n.pitch.equals(removeItem.pitch))
      if (idx >= 0) { this._notes.splice(idx, 1); this.clearCache(); return }
      throw new Error('Chord.remove(x), x not in chord')
    }
    throw new Error(`Cannot remove ${removeItem} from a chord`)
  }

  // ---- tie（重写 NotRest.tie， chord

  override get tie(): Tie | undefined {
    for (const n of this._notes) {
      if (isDefined(n.tie)) return n.tie
    }
    return undefined
  }
  override set tie(value: Tie | undefined) {
    for (const n of this._notes) {
      n.tie = value
    }
  }

  // ---- 排序 ----

  /**
   * 按 ps（pitch space）排序。
   */
  sortPitches(): void {
    this._notes.sort((a, b) => a.pitch.ps - b.pitch.ps)
  }

  // ---- 音高操作 ----

  /**
   * 最低音。
   */
  bass(): Pitch | undefined {
    if (this._notes.length === 0) return undefined
    let lowest = this._notes[0].pitch
    for (const n of this._notes) {
      if (n.pitch.ps < lowest.ps) lowest = n.pitch
    }
    return lowest
  }

  /**
   * 最高音。
   */
  highestPitch(): Pitch | undefined {
    if (this._notes.length === 0) return undefined
    let highest = this._notes[0].pitch
    for (const n of this._notes) {
      if (n.pitch.ps > highest.ps) highest = n.pitch
    }
    return highest
  }

  // ---- 和声分析（root / getChordStep / inversion / quality）----
  //
  // root 纯靠字母（step）三度叠置 + 打分；inversion/quality 用 pitchClass + diatonicNoteNum 算术。

  /**
   * 和声根音。
   *
   * 三态语义：有 override 返回 override；否则查缓存；缓存未命中调 `_findRoot` 并缓存。
   * @param newRoot 传入则设为 override 根音（Pitch/字符串）。
   * @param find 传入 true 强制重算（忽略 override 和缓存）。
   */
  root(newRoot?: Pitch | string, find = false): Pitch | undefined {
    if (find) {
      const found = this._findRoot()
      this._cache.root = found
      return found
    }
    if (isDefined(newRoot)) {
      const rootPitch = isString(newRoot) ? new Pitch(newRoot) : newRoot
      this._overrides.root = rootPitch
      this._cache.root = rootPitch
      return rootPitch
    }
    if (this._overrides.root !== undefined) {
      return this._overrides.root as Pitch
    }
    if (this._cache.root !== undefined) {
      return this._cache.root as Pitch
    }
    const found = this._findRoot()
    this._cache.root = found
    return found
  }

  /**
   * 推断根音。
   *
   * 算法纯字母（不依赖 interval/ChordTablesFile）：
   * 1. 按 step 去重；1 音直接返回，7 音（13 和弦）返回 bass。
   * 2. 快速路径：把 step 排成环，找"完美三度叠置"（相邻间隔 2 或 -5）的起点。
   * 3. 慢速路径：对每个候选音，检查上方是否有 3/5/7/9/11/13 度，打分取最高。
   */
  protected _findRoot(): Pitch {
    if (this._notes.length === 0) {
      throw new ChordException(`no pitches in chord ${this.toString()}`)
    }
    // 按 step 去重（保留顺序）
    const seen = new Set<string>()
    const nonDuplicatingPitches: Pitch[] = []
    for (const n of this._notes) {
      if (!seen.has(n.pitch.step)) {
        seen.add(n.pitch.step)
        nonDuplicatingPitches.push(n.pitch)
      }
    }
    const lenPitches = nonDuplicatingPitches.length

    if (lenPitches === 1) {
      return nonDuplicatingPitches[0]
    }
    if (lenPitches === 7) {
      // 13th chord
      return this.bass()!
    }

    const stepNumsToPitches: Record<number, Pitch> = {}
    for (const p of nonDuplicatingPitches) {
      stepNumsToPitches[STEP_TO_DNN_OFFSET[p.step]] = p
    }
    const stepNums = Object.keys(stepNumsToPitches).map(Number).sort((a, b) => a - b)

    // 快速路径：完美三度叠置
    for (let startIndex = 0; startIndex < lenPitches; startIndex++) {
      let allAreThirds = true
      const thisStepNum = stepNums[startIndex]
      let lastStepNum = thisStepNum
      for (let endIndex = startIndex + 1; endIndex < startIndex + lenPitches; endIndex++) {
        const endIndexMod = endIndex % lenPitches
        const endStepNum = stepNums[endIndexMod]
        if (endStepNum - lastStepNum !== 2 && endStepNum - lastStepNum !== -5) {
          allAreThirds = false
          break
        }
        lastStepNum = endStepNum
      }
      if (allAreThirds) {
        return stepNumsToPitches[thisStepNum]
      }
    }

    // 慢速路径：rootness 打分
    const orderedChordSteps = [3, 5, 7, 2, 4, 6]
    const scores: number[] = []
    for (const p of nonDuplicatingPitches) {
      const thisStepNum = STEP_TO_DNN_OFFSET[p.step]
      const rootThirdList: boolean[] = []
      for (const chordStepTest of orderedChordSteps) {
        const target = (thisStepNum + chordStepTest - 1) % 7
        rootThirdList.push(target in stepNumsToPitches)
      }
      // rootnessFunction: score += 1/(index+6) for each True
      let score = 0
      for (let i = 0; i < rootThirdList.length; i++) {
        if (rootThirdList[i]) score += 1 / (i + 6)
      }
      scores.push(score)
    }
    let mostRootyIndex = 0
    let maxScore = scores[0]
    for (let i = 1; i < scores.length; i++) {
      if (scores[i] > maxScore) {
        maxScore = scores[i]
        mostRootyIndex = i
      }
    }
    return nonDuplicatingPitches[mostRootyIndex]
  }

  /**
   * 取根音上方的某度音。
   * 用 diatonicNoteNum 算字母距离（不依赖 interval）。
   * @param chordStep 1=根音, 3=三音, 5=五音, 7=七音, 9/11/13 同理。
   * @param testRoot 可选，指定根音（默认用 root）。
   */
  getChordStep(chordStep: number, testRoot?: Pitch): Pitch | undefined {
    const rootPitch = defaultTo(testRoot, this.root())
    if (isNil(rootPitch)) return undefined
    const step = ((chordStep - 1) % 7) + 1 // 9→2, 11→4, 13→6
    const rootDnn = rootPitch.diatonicNoteNum
    for (const p of this.pitches) {
      let diatonicDistance = ((p.diatonicNoteNum - rootDnn) % 7) + 1
      if (diatonicDistance < 1) diatonicDistance += 7
      if (diatonicDistance === step) return p
    }
    return undefined
  }

  /** 三音。 */
  get third(): Pitch | undefined {
    if (this._cache.third !== undefined) return this._cache.third as Pitch
    const t = this.getChordStep(3)
    this._cache.third = t
    return t
  }

  /** 五音。 */
  get fifth(): Pitch | undefined {
    if (this._cache.fifth !== undefined) return this._cache.fifth as Pitch
    const f = this.getChordStep(5)
    this._cache.fifth = f
    return f
  }

  /** 七音。 */
  get seventh(): Pitch | undefined {
    if (this._cache.seventh !== undefined) return this._cache.seventh as Pitch
    const s = this.getChordStep(7)
    this._cache.seventh = s
    return s
  }

  /**
   * 根音到某度音的半音数。
   * 用 pitchClass 算术替代 interval（不依赖 interval 模块）。
   */
  semitonesFromChordStep(chordStep: number, testRoot?: Pitch): number | undefined {
    const rootPitch = defaultTo(testRoot, this.root())
    if (isNil(rootPitch)) return undefined
    const target = this.getChordStep(chordStep, rootPitch)
    if (isNil(target)) return undefined
    return (target.pitchClass - rootPitch.pitchClass + 12) % 12
  }

  /**
   * 某度数是否有重复（同字母名但不同升降
   * 如 ['C','E','E-','G'] 在 chordStep=3 上 E 与 E- 重复 → true。
   */
  hasRepeatedChordStep(chordStep: number, testRoot?: Pitch): boolean {
    const rootPitch = defaultTo(testRoot, this.root())
    if (isNil(rootPitch)) return false
    const rootDnn = rootPitch.diatonicNoteNum
    const step = ((chordStep - 1) % 7) + 1
    // 收集该度数上所有半音值
    const semitones = new Set<number>()
    for (const p of this.pitches) {
      let dist = ((p.diatonicNoteNum - rootDnn) % 7) + 1
      if (dist < 1) dist += 7
      if (dist === step) {
        semitones.add((p.pitchClass - rootPitch.pitchClass + 12) % 12)
      }
    }
    return semitones.size > 1
  }

  /**
   * 和弦性质。
   * 返回 'major'/'minor'/'diminished'/'augmented'/'other'。
   * 按根音到三音/五音的半音数判定（不依赖 interval）。
   */
  get quality(): 'major' | 'minor' | 'diminished' | 'augmented' | 'other' {
    if (this._cache.quality !== undefined) {
      return this._cache.quality as 'major' | 'minor' | 'diminished' | 'augmented' | 'other'
    }
    const result = this._computeQuality()
    this._cache.quality = result
    return result
  }

  private _computeQuality(): 'major' | 'minor' | 'diminished' | 'augmented' | 'other' {
    if (this._notes.length === 0) return 'other'
    const third = this.semitonesFromChordStep(3)
    const fifth = this.semitonesFromChordStep(5)
    if (isNil(third)) return 'other'
    if (this.hasRepeatedChordStep(1)) return 'other'
    if (this.hasRepeatedChordStep(3)) return 'other'
    if (isNil(fifth)) {
      if (third === 4) return 'major'
      if (third === 3) return 'minor'
      return 'other'
    }
    if (this.hasRepeatedChordStep(5)) return 'other'
    if (fifth === 7 && third === 4) return 'major'
    if (fifth === 7 && third === 3) return 'minor'
    if (fifth === 8 && third === 4) return 'augmented'
    if (fifth === 6 && third === 3) return 'diminished'
    return 'other'
  }

  /**
   * 转位序号。
   * 由 bass 相对 root 的字母距离决定：
   * bass=根音→0, 三度→1, 五度→2, 七度→3, 九度→4, 十一度→5, 十三度→6。
   * 不在常见转位返回 -1。
   */
  get inversion(): number {
    if (this._cache.inversion !== undefined) {
      return this._cache.inversion as number
    }
    const result = this._findInversion()
    this._cache.inversion = result
    return result
  }

  set inversion(value: number) {
    this._setInversion(value)
  }

  protected _findInversion(rootPitch?: Pitch): number {
    const root = defaultTo(rootPitch, this.root())
    if (isNil(root)) return -1
    const bassPitch = this.bass()
    if (isNil(bassPitch)) return -1
    //
    // 算字母 simpleDirected 距离。generic = ((rootStep - bassStep) mod 7) + 1
    // 同度→1, 三度→3/6, 五度→4/5, 七度→2 等（见 map）。
    const bassStepNum = STEP_TO_DNN_OFFSET[bassPitch.step]
    const rootStepNum = STEP_TO_DNN_OFFSET[root.step]
    const generic = ((rootStepNum - bassStepNum + 7) % 7) + 1
    const map: Record<number, number> = { 1: 0, 6: 1, 4: 2, 2: 3, 7: 4, 5: 5, 3: 6 }
    const inv = map[generic]
    return inv === undefined ? -1 : inv
  }

  /**
   * 设置转位。
   * 通过反复把 bass 上移八度直到达到目标转位（纯几何）。
   */
  protected _setInversion(newInversion: number): void {
    const maxTries = 20
    for (let i = 0; i < maxTries; i++) {
      const currentInv = this._findInversion()
      if (currentInv === newInversion) {
        this.clearCache()
        this._cache.inversion = newInversion
        return
      }
      // 把当前最低音上移一个八度
      this.sortPitches()
      if (this._notes.length === 0) break
      this._notes[0].pitch.octave = this._notes[0].pitch.octave! + 1
      this.sortPitches()
    }
    this.clearCache()
  }

  /**
   * 是否包含某音高。
   */
  hasPitchOf(p: Pitch): boolean {
    return this._notes.some(n => n.pitch.equals(p))
  }

  /**
   * 重复音高删除。
   */
  removeRedundantPitchNames(inPlace = true): this | Pitch[] {
    const unique: string[] = []
    const toDelete: number[] = []
    this._notes.forEach((n, i) => {
      const name = n.pitch.nameWithOctave
      if (unique.includes(name)) {
        toDelete.push(i)
      } else {
        unique.push(name)
      }
    })
    const deleted = toDelete.map(i => this._notes[i].pitch)
    // 从后往前删
    for (let i = toDelete.length - 1; i >= 0; i--) {
      this._notes.splice(toDelete[i], 1)
    }
    return inPlace ? this : deleted
  }

  // ---- volume（重写 NotRest.volume， chord

  override get volume(): Volume {
    if (isDefined(this._volume)) return this._volume
    // 如果有组件 volumes，取平均
    if (this.hasComponentVolumes()) {
      const velocities = this._notes
        .filter(n => n.hasVolumeInformation())
        .map(n => n.volume.velocity)
        .filter((v): v is number => isDefined(v))
      const vol = new Volume({ client: this })
      if (velocities.length > 0) {
        vol.velocity = Math.round(velocities.reduce((a, b) => a + b, 0) / velocities.length)
      }
      this._volume = vol
      return vol
    }
    this._volume = new Volume({ client: this })
    return this._volume
  }

  /** 是否有组件 volumes。 */
  hasComponentVolumes(): boolean {
    return this._notes.every(n => n.hasVolumeInformation())
  }

  /**
   * 设置每个组件的 volume。
   */
  setVolumes(volumes: Array<Volume | number>): void {
    this._volume = undefined
    this._notes.forEach((n, i) => {
      const v = volumes[i % volumes.length]
      if (v instanceof Volume) {
        n.volume = v
      } else if (v < 1) {
        n.volume = new Volume({ velocityScalar: v })
      } else {
        n.volume = new Volume({ velocity: v })
      }
    })
  }

  // ---- repr ----

  protected override _reprInternal(): string {
    if (this.pitches.length === 0) return ''
    return this.pitches.map(p => p.nameWithOctave).join(' ')
  }
}

/**
 * 和弦。
 *
 * 继承 ChordBase，多个 Pitch 的和弦。
 */
export class Chord extends ChordBase {
  static className = 'Chord'
  override readonly isChord = true
  override classSortOrder = 20
  readonly voice: number

  constructor(notes: Array<string | Note | Pitch>, config: I_ChordConfig = {}) {
    super(notes, config)
    this.voice = defaultTo(config.voice, 1)
    // 构造时不排序（保留输入顺序）。
    // 如需排序，用户显式调 sortPitches。导出时也按输入顺序。
  }

  /**
   * 和弦产出多个并列的 `<note>` 元素，返回数组。
   */
  toElements(): ReactElement[] {
    return this.notes.map((n, idx) => {
      const member = new Note(n.pitch, {
        duration: this.duration.quarterLength,
        voice: this.voice,
        chord: idx > 0,
        // 透传声部自身的 tie（makeTies 切分和弦时给每个声部设的 tie start/stop）
        tie: isDefined(n.tie) ? n.tie.type : undefined,
      })
      // 用 Chord 的 Duration 对象替换（保留 cooked type/dots/unlinked
      // chord note 共享同一 Duration）
      member.duration = this.duration
      // Python：和弦的 expressions/articulations 只输出在首音（<notations> 只在第一个 <note>）。
      // 非首音不继承 notations。
      if (idx === 0) {
        member.expressions = this.expressions
        member.articulations = this.articulations
        // 对齐 Python：Chord 是 spanner（Slur/Glissando）的锚点，
        // 首音 member 继承 Chord 的 spannerSites，使 buildNotations 能查到 slur。
        member.spannerSites = this.spannerSites
        // 首音 member 设 _chordRef 指向 Chord，使 isFirst/isLast 能匹配。
        ;(member as unknown as { _chordRef: unknown })._chordRef = this
      }
      // 首音规则：
      // <stem>/<beam> 只输出在和弦第一个 note。
      // 非首音（idx>0）不继承 beams/stemDirection。
      if (idx === 0) {
        member.beams = this.beams
        member.stemDirection = this.stemDirection
      }
      // tuplet start/stop 只在 chord 首音输出。
      // 非首音共享 Duration（含 tuplet.type），但 tuplet 标签不应重复输出。
      // 通过设 noteIndexInChord 让 buildNotations 知道这是非首音。
      ;(member as unknown as { _chordMemberIndex?: number })._chordMemberIndex = idx
      return member.toElement()
    })
  }

  /** 单元素出口。 */
  override toElement(): ReactElement {
    return el('chord-group', undefined, ...this.toElements())
  }

  /**
   * pitch class 列表。
   * 纯查询，非分析。
   */
  get pitchClasses(): number[] {
    return this.pitches.map(p => p.pitchClass)
  }

  /**
   * 转位（简化版， chord
   * 把最低音提高一个八度。属于排列变换，非分析。
   */
  invert(inPlace = false): Chord {
    const newChord = inPlace ? this : new Chord(this.notes.map(n => n.pitch), {
      duration: this.duration.quarterLength,
      voice: this.voice,
    })
    if (newChord.notes.length > 0) {
      const firstNote = newChord._notes[0]
      firstNote.pitch.octave = firstNote.pitch.octave! + 1
      newChord.sortPitches()
    }
    return newChord
  }

  /**
   * 密集排列（简化版， chord
   * 属于排列变换，非分析。
   */
  closedPosition(inPlace = false): Chord {
    const newChord = inPlace ? this : new Chord(this.pitches, {
      duration: this.duration.quarterLength,
      voice: this.voice,
    })
    newChord.sortPitches()
    // 把每个音移到前一个音之上最近的八度
    if (newChord._notes.length > 1) {
      for (let i = 1; i < newChord._notes.length; i++) {
        while (newChord._notes[i].pitch.ps < newChord._notes[i - 1].pitch.ps) {
          newChord._notes[i].pitch.octave = newChord._notes[i].pitch.octave! + 1
        }
      }
    }
    return newChord
  }
}
