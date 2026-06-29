/**
 * xmlToDuration + xmlToTuplets：把 MusicXML `<note>` 的时值翻译成 Duration。
 * 从 MeasureParser 提取（music12 风格：this 参数化）。
 *
 * 依赖实例状态：parser.divisions、parser.activeTuplets。
 */
import isDefined from '@engine/common/isDefined'
import { fracEqual } from '@engine/common/numberTools'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import { type I_XmlNode, findChild, findChildren, findText, getAttr } from '../../import/xmlUtils'
import { musicXMLTypeToType } from '../../import/importHelpers'
import { Duration, durationTupleFromTypeDots, Tuplet } from '@engine/duration/Duration'
import { Fraction } from '@engine/common/Fraction'

/** MeasureParser 上本模块用到的字段子集。 */
interface DurationParserLike {
  divisions: number
  activeTuplets: (Tuplet | undefined)[]
}

/**
 * 解析连音。
 *
 * 基于 <time-modification> 和 <notations><tuplet> 创建 Tuplet 列表。
 * 支持嵌套连音（activeTuplets 跟踪）、bracket/show-number/show-type/line-shape 属性。
 *
 * @param parser MeasureParser 实例（用 divisions/activeTuplets）
 * @param mxNote <note> 元素
 * @param typeText note 的 <type> 文本（如 'eighth'）
 * @param dots note 的 dot 数
 * @returns Tuplet 列表（可能含嵌套）
 */
export function xmlToTuplets(parser: DurationParserLike, mxNote: I_XmlNode, typeText: string, dots: number): Tuplet[] {
  const mxTimeModification = findChild(mxNote, 'time-modification')
  if (isNil(mxTimeModification)) return []

  // 从 time-modification 创建基础 tuplet
  const actualStr = findText(mxTimeModification, 'actual-notes')
  const normalStr = findText(mxTimeModification, 'normal-notes')
  if (isNil(actualStr) || isNil(normalStr)) return []
  const actualNotes = parseInt(actualStr, 10)
  const normalNotes = parseInt(normalStr, 10)
  if (actualNotes <= 0 || normalNotes <= 0 || actualNotes === normalNotes) return []

  const tup = new Tuplet(actualNotes, normalNotes)

  // normal-type/normal-dot
  const mxNormalType = findText(mxTimeModification, 'normal-type')
  const musicXMLNormalType = isDefined(mxNormalType) ? mxNormalType : typeText
  const numNormalDots = findChildren(mxTimeModification, 'normal-dot').length
  // 始终设 durationNormal（即使无 normal-dot），：
  // totalTupletLength 需要 durationNormal 推导正确值（如 3:2/quarter → 2.0 而非默认 1.0）
  tup.durationNormal = durationTupleFromTypeDots(defaultTo(musicXMLNormalType, 'eighth'), numNormalDots)

  const mxNotations = findChild(mxNote, 'notations')
  if (isNil(mxNotations)) {
    // 无 notations → 记录到 activeTuplets[0]
    parser.activeTuplets[0] = tup
  }

  const returnTuplets: (Tuplet | undefined)[] = new Array(8).fill(undefined)
  const removeFromActive = new Set<number>()
  const tupletsToStop = new Set<number>()

  if (isDefined(mxNotations)) {
    const mxTuplets = findChildren(mxNotations, 'tuplet')
    for (const mxTuplet of mxTuplets) {
      const thisTupletType = defaultTo(getAttr(mxTuplet, 'type'), '')
      const tupletNumberStr = getAttr(mxTuplet, 'number')
      const tupletIndex = isDefined(tupletNumberStr) ? parseInt(tupletNumberStr, 10) : 1

      if (thisTupletType === 'stop') {
        //
        if (isDefined(parser.activeTuplets[tupletIndex])) {
          const activeT = parser.activeTuplets[tupletIndex]!
          if (returnTuplets.includes(activeT)) {
            activeT.type = 'startStop'
          }
          removeFromActive.add(tupletIndex)
          tupletsToStop.add(tupletIndex)
        }
        continue
      }

      // tuplet-actual/tuplet-normal 完整解析
      const mxTupletActual = findChild(mxTuplet, 'tuplet-actual')
      const mxTupletNormal = findChild(mxTuplet, 'tuplet-normal')
      let newTup: Tuplet
      if (isNil(mxTupletActual) || isNil(mxTupletNormal)) {
        // 无 tuplet-actual/normal → 从 time-modification 深拷贝
        newTup = new Tuplet(actualNotes, normalNotes)
        // 设 durationNormal（与 tup 一致，）
        newTup.durationNormal = durationTupleFromTypeDots(defaultTo(musicXMLNormalType, 'eighth'), numNormalDots)
      } else {
        const actualNum = parseInt(defaultTo(findText(mxTupletActual, 'tuplet-number'), '0'), 10)
        const normalNum = parseInt(defaultTo(findText(mxTupletNormal, 'tuplet-number'), '0'), 10)
        newTup = new Tuplet(
          actualNum > 0 ? actualNum : actualNotes,
          normalNum > 0 ? normalNum : normalNotes,
        )
        // tuplet-type/tuplet-dot → durationActual/durationNormal
        const mxActualType = findText(mxTupletActual, 'tuplet-type')
        if (isDefined(mxActualType)) {
          const actualDots = findChildren(mxTupletActual, 'tuplet-dot').length
          newTup.durationActual = durationTupleFromTypeDots(mxActualType, actualDots)
        }
        const mxNormalType = findText(mxTupletNormal, 'tuplet-type')
        if (isDefined(mxNormalType)) {
          const normalDots = findChildren(mxTupletNormal, 'tuplet-dot').length
          newTup.durationNormal = durationTupleFromTypeDots(mxNormalType, normalDots)
        } else {
          // 无 tuplet-normal/type 时用 note 的 type（与无 tuplet-actual 分支一致）
          newTup.durationNormal = durationTupleFromTypeDots(defaultTo(musicXMLNormalType, 'eighth'), numNormalDots)
        }
      }

      // type
      newTup.type = thisTupletType as 'start' | 'stop' | 'startStop'

      // bracket
      const bracketMaybe = getAttr(mxTuplet, 'bracket')
      if (isDefined(bracketMaybe)) {
        ;(newTup as unknown as { bracket: boolean | string }).bracket = bracketMaybe === 'yes'
      }

      // show-number
      const showNumber = getAttr(mxTuplet, 'show-number')
      if (showNumber === 'none') {
        ;(newTup as unknown as { tupletActualShow: unknown }).tupletActualShow = null
        if (isNil(bracketMaybe)) {
          ;(newTup as unknown as { bracket: boolean }).bracket = false
        }
      } else if (showNumber === 'both') {
        ;(newTup as unknown as { tupletNormalShow: string }).tupletNormalShow = 'number'
      }

      // line-shape
      const lineShape = getAttr(mxTuplet, 'line-shape')
      if (lineShape === 'curved') {
        ;(newTup as unknown as { bracket: string }).bracket = 'slur'
      }

      // placement
      const placement = getAttr(mxTuplet, 'placement') as 'above' | 'below' | undefined
      if (isDefined(placement)) {
        ;(newTup as unknown as { placement: 'above' | 'below' }).placement = placement
      }

      returnTuplets[tupletIndex] = newTup
      parser.activeTuplets[tupletIndex] = newTup
    }
  }

  // 找所有未处理的 activeTuplets
  for (let i = 1; i < parser.activeTuplets.length; i++) {
    const thisActive = parser.activeTuplets[i]
    if (isNil(thisActive)) continue
    if (returnTuplets.includes(thisActive)) continue
    const copy = new Tuplet(thisActive.numberNotesActual, thisActive.numberNotesNormal)
    // 设 durationNormal/durationActual（与原 tuplet 一致，）
    copy.durationNormal = thisActive.durationNormal
    copy.durationActual = thisActive.durationActual
    if (tupletsToStop.has(i)) {
      copy.type = 'stop'
    } else {
      ;(copy as unknown as { type: null }).type = null
    }
    returnTuplets[i] = copy
  }

  // 清理 stops
  for (const idx of removeFromActive) {
    parser.activeTuplets[idx] = undefined
  }

  return returnTuplets.filter((t): t is Tuplet => isDefined(t))
}

