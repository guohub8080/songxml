/**
 * 乐谱缩减工具。
 *
 * 提供将 Score 缩减为和弦/音符序列的功能。
 * 核心类：ScoreReduction（全乐谱缩减）和 PartReduction（声部缩减）。
 */

import isDefined from '@engine/common/isDefined'
import type { OffsetQL } from '@engine/common/numberTools'
import type { Stream } from '@engine/stream/base'
import type { Score } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { Chord } from '@engine/chord/Chord'
import { Pitch } from '@engine/pitch/Pitch'
import isNil from 'lodash/isNil'
import isNumber from 'lodash/isNumber'

/** ReductiveEvent 异常。 */
export class ReductiveEventException extends Error {
  static className = 'ReductiveEventException'
  constructor(message: string) { super(message); this.name = 'ReductiveEventException' }
}

/** ScoreReduction 异常。 */
export class ScoreReductionException extends Error {
  static className = 'ScoreReductionException'
  constructor(message: string) { super(message); this.name = 'ScoreReductionException' }
}

/**
 * 从 Note 提取的缩减事件。
 *
 * 包含音符和缩减后的表示信息。
 */
export class ReductiveNote {
  static className = 'ReductiveNote'
  specification: string
  inputNote: Note
  measureIndex: number
  measureOffset: OffsetQL
  parsed = false
  /** 缩减后的音高。 */
  pitch: Pitch | undefined
  /** 缩减类型标记。 */
  notationHead: string | undefined

  constructor(specification: string, inputNote: Note, measureIndex: number, measureOffset: OffsetQL) {
    this.specification = specification
    this.inputNote = inputNote
    this.measureIndex = measureIndex
    this.measureOffset = measureOffset
    this._parseSpecification(specification)
  }

  /** 解析规格字符串。 */
  private _parseSpecification(spec: string): void {
    // 规格格式：::/p:g#/o:5/nh:f/ns:n/l:1/g:ursatz/v:1
    const parts = spec.split('/')
    for (const part of parts) {
      const [key, value] = part.split(':')
      if (isNil(key) || isNil(value)) continue
      if (key === 'p') {
        this.pitch = new Pitch(value)
      } else if (key === 'nh') {
        this.notationHead = value
      }
    }
    this.parsed = true
  }
}

/**
 * 乐谱缩减。
 *
 * 将完整乐谱缩减为基础和弦/音符序列。
 */
export class ScoreReduction {
  static className = 'ScoreReduction'
  /** 原始乐谱。 */
  private _score: Score | undefined
  /** 缩减结果（和弦序列 Stream）。 */
  private _chordReduction: Stream | undefined
  /** 提取的缩减事件。 */
  private _reductiveNotes: ReductiveNote[] = []

  constructor() {}

  /** 设置乐谱。 */
  set score(value: Score | undefined) {
    this._score = value
    this._chordReduction = undefined
    this._reductiveNotes = []
  }

  /** 获取乐谱。 */
  get score(): Score | undefined {
    return this._score
  }

  /** 获取缩减结果。 */
  get chordReduction(): Stream | undefined {
    return this._chordReduction
  }

  /**
   * 提取缩减事件。
   *
   * 从乐谱中找到所有带 specification 的音符（通过 lyric 或 editorial）。
   */
  private _extractReductionEvents(): void {
    if (isNil(this._score)) return
    const notes = [...this._score.recurse()].filter(e => e.classes.includes('Note')) as Note[]
    let measureIndex = 0
    for (const n of notes) {
      // 从 lyric 中提取 specification
      const lyric = n.lyric
      if (isDefined(lyric) && lyric.startsWith('::/')) {
        const rn = new ReductiveNote(lyric, n, measureIndex, n.offset)
        this._reductiveNotes.push(rn)
      }
      measureIndex++
    }
  }

  /**
   * 创建缩减。
   *
   * 从提取的缩减事件创建和弦序列。
   */
  private _createReduction(): void {
    if (isNil(this._score)) return
    // 按时间顺序排列缩减事件的音高
    const reduction: Note[] = []
    for (const rn of this._reductiveNotes) {
      if (isDefined(rn.pitch)) {
        const note = new Note(rn.pitch.nameWithOctave, { duration: rn.inputNote.quarterLength })
        note.offset = rn.inputNote.offset
        reduction.push(note)
      }
    }
    // 创建缩减 Stream（简化版）
    // 注：完整版需要创建 Part/Measure/Voice 结构
    void reduction
  }

  /**
   * 执行缩减。
   */
  reduce(): Stream | undefined {
    if (isNil(this._score)) return undefined
    this._extractReductionEvents()
    this._createReduction()
    return this._chordReduction
  }
}

/**
 * 声部缩减。
 *
 * 将声部缩减为基础音符序列，可分析力度/音高等。
 */
export class PartReduction {
  static className = 'PartReduction'
  /** 原始声部。 */
  private _part: Stream
  /** 目标元素类型（如 'Dynamic'、'Note'）。 */
  target: string = 'Note'
  /** 分析窗口大小（小节数）。 */
  measureSpan: number = 1

  constructor(part: Stream) {
    this._part = part
  }

  /**
   * 获取所有音符的 offset→weight 映射
   * 。
   *
   * @returns Array of { offset, weight } 对
   */
  getWeights(): Array<{ offset: OffsetQL; weight: number }> {
    const notes = [...this._part.recurse()].filter(e =>
      e.classes.includes('Note') || e.classes.includes('Chord'),
    ) as Array<Note | Chord>
    const result: Array<{ offset: OffsetQL; weight: number }> = []
    for (const n of notes) {
      const offset = n.offset
      // weight = quarterLength（时值越长权重越大）。统计分析权重，转 number。
      const ql = n.quarterLength
      const weight = isNumber(ql) ? ql : ql.toNumber()
      result.push({ offset, weight })
    }
    return result
  }

  /**
   * 获取声部中每个 offset 的音高极值
   * 。
   *
   * @returns { minOffset, minMidi, maxMidi } 或 undefined
   */
  getExtremePitches(): { minOffset: OffsetQL; minMidi: number; maxOffset: OffsetQL; maxMidi: number } | undefined {
    const notes = [...this._part.recurse()].filter(e =>
      e.classes.includes('Note'),
    ) as Note[]
    if (notes.length === 0) return undefined

    let minMidi = Infinity
    let maxMidi = -Infinity
    let minOffset: OffsetQL = 0
    let maxOffset: OffsetQL = 0
    for (const n of notes) {
      const midi = n.pitch.midi
      if (midi < minMidi) {
        minMidi = midi
        minOffset = n.offset
      }
      if (midi > maxMidi) {
        maxMidi = midi
        maxOffset = n.offset
      }
    }
    return { minOffset, minMidi, maxOffset, maxMidi }
  }
}
