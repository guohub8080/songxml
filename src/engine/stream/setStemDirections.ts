/**
 * 为有 beam 的音符设置 stem 方向。
 *
 * 规则（简化版，参考 Clef.getStemDirectionForPitches）：
 * - 音符平均音高 > 谱号中线 → stem down
 * - 音符平均音高 <= 谱号中线 → stem up
 * - 只对有 beam（beams.length > 0）的音符设 stemDirection
 */

import isDefined from '@engine/common/isDefined'
import { fracLess, fracGreater, fracLessOrEqual } from '@engine/common/numberTools'
import type { OffsetQL } from '@engine/common/numberTools'
import { Measure } from '@engine/stream/measure'
import { Clef } from '@engine/clef/Clef'
import type { SongXmlObject } from '@engine/base'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

/**
 * 谱号 → midLine DNN（= clef.lowestLine + 4）。
 * DNN = octave*7 + stepIndex(C=1..B=7)，不含临时记号。
 */
function clefToMidLineDnn(clef: { sign?: string; line?: number } | undefined | null): number {
  if (isNil(clef)) return 35 // 默认 TrebleClef B4=35
  const sign = clef.sign
  const line = defaultTo(clef.line, 2)
  // lowestLine：F4=19(Bass), C3=25(Alto), C4=23(Tenor), G2=31(Treble)
  // midLine = lowestLine + 4
  if (sign === 'F') return 23 // BassClef
  if (sign === 'C') return line === 3 ? 29 : 27 // Alto(C3)=29, Tenor(C4)=27
  return 35 // Treble G2
}

export function setStemDirectionsForBeamedNotes(measures: Measure[]): void {
  for (const m of measures) {
    // 用 activeClef 作为小节起始谱号（所有 measure 都有）。
    const initialClef = defaultTo(
      (m as unknown as { activeClef?: { sign?: string; line?: number } }).activeClef,
      (m as unknown as { clef?: { sign?: string; line?: number } }).clef,
    )

    // iterateBeamGroups：只遍历 notes（跳过 direction/clef 等），
    // 用 beam type=1 的 start/stop 判定组边界。
    const elements = [...m.elements].sort((a, b) => fracLess(a.offset, b.offset) ? -1 : fracGreater(a.offset, b.offset) ? 1 : 0)

    // 收集本 measure 内 mid-measure clef（按 offset 排序），用于 beam 组首个音符
    // 的 getContextByClass(Clef)（AT_OR_BEFORE）：返回 offset <= 音符 offset 的最近 clef。
    const midMeasureClefs: Array<{ offset: OffsetQL; clef: { sign?: string; line?: number } }> = []
    for (const e of elements) {
      if (e instanceof Clef) {
        midMeasureClefs.push({ offset: e.offset, clef: e as unknown as { sign?: string; line?: number } })
      }
    }
    // 在 offset 处查询活跃谱号：AT_OR_BEFORE 语义
    const clefAtOrBefore = (offset: OffsetQL): { sign?: string; line?: number } | undefined => {
      let result: { sign?: string; line?: number } | undefined = initialClef
      for (const mc of midMeasureClefs) {
        if (fracLessOrEqual(mc.offset, offset)) {
          result = mc.clef
        } else {
          break
        }
      }
      return result
    }

    let beamGroup: SongXmlObject[] = []
    let inBeamGroup = false

    const flushGroup = () => {
      if (beamGroup.length === 0) return
      // setStemDirectionOneGroup：收集 pitchList（chord 展开为多 pitch）
      const pitchList: Array<{ diatonicNoteNum: number }> = []
      for (const n of beamGroup) {
        const nAny = n as unknown as {
          pitches?: Array<{ diatonicNoteNum: number }>
          pitch?: { diatonicNoteNum: number }
        }
        if (isDefined(nAny.pitches)) {
          pitchList.push(...nAny.pitches.map(p => ({ diatonicNoteNum: p.diatonicNoteNum })))
        } else if (isDefined(nAny.pitch)) {
          pitchList.push({ diatonicNoteNum: nAny.pitch.diatonicNoteNum })
        }
      }
      if (pitchList.length === 0) { beamGroup = []; return }
      // firstLastOnly=True：只取首尾 pitch
      const relevant = pitchList.length > 1
        ? [pitchList[0], pitchList[pitchList.length - 1]]
        : pitchList
      // midLine 取 beam 组首个元素位置的活跃谱号（group[0].getContextByClass 语义）。
      // 注意：假设 beam 组内谱号不变，且 getContextByClass 用 AT_OR_BEFORE，
      // 即取首个音符 offset 处或之前的最近 clef。
      const firstOffset = beamGroup[0].offset
      const groupClef = clefAtOrBefore(firstOffset)
      const midLineDnn = clefToMidLineDnn(groupClef)
      // differenceSum = Σ(dnn - midLine)
      let differenceSum = 0
      for (const p of relevant) {
        differenceSum += p.diatonicNoteNum - midLineDnn
      }
      const direction = differenceSum >= 0 ? 'down' : 'up'
      // setStemDirectionOneGroup：
      // 检查组内是否有一致的 stem direction（全 up 或全 down，无 unspecified）
      const stemDirs = new Set<string>()
      for (const n of beamGroup) {
        const sd = (n as unknown as { stemDirection?: string }).stemDirection
        if (sd === 'up' || sd === 'down' || sd === 'unspecified') stemDirs.add(sd)
      }
      const hasUnspecified = stemDirs.has('unspecified')
      const hasConsistent = !hasUnspecified && stemDirs.size < 2
      // hasConsistent=True 且非 override → 保留已有 stem direction
      // hasConsistent=False（含 unspecified 或混合）→ 覆盖所有
      for (const n of beamGroup) {
        const noteAny = n as unknown as { stemDirection?: string }
        const noteDir = noteAny.stemDirection
        if (noteDir === 'unspecified') {
          noteAny.stemDirection = direction
        } else if ((noteDir === 'up' || noteDir === 'down') && !hasConsistent) {
          noteAny.stemDirection = direction
        } else if (isNil(noteDir)) {
          noteAny.stemDirection = direction
        }
      }
      beamGroup = []
    }

    for (const e of elements) {
      // clef 不打断 beam 组（iterateBeamGroups 只按 beam start/stop 分组）
      if (e instanceof Clef) {
        continue
      }
      // 只处理 Note/Chord
      if (!e.classes.includes('Note') && !e.classes.includes('Chord')) {
        continue
      }
      // chord 成员（_chordMemberIndex > 0）跳过
      const cmi = (e as unknown as { _chordMemberIndex?: number })._chordMemberIndex
      if (isDefined(cmi) && cmi > 0) continue

      const beamsObj = (e as unknown as { beams?: Array<{ number?: number; type?: string }> }).beams
      const beam1Type = Array.isArray(beamsObj)
        ? defaultTo(beamsObj.find(b => b.number === 1)?.type, null)
        : null

      if (beam1Type === 'start') {
        inBeamGroup = true
      }
      if (inBeamGroup) {
        beamGroup.push(e)
      }
      if (beam1Type === 'stop') {
        flushGroup()
        inBeamGroup = false
      }
    }
    // 兜底：未闭合的 beam 组
    flushGroup()
  }
}