/**
 * 把 MusicXML `<note>` 的 `<duration>`/`<type>`/`<dot>`/tuplets 翻译成
 *  {@link Duration}。
 *
 * 核心是 cooked vs raw 的判定：
 * - **raw**：由 `<duration>`/divisions 得到的 quarterLength。
 * - **cooked**：由 `<type>`+`<dot>`+`<time-modification>` 推出的 quarterLength。
 * 两者相等（且无 tuplet）→ 直接用 raw 构造的 Duration；否则若 cooked 有 type
 * 按 type+dots+tuplets 重建 Duration，并把 raw qLen 写回。若 cooked qLen 仍不等于
 * raw qLen，则设为 **unlinked**（type/dots 反映记谱、quarterLength 反映真实时长）。
 */
export function xmlToDuration(parser: DurationParserLike, mxNote: I_XmlNode): Duration {
  // raw qLen
  const divisions = parser.divisions
  const durationText = findText(mxNote, 'duration')
  const qLen = isDefined(durationText) && durationText.trim() !== ''
    ? parseInt(durationText, 10) / divisions
    : 0

  // cooked: type + dots + tuplets
  const typeText = findText(mxNote, 'type')
  let durationType: string | undefined
  let forceRaw = true
  let numDots = 0
  let tuplets: Tuplet[] = []
  if (isDefined(typeText) && typeText.trim() !== '') {
    durationType = musicXMLTypeToType(typeText.trim())
    forceRaw = false
    numDots = findChildren(mxNote, 'dot').length
    const mxTimeModification = findChild(mxNote, 'time-modification')
    if (isDefined(mxTimeModification)) {
      tuplets = xmlToTuplets(parser, mxNote, durationType, numDots)
    }
  }

  // 先按 raw qLen 构造 Duration
  const d = new Duration(qLen)

  if (!forceRaw) {
    // cooked：按 type+dots 重建，再附加 tuplets
    const dt = durationTupleFromTypeDots(durationType!, numDots)
    // raw == cooked 且无 tuplet → 直接返回
    const dtQl = dt.quarterLength.toNumber()
    if (dtQl === qLen && tuplets.length === 0) {
      return d
    }
    // 否则按 cooked type+dots 重建 Duration
    d.type = durationType!
    d.dots = numDots
    // 先 appendTuplet（设 _tuplets + 乘 multiplier 到 _quarterLength）
    for (const tup of tuplets) {
      d.appendTuplet(tup)
    }
    //  xmlToDuration 实测：导入的 tuplet note quarterLength = raw ql
    // （不含 tuplet multiplier），linked=false。
    // appendTuplet 乘了 multiplier 到 _quarterLength，这里覆盖回 raw ql。
    if (tuplets.length > 0) {
      d.linked = false
      ;(d as unknown as { _quarterLength: { toNumber(): number } })._quarterLength = Fraction.from(qLen)
    } else if (!fracEqual(d.qlNumber, qLen)) {
      // 无 tuplet：cooked ql ≠ raw → unlinked，用 raw ql
      d.linked = false
      d.quarterLength = qLen
    }
  }

  return d
}

export default xmlToDuration
