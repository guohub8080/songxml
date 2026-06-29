/**
 * 自动连杠（beam）分配。
 *
 * 调用 TimeSignature.getBeams（MeterSequence 分层算法）为每个小节内的音符分配 beam。
 *
 * 算法步骤（在 TimeSignature.getBeams 内部）：
 * 1. naiveBeams：按 archetype span 分配 start/stop，非可连杠 → null。
 * 2. removeSandwichedUnbeamables：被 null 包围的可连杠音符清空。
 * 3. fixBeamsOneElementDepth：逐层赋 start/stop/continue/partial。
 * 4. sanitizePartialBeams：仅含 partial 的清空。
 * 5. mergeConnectingPartialBeams：partial-right 后接 partial-left 合并成 start/stop。
 *
 * @param measures 小节数组
 * @param ts 首小节拍号（回退用）；每个 measure 用自己的活跃拍号
 */

import { Measure } from '@engine/stream/measure'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { Fraction } from '@engine/common/Fraction'
import { fracGreater, fracLess, opFrac } from '@engine/common/numberTools'
import type { OffsetQL } from '@engine/common/numberTools'
import type { SongXmlObject } from '@engine/base'
import { SongXmlDebug } from '@engine/debug'
import defaultTo from 'lodash/defaultTo'

export function makeBeams(measures: Measure[], ts: TimeSignature): void {
  /** 时值类型 → beam 层数（eighth=1 …）；非可连杠 → 0。 */
  const levelForDurType = (durType: string): number => {
    switch (durType) {
      case 'eighth': return 1
      case '16th': return 2
      case '32nd': return 3
      case '64th': return 4
      case '128th': return 5
      case '256th': return 6
      default: return 0
    }
  }

  for (const m of measures) {
    // 取活跃拍号（支持 mid_ts 变更）；回退到传入的首小节拍号。
    const mTs = defaultTo((m as unknown as { activeTimeSignature?: TimeSignature }).activeTimeSignature, ts)
    const els = [...m.elements].sort((a, b) => fracLess(a.offset, b.offset) ? -1 : fracGreater(a.offset, b.offset) ? 1 : 0)
    if (els.length === 0) continue

    interface BeamItem {
      el: SongXmlObject
      durType: string
      offset: OffsetQL
      ql: OffsetQL
      beamable: boolean
    }
    const items: BeamItem[] = []
    for (const e of els) {
      const gn = e as unknown as {
        isRest?: boolean
        isNote?: boolean
        isChord?: boolean
        duration?: { type: string }
        quarterLength: number
      }
      if (gn.isRest === undefined && gn.isNote === undefined && gn.isChord === undefined) {
        continue
      }
      const durType = defaultTo(gn.duration?.type, 'quarter')
      const beamable = !gn.isRest && levelForDurType(durType) > 0
      items.push({ el: e, durType, offset: e.offset, ql: e.quarterLength, beamable })
    }
    if (items.length <= 1) continue

    const beamSrc = items.map(it => ({
      offset: Number(it.offset),
      quarterLength: it.ql,
      durType: it.durType,
      beamable: it.beamable,
    }))

    // measureStartOffset：弱起 / 未填满小节的处理
    const mAny = m as unknown as { paddingLeft?: number; highestTime?: number }
    const barQL = mTs.measureQuarterLength.toNumber()
    let measureStartOffset = 0
    const paddingLeft = defaultTo(mAny.paddingLeft, 0)
    if (paddingLeft !== 0) {
      measureStartOffset = paddingLeft
    } else {
      const ht = defaultTo(mAny.highestTime, 0)
      if (ht < barQL) {
        const diff = opFrac(barQL - ht)
        measureStartOffset = diff instanceof Fraction ? diff.toNumber() : diff
      }
    }
    const isCompleteMeasure = defaultTo(mAny.highestTime, 0) >= barQL
    const beamsList = mTs.getBeams(beamSrc, measureStartOffset, isCompleteMeasure)

    SongXmlDebug('makeBeams', `M${m.number} items=${items.length} start=${measureStartOffset} complete=${isCompleteMeasure}`)
    for (let i = 0; i < items.length; i++) {
      SongXmlDebug('makeBeams', `  [${i}] beamable=${items[i].beamable} type=${items[i].durType} off=${items[i].offset} ql=${items[i].ql} beams=${beamsList[i] ? JSON.stringify((beamsList[i] as unknown as { beamsList: Array<{ number: number; type: string }> }).beamsList) : 'null'}`)
    }

    for (let i = 0; i < items.length; i++) {
      const beamsObj = beamsList[i]
      const target = items[i].el as unknown as { beams: unknown[] }
      target.beams = beamsObj ? (beamsObj as unknown as { beamsList: unknown[] }).beamsList : []
    }
  }
}
