/**
 * parseBarline 全家：MusicXML <barline> → Repeat/Barline/RepeatBracket。
 * 从 MeasureParser 提取（music12 风格）。
 *
 * - parseBarline: 需 spannerBundle（RepeatBracket 配对）。
 * - xmlToRepeat/xmlToBarline: 纯函数。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import { type I_XmlNode, findChild, findText, getAttr } from '../../import/xmlUtils'
import { setEditorial } from '../styleHelpers'
import { MusicXMLImportException } from '../../import/exceptions'
import { Barline } from '@engine/bar/Barline'
import { Repeat } from '@engine/bar/Repeat'
import { RepeatBracket } from '@engine/spanner/Spanners'
import type { SpannerBundle } from '@engine/spanner/Spanners'
import { Measure } from '@engine/stream/measure'
import type { SongXmlObject } from '@engine/base'

/** MeasureParser 上本模块用到的字段子集。 */
interface BarlineParserLike {
  spannerBundle: SpannerBundle
}

/**
 * 把含 `<repeat>` 的 `<barline>` 转为 Repeat 对象。
 *
 * bar-style → type；location（默认 right）；repeat direction → start/end；times。
 * 不含 `<repeat>` 时抛异常。
 */
export function xmlToRepeat(mxBarline: I_XmlNode): Repeat {
  const repeat = new Repeat('start')
  // bar-style → type
  const barStyle = findText(mxBarline, 'bar-style')
  if (isDefined(barStyle)) {
    ;(repeat as unknown as { type: string }).type = barStyle
  }
  // location
  const location = defaultTo(getAttr(mxBarline, 'location'), 'right')
  ;(repeat as unknown as { location: string }).location = location
  // editorial
  setEditorial(mxBarline, repeat)

  const mxRepeat = findChild(mxBarline, 'repeat')
  if (isNil(mxRepeat)) {
    throw new MusicXMLImportException('attempting to create a Repeat from a bar without repeat')
  }
  const mxDirection = getAttr(mxRepeat, 'direction')
  if (mxDirection === 'forward') {
    ;(repeat as unknown as { direction: string }).direction = 'start'
  } else if (mxDirection === 'backward') {
    ;(repeat as unknown as { direction: string }).direction = 'end'
  } else {
    throw new MusicXMLImportException('Repeat sign direction is required')
  }
  // times
  const times = getAttr(mxRepeat, 'times')
  if (isDefined(times)) {
    const t = parseInt(times, 10)
    if (!isNaN(t)) {
      ;(repeat as unknown as { times: number }).times = t
    }
  }
  return repeat
}

/**
 * 把不含 `<repeat>` 的 `<barline>` 转为 Barline 对象。
 *
 * bar-style → type；location（默认 right）；editorial。
 */
export function xmlToBarline(mxBarline: I_XmlNode): Barline {
  const barStyle = defaultTo(findText(mxBarline, 'bar-style'), 'regular')
  const barline = new Barline(barStyle)
  const location = defaultTo(getAttr(mxBarline, 'location'), 'right')
  ;(barline as unknown as { location: string }).location = location
  setEditorial(mxBarline, barline)
  return barline
}

/**
 * 解析 <barline>。
 *
 * 处理 location 属性（left/right/middle），创建 Repeat 或 Barline
 * 根据 location 插入到 measure 的开头（left）、结尾（right）或中间。
 */
export function parseBarline(parser: BarlineParserLike, mxBarline: I_XmlNode, measure: Measure): void {
  // location 属性
  const location = defaultTo(getAttr(mxBarline, 'location'), 'right')
  const mxRepeat = findChild(mxBarline, 'repeat')

  /** 根据 location 插入 barline/repeat */
  const insertBarlineObj = (obj: SongXmlObject): void => {
    if (location === 'left') {
      // left barline → measure 开头
      ;(measure as unknown as { _elements: SongXmlObject[] })._elements.unshift(obj)
    } else if (location === 'right') {
      measure.storeAtEnd(obj)
    } else {
      // middle barline → 直接 append
      measure.append(obj)
    }
  }

  if (isDefined(mxRepeat)) {
    const direction = getAttr(mxRepeat, 'direction')
    if (direction === 'forward') {
      const repeat = new Repeat('start')
      ;(repeat as unknown as { location: string }).location = location
      insertBarlineObj(repeat as unknown as SongXmlObject)
    } else if (direction === 'backward') {
      const times = getAttr(mxRepeat, 'times')
      const repeat = new Repeat('end', { times: isDefined(times) ? parseInt(times, 10) : undefined })
      ;(repeat as unknown as { location: string }).location = location
      insertBarlineObj(repeat as unknown as SongXmlObject)
    }
  } else {
    const mxBarStyle = findChild(mxBarline, 'bar-style')
    if (isDefined(mxBarStyle)) {
      const style = mxBarStyle.textContent
      const barline = new Barline(style)
      ;(barline as unknown as { location: string }).location = location
      insertBarlineObj(barline as unknown as SongXmlObject)
    }
  }

  // <ending> → RepeatBracket
  const mxEnding = findChild(mxBarline, 'ending')
  if (isDefined(mxEnding)) {
    // 找未完成的 RepeatBracket；没有则新建（以当前 measure 为锚点）
    const incomplete = parser.spannerBundle.getByClass('RepeatBracket')
      .filter(sp => !sp.completeStatus)
    let rb: RepeatBracket
    if (incomplete.length === 0) {
      rb = new RepeatBracket(measure as unknown as SongXmlObject)
      parser.spannerBundle.append(rb)
    } else {
      rb = incomplete[0] as RepeatBracket
      rb.addSpannedElements(measure as unknown as SongXmlObject)
    }
    const endingType = getAttr(mxEnding, 'type')
    if (endingType === 'start') {
      const mxNumber = getAttr(mxEnding, 'number')
      if (isDefined(mxNumber)) {
        // number 可能是 "1,2" 形式，取第一个数字
        const firstNum = mxNumber.split(',')[0]
        const parsed = parseInt(firstNum, 10)
        if (!isNaN(parsed)) rb.number = parsed
      }
      // overrideDisplay：ending 文本内容（如 "2."）覆盖 number
      const endingText = mxEnding.textContent
      if (isDefined(endingText) && endingText.trim() !== '') {
        ;(rb as unknown as { overrideDisplay: string }).overrideDisplay = endingText
        // 尝试从文本提取数字
        const match = endingText.trim().match(/^(\d+)\.?$/)
        if (match) {
          rb.number = parseInt(match[1], 10)
        }
      }
    } else if (endingType === 'stop' || endingType === 'discontinue') {
      rb.completeStatus = true
    }
  }
}

export default parseBarline
