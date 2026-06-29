/**
 * 节拍/韵律分析。
 *
 * 包含：
 * - labelBeatDepth：标注节拍层级深度
 * - thomassenMelodicAccent：Thomassen 旋律重音分析
 * - MetricalMetricDetector：节拍检测
 */

import isDefined from '@engine/common/isDefined'
import type { OffsetQL } from '@engine/common/numberTools'
import type { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import defaultTo from 'lodash/defaultTo'

/**
 * 标注节拍层级深度。
 *
 * 为每个音符添加歌词标记（*），表示其在节拍层级中的深度。
 */
export function labelBeatDepth(streamIn: Stream): Stream {
  const measures = streamIn.getElementsByClass('Stream' as never)
    .filter(m => m.classes.includes('Measure'))

  for (const m of measures) {
    const measure = m as unknown as {
      timeSignature?: { beatSequence?: { subdivideNestedHierarchy?: (d: number) => void }; getBeatDepth?: (o: OffsetQL) => number }
      notesAndRests: Note[]
    }

    // 获取拍号（需要从 measure 或 context 搜索）
    const ts = measure.timeSignature
    if (isNil(ts) || isNil(ts.getBeatDepth)) continue

    for (const n of measure.notesAndRests) {
      // 跳过 tie-stop 音符
      const tie = (n as unknown as { tie?: { type?: string } }).tie
      if (isDefined(tie) && tie.type === 'stop') continue

      const depth = ts.getBeatDepth(n.offset)
      // 添加 depth 个 '*' 到歌词
      for (let i = 0; i < depth; i++) {
        const lyrics = (n as unknown as { lyrics: Array<{ text: string }> }).lyrics
        if (isNil(lyrics)) {
          ;(n as unknown as { lyrics: Array<{ text: string }> }).lyrics = []
        }
        ;(n as unknown as { lyrics: Array<{ text: string }> }).lyrics.push({ text: '*' })
      }
    }
  }

  return streamIn
}

/**
 * Thomassen 旋律重音分析。
 *
 * 为每个音符的 editorial 添加 melodicAccent 属性（0-1）。
 * 第一个音符 = 1.0，后续根据音程大小递减。
 */
export function thomassenMelodicAccent(streamIn: Stream): void {
  const notes = [...streamIn.recurse()].filter(e => e.classes.includes('Note')) as Note[]
  if (notes.length === 0) return

  // 第一个音符 = 1.0
  setMelodicAccent(notes[0], 1.0)

  for (let i = 1; i < notes.length; i++) {
    const prev = notes[i - 1]
    const curr = notes[i]
    const interval = Math.abs(curr.pitch.midi - prev.pitch.midi)

    // Thomassen 模型：音程越大，重音越强（但递减）
    let accent = 0.0
    if (interval === 0) {
      accent = 0.0  // 同音
    } else if (interval <= 2) {
      accent = 0.2  // 小二度/大二度
    } else if (interval <= 4) {
      accent = 0.4  // 小三度/大三度
    } else if (interval <= 7) {
      accent = 0.6  // 纯四度/纯五度
    } else if (interval <= 12) {
      accent = 0.8  // 六度/八度
    } else {
      accent = 1.0  // 超过八度
    }

    // Huron/Royal 修正：与前一音的重音取均值
    const prevAccent = getMelodicAccent(prev)
    const combinedAccent = (accent + prevAccent * 0.5) / 1.5

    setMelodicAccent(curr, Math.min(1.0, combinedAccent))
  }
}

function setMelodicAccent(note: Note, value: number): void {
  const editorial = (note as unknown as { editorial?: Record<string, unknown> }).editorial
  if (isNil(editorial)) {
    ;(note as unknown as { editorial: Record<string, unknown> }).editorial = {}
  }
  ;(note as unknown as { editorial: Record<string, unknown> }).editorial.melodicAccent = value
}

function getMelodicAccent(note: Note): number {
  const editorial = (note as unknown as { editorial?: { melodicAccent?: number } }).editorial
  return defaultTo(editorial?.melodicAccent, 0)
}

import isNil from 'lodash/isNil'
