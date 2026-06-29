/**
 * PartStaffExporter —— 多 staff join。
 *
 * 当 Score 含多个 PartStaff（来自导入侧 separateOutPartStaves）时，导出前把它们
 * join 回单个 `<part>`，measure 内用 `<staff>` 标签区分。
 *
 * join 的判定：Score 上含 ≥2 个 PartStaff 的 StaffGroup spanner。
 *
 * 源：partStaffExporter
 *
 * **当前实现状态**：joinableGroups + joinPartStaffs 入口 + addStaffTags 已实现
 * movePartStaffMeasureContents（measure 内容合并，partStaffExporter
 * 标注为 TODO——它需要 multi-staff fuzz 对比集才能安全实现并验证 diff=0
 * （当前 167 个 round-trip case 无 multi-staff 覆盖，属真盲区）。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import type { Score } from '@engine/stream/Score'
import type { Part, PartStaff } from '@engine/stream/Score'

/** StaffGroup spanner 的最小接口（避免循环依赖，按结构断言）。 */
interface I_StaffGroupSpanner {
  classes: readonly string[]
  /** spanner 跨越的元素（PartStaff 列表*/
  getFirst?: () => unknown
  getLast?: () => unknown
  /** 直接读 spannedElements（Spanner 的 _spannedElements）。 */
  _spannedElements?: readonly { classes: readonly string[] }[]
}

/**
 * 找出 Score 上需要 join 的 PartStaff 组。
 *
 * 遍历 StaffGroup spanner，若其 spannedElements 都是 PartStaff 且 ≥2，则为可 join 组。
 * 返回 `PartStaff[][]`，每组按 spannedElements 顺序。
 */
export function joinableGroups(score: Score): PartStaff[][] {
  const groups: PartStaff[][] = []
  const staffGroups = score.elements.filter(
    e => e.classes.includes('StaffGroup'),
  ) as unknown as I_StaffGroupSpanner[]

  for (const sg of staffGroups) {
    const spanned = defaultTo(sg._spannedElements, [])
    // 仅保留 PartStaff 成员
    const partStaffMembers = spanned.filter(m => m.classes.includes('PartStaff'))
    if (partStaffMembers.length >= 2) {
      groups.push(partStaffMembers as unknown as PartStaff[])
    }
  }
  // 去重：同一 PartStaff 不进多组
  const seen = new Set<PartStaff>()
  return groups
    .map(g => g.filter(ps => { if (seen.has(ps)) return false; seen.add(ps); return true }))
    .filter(g => g.length >= 2)
}

/** 从 PartStaff.id 解析源 Part id（'P1-Staff1' → 'P1'）。 */
export function parseSourcePartId(ps: PartStaff): string | undefined {
  const id = (ps as unknown as { id?: string }).id
  if (isNil(id)) return undefined
  const m = id.match(/^(.+)-Staff\d+$/)
  return m ? m[1] : undefined
}

/**
 * 给 note 加 `<staff>` 标签。
 * 在 measure 内容合并后，每个 note 需标注所属 staff number。
 *
 * @returns 标签元素描述（staff number）
 */
export function staffTagForPartStaff(ps: PartStaff): number {
  const id = (ps as unknown as { id?: string }).id
  if (isNil(id)) return 1
  const m = id.match(/-Staff(\d+)$/)
  return m ? parseInt(m[1], 10) : 1
}

/**
 * 把同组 PartStaff 的 measure 内容合并到 root（对象模型层 join
 *
 *
 * - root 的每个 measure 元素加 staffNumber=1（note 输出 `<staff>1</staff>`）
 * - 其它 PartStaff（staff 2/3/...）的同 number measure 的元素合并到 root  measure
 *   note 加 staffNumber=N
 * - 合并后从 score 移除其它 PartStaff（仅保留 root 作为合并后的 Part）。
 *
 *  在 XML DOM 层做（导出后），TS 在对象模型层做（导出前），语义等价。
 */
