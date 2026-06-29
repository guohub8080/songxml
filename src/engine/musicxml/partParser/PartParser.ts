/**
 * PartParser：MusicXML <part> → Part（遍历 <measure>）。
 * 从 toSongXml.ts 提取。
 *
 * 循环依赖说明：PartParser.parse 内 new MeasureParser，而 MusicXmlParser
 * （在 toSongXml.ts）内 new PartParser。两者都是方法内调用（非模块顶层）
 * ES module 按需求值可正常工作。MeasureParser 以值导入，MusicXmlParser 仅类型引用。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import { type I_XmlNode, findChildren } from '../import/xmlUtils'
import { DIVISIONS_PER_QUARTER } from '@engine/common/constants'
import type { OffsetQL } from '@engine/common/numberTools'
import { Part, PartStaff } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { Clef } from '@engine/clef/Clef'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { StaffGroup as StaffGroupClass } from '@engine/layout'
import { SpannerBundle } from '@engine/spanner/Spanners'
import type { Spanner as SpannerType } from '@engine/spanner/Spanner'
import type { SongXmlObject } from '@engine/base'
// MeasureParser 以值导入（parse 内 new）。来自 toSongXml.ts（该文件 re-export MeasureParser）。
import { MeasureParser } from '../toSongXml'
// MusicXmlParser 仅类型引用（parent 字段）。
import type { MusicXmlParser } from '../toSongXml'

export class PartParser {
  static className = 'PartParser'
  mxPart: I_XmlNode
  stream: Part
  /** 父 MusicXmlParser，用于访问 score/songxmlPartObjectsById。 */
  parent: MusicXmlParser | undefined
  /**
   * 解析后是否追加原 Part 到 Score。
   * separateOutPartStaves 后置 false（不再追加原 Part，改追加 PartStaff）。
   */
  appendToScoreAfterParse = true
  /** 跨 part 共享的 spanner 容器（从 MusicXmlParser 透传*/
  spannerBundle: SpannerBundle
  /** 最后的 divisions。 */
  lastDivisions = DIVISIONS_PER_QUARTER
  /** 最后的拍号（用于 activeTimeSignature 传播， context 搜索）。 */
  lastTimeSignature: TimeSignature | undefined
  /** 最后的小节号。 */
  lastMeasureNumber = 0
  /** 最后的小节号后缀。 */
  lastNumberSuffix = ''
  /**
   * 所有 MeasureParser 的 staffReference 汇总（扁平，按 staff number → element 列表）。
   * 供旧 separateOutPartStaves 使用。
   */
  allStaffReferences: Record<number, SongXmlObject[]> = {}
  /**
   * 按 measure 的 staffReference 字典列表。
   * 每个 measure 一个 {staffNumber: elements}，用于 separateOutPartStaves 精确分配。
   */
  staffReferenceList: Array<Record<number, SongXmlObject[]>> = []
  /**
   * 该 Part 的最大 staff 数。
   * > 1 时触发 separateOutPartStaves。
   */
  maxStaves = 1
  /**
   * 最后的谱号（按 staff number 索引
   * 用于多 staff 时的 rest 显示和小节属性继承。
   */
  lastClefs: Record<number, Clef | undefined> = {}
  /** 当前活跃的 attributes 元素。 */
  activeAttributes: I_XmlNode | undefined
  /** 多小节休止待捕获数。 */
  multiMeasureRestsToCapture = 0
  /** 活跃的多小节休止 spanner。 */
  activeMultiMeasureRestSpanner: SpannerType | undefined

  constructor(mxPart: I_XmlNode, stream: Part, spannerBundle: SpannerBundle = new SpannerBundle(), parent?: MusicXmlParser) {
    this.mxPart = mxPart
    this.stream = stream
    this.spannerBundle = spannerBundle
    this.parent = parent
  }

  parse(): void {
    const measures = findChildren(this.mxPart, 'measure')
    for (const mxMeasure of measures) {
      const measureParser = new MeasureParser(mxMeasure, this.spannerBundle)
      // 共享 PartParser 的状态到 MeasureParser
      measureParser.parent = this
      measureParser.divisions = this.lastDivisions
      const measure = measureParser.parse()
      if (isDefined(measure)) {
        // 传播 activeTimeSignature：当前 measure 有 timeSignature → 更新
        // 否则继承上一个）
        if (isDefined(measure.timeSignature)) {
          ;(measure as unknown as { activeTimeSignature: TimeSignature | undefined }).activeTimeSignature = measure.timeSignature
        } else if (isDefined(this.lastTimeSignature)) {
          ;(measure as unknown as { activeTimeSignature: TimeSignature | undefined }).activeTimeSignature = this.lastTimeSignature
        }
        //  PartParser：measure 作为子 Stream 保留在 Part 里
        //（不展平），保持 Score → Part → Measure 结构。
        this.stream.insert(measure.offset, measure as never)
        // 更新 lastMeasureNumber
        this.lastMeasureNumber = measure.number
        this.lastNumberSuffix = defaultTo(measure.numberSuffix, '')
        // 更新 lastDivisions
        this.lastDivisions = measureParser.divisions
        // 更新 lastTimeSignature（用于后续 measure 的 activeTimeSignature 传播）
        if (isDefined(measure.timeSignature)) {
          this.lastTimeSignature = measure.timeSignature
        }
        // 更新 maxStaves
        if (measureParser.staves > this.maxStaves) {
          this.maxStaves = measureParser.staves
        }
        // 汇总该 measure 的 staffReference
        this.staffReferenceList.push(measureParser.staffReference)
      }
    }

    // 解析结束：收尾未配对的 pending。
    // 本轮核心闭环不创建 SpannerAnchor，仅清空 pending。
    this.spannerBundle.popPendingSpannedElementAssignments()

    // 把已配对完成的 spanner 收集进 part Stream。
    for (const sp of this.spannerBundle.getByCompleteStatus(true)) {
      this.stream.insert(0, sp as never)
    }

    // 多 staff：分离为 PartStaff
    if (this.maxStaves > 1) {
      this.separateOutPartStaves()
    }
  }

  /**
   * 将一个 Rest 加入活跃的 MultiMeasureRest spanner
   * 。
   *
   * 每个被捕获的 Rest 添加到 spanner，计数减一
   * 归零时将 spanner 插入 stream。
   */
  applyMultiMeasureRest(r: SongXmlObject): void {
    if (isNil(this.activeMultiMeasureRestSpanner)) return
    this.activeMultiMeasureRestSpanner.addSpannedElements(r)
    this.multiMeasureRestsToCapture -= 1
    if (this.multiMeasureRestsToCapture === 0) {
      this.stream.insert(0, this.activeMultiMeasureRestSpanner as never)
      this.activeMultiMeasureRestSpanner = undefined
    }
  }

  /**
   * 分离多 staff Part 为多个 PartStaff。
   *
   * 当一个 Part 含 >1 个 staff 时，按 staffReferenceList 把每个 measure 的
   * staff-specific 元素分配到 PartStaff。非 staff-specific 元素（如 spanner）
   * 仅放入第一个 staff。
   *
   * @returns 分离后的 PartStaff 列表，或 null（单 staff 时）
   */
  separateOutPartStaves(): SongXmlObject[] | null {
    const uniqueStaffKeys = this._getUniqueStaffKeys()
    if (uniqueStaffKeys.length <= 1) return null

    //
    const STAFF_SPECIFIC = ['Clef', 'Dynamic', 'Expression', 'GeneralNote',
      'KeySignature', 'StaffLayout', 'TempoIndication', 'TimeSignature']
    const sourcePartId = (this.stream as unknown as { id: string }).id
    const partStaves: SongXmlObject[] = []
    // id(元素) → 是否已加入某 staff（首次直接引用，后续 deep clone）
    const appendedIds = new Set<unknown>()
    // 用 element 引用本身作为 id（避免 id(el) 在 JS 中不可用）
    const elId = (e: SongXmlObject): SongXmlObject => e

    for (let staffIndex = 0; staffIndex < uniqueStaffKeys.length; staffIndex++) {
      const staffKey = uniqueStaffKeys[staffIndex]
      const newPartStaff = new PartStaff({
        id: `${sourcePartId}-Staff${staffKey}`,
        name: this.stream.name,
      })

      // 1) 非 staff-specific 元素（如 spanner，但不含 Measure）仅放入第一个 staff
      //
      if (staffIndex === 0) {
        const streamEls = (this.stream as unknown as { _elements: readonly SongXmlObject[] })._elements
        for (const e of streamEls) {
          // Measure 不在此复制（其内容由步骤 2 按 staff 分配）
          if (e.classes.includes('Measure')) continue
          if (!STAFF_SPECIFIC.some(c => e.classes.includes(c))) {
            const clone = e.clone ? e.clone() : e
            ;(newPartStaff as unknown as { insert: (o: OffsetQL, e: SongXmlObject) => void })
              .insert(e.offset, clone as never)
          }
        }
      }

      // 2) 按 measure 分配 staff-specific 元素。
      //    TS 的 measure 顶层元素是 Voice（note 在 Voice 内），不能用 sourceMeasure.elements
      //    改用 staffReferenceList[mi][staffKey] 直接取该 staff 的元素（已按 staff 分好）。
      const sourceMeasures = ((this.stream as unknown as { _elements: readonly SongXmlObject[] })._elements)
        .filter(e => e.classes.includes('Measure'))
      for (let mi = 0; mi < sourceMeasures.length; mi++) {
        const sourceMeasure = sourceMeasures[mi] as unknown as {
          offset: number
          elements: readonly SongXmlObject[]
        }
        // 该 measure 的 staffReference
        const staffRef = defaultTo(this.staffReferenceList[mi], {})
        // 本 staff + NO_STAFF_ASSIGNED(0) 的元素都分到此 PartStaff
        const myElements: SongXmlObject[] = []
        for (const k of Object.keys(staffRef)) {
          const kn = parseInt(k, 10)
          if (kn === 0 || kn === staffKey) {
            myElements.push(...staffRef[kn])
          }
        }
        // 新建/复用 PartStaff 的 measure（按 offset 找或新建）
        const newMeasure = this._getOrCreateMeasure(newPartStaff, sourceMeasure)
        // 复制本 staff 的 staff-specific 元素
        for (const sourceEl of myElements) {
          if (!STAFF_SPECIFIC.some(c => sourceEl.classes.includes(c))) continue
          let targetEl: SongXmlObject
          if (appendedIds.has(elId(sourceEl))) {
            targetEl = sourceEl.clone ? sourceEl.clone() : sourceEl
          } else {
            targetEl = sourceEl
            appendedIds.add(elId(sourceEl))
          }
          ;(newMeasure as unknown as { insert: (o: OffsetQL, e: SongXmlObject) => void })
            .insert(sourceEl.offset, targetEl as never)
        }
      }
      partStaves.push(newPartStaff)
    }

    // 3) 替换 Score 中的原 Part
    const score = this.parent?.score
    if (isDefined(score)) {
      // 加入各 PartStaff（原 Part 尚未 append，故无需 remove）
      for (const ps of partStaves) {
        ;(score as unknown as { insert: (o: number, e: SongXmlObject) => void }).insert(0, ps)
      }
      // 4) 建 StaffGroup（brace）标记这些 PartStaff 为同组。
      //    导出侧 joinPartStaffs 据此 join 回单 Part。
      const sg = new StaffGroupClass(partStaves as unknown as SongXmlObject[])
      ;(sg as unknown as { name?: string }).name = (this.stream as unknown as { name?: string }).name
      ;(sg as unknown as { symbol?: string }).symbol = 'brace'
      ;(score as unknown as { insert: (o: number, e: SongXmlObject) => void }).insert(0, sg as never)
    }
    this.appendToScoreAfterParse = false  //

    return partStaves
  }

  /**
   * 在 PartStaff 中按 offset 取得或新建 measure（简化版， template 后 measure 配对）。
   */
  private _getOrCreateMeasure(partStaff: SongXmlObject, sourceMeasure: { offset: number }): SongXmlObject {
    // 直接访问 _elements（不递归 activeSite），查找已有 measure
    const existing = (partStaff as unknown as { _elements: SongXmlObject[] })._elements
    for (const m of existing) {
      if (m.classes.includes('Measure') && (m as unknown as { offset: number }).offset === sourceMeasure.offset) {
        return m
      }
    }
    // 新建一个空 Measure
    const m = new Measure() as unknown as SongXmlObject
    ;(partStaff as unknown as { insert: (o: number, e: SongXmlObject) => void })
      .insert(sourceMeasure.offset, m)
    return m
  }

  /**
   * 收集所有 measure 的 staffReference 中除 NO_STAFF_ASSIGNED(0) 外的唯一 staff key
   * 。
   */
  private _getUniqueStaffKeys(): number[] {
    const post: number[] = []
    for (const staffReference of this.staffReferenceList) {
      for (const k of Object.keys(staffReference)) {
        const kn = parseInt(k, 10)
        if (kn !== 0 && !post.includes(kn)) post.push(kn)
      }
    }
    post.sort((a, b) => a - b)
    return post
  }
}