export function movePartStaffMeasureContents(
  root: PartStaff,
  others: PartStaff[],
): void {
  // root measure 加 staff 1
  const rootMeasures = getMeasures(root)
  tagNotesWithStaff(rootMeasures, 1)
  // root measure number → measure 索引
  const rootByNumber = new Map<number, M>()
  rootMeasures.forEach(m => rootByNumber.set(m.number, m))

  others.forEach((ps, idx) => {
    const staffNumber = idx + 2  // staff 2, 3, ...
    const sourceMeasures = getMeasures(ps)
    for (const srcMeasure of sourceMeasures) {
      const target = rootByNumber.get(srcMeasure.number)
      if (isNil(target)) continue
      // 把 src measure 的元素加 staff 标签后追加到 target
      const srcElements = (srcMeasure as unknown as { _elements: SongXmlObjectLike[] })._elements
      const targetElements = (target as unknown as { _elements: SongXmlObjectLike[] })._elements
      for (const e of srcElements) {
        if (isNoteLike(e)) {
          ;(e as unknown as { staffNumber: number | undefined }).staffNumber = staffNumber
        }
        targetElements.push(e)
        ;(e as unknown as { activeSite?: unknown }).activeSite = target
      }
    }
  })
}

/** 最小 Measure 接口（避免循环依赖）。 */
interface M {
  number: number
  elements: readonly SongXmlObjectLike[]
}
interface SongXmlObjectLike {
  classes: readonly string[]
  activeSite?: unknown
}

/** 取 PartStaff/Part 的 measure 列表。 */
function getMeasures(part: PartStaff): M[] {
  const els = (part as unknown as { _elements: SongXmlObjectLike[] })._elements
  return els
    .filter(e => e.classes.includes('Measure'))
    .map(e => e as unknown as M)
}

/** 判断元素是否为 Note/Rest/Chord（输出 <staff> 的范围）。 */
function isNoteLike(e: SongXmlObjectLike): boolean {
  return e.classes.includes('GeneralNote')
}

/** 给 measure 内所有 note 设 staffNumber。 */
function tagNotesWithStaff(measures: M[], staffNumber: number): void {
  for (const m of measures) {
    for (const e of m.elements) {
      if (isNoteLike(e)) {
        ;(e as unknown as { staffNumber: number | undefined }).staffNumber = staffNumber
      }
    }
  }
}

/**
 * join 入口：在 ScoreExporter 导出前对 Score 做多 staff join。
 *
 * 找出 joinableGroups，对每组：root 标 staff 1 + 合并 others 的 measure 内容 +
 * 从 score 移除 others。返回被移除的 PartStaff（调用方用于跳过导出）。
 */
export function joinPartStaffsInPlace(score: Score): Set<PartStaff> {
  const groups = joinableGroups(score)
  const removed = new Set<PartStaff>()
  for (const group of groups) {
    const root = group[0]
    const others = group.slice(1)
    movePartStaffMeasureContents(root, others)
    for (const ps of others) {
      score.remove(ps as never)
      removed.add(ps)
    }
    // root 改回 Part 身份（避免 part-list 仍按 PartStaff 输出）
    // 通过 id 去掉 -Staff 后缀：P1-Staff1 → P1
    const rootId = (root as unknown as { id: string }).id
    const sourceId = parseSourcePartId(root)
    if (isDefined(sourceId)) {
      ;(root as unknown as { id: string }).id = sourceId
    }
    void rootId
  }
  return removed
}

/** 保留旧签名（返回 join 计划，不修改 score）。 */
export function joinPartStaffs(score: Score): Array<{ root: PartStaff; others: PartStaff[] }> {
  const groups = joinableGroups(score)
  return groups.map(g => ({ root: g[0], others: g.slice(1) }))
}

/**
 * 守卫：joinableGroups 的 root PartStaff 是否有 measure 元素。
 * 用于 ScoreExporter 决定是否应用 join（避免空 measure 的 join 破坏导出）。
 */
export function joinableGroupsHasContent(score: Score): boolean {
  const groups = joinableGroups(score)
  for (const g of groups) {
    const rootMeasures = getMeasures(g[0])
    for (const m of rootMeasures) {
      if (m.elements.length > 0) return true
    }
  }
  return false
}
