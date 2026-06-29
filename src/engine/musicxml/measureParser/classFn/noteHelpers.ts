/**
 * MeasureParser 的 note/grace/beam 微方法（无状态）。
 * 从 toSongXml.ts 提取：xmlToAccidental/xmlToPitch/xmlToRest/xmlToUnpitched/
 * xmlToLyric/xmlToBeam/xmlToBeams/xmlGraceToGrace/xmlToTremolo。
 *
 * 除 xmlToRest（需 parser.xmlToDuration）外，均为纯函数。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import { type I_XmlNode, findChild, findChildren, findText, getAttr } from '../../import/xmlUtils'
import { setPosition, setColor, setStyleAttributes } from '../styleHelpers'
import { MX_ACCIDENTAL_NAME_MAP } from '../../import/importHelpers'
import { MusicXMLImportException } from '../../import/exceptions'
import { Accidental } from '@engine/pitch/Accidental'
import { Rest } from '@engine/note/Rest'
import { Unpitched } from '@engine/note/Unpitched'
import { Lyric, type T_Syllabic } from '@engine/note/Lyric'
import type { Duration } from '@engine/duration/Duration'

/** xmlToRest 需要的 parser 字段（仅 xmlToDuration 委托桩）。 */
interface RestParserLike {
  xmlToDuration(mxNote: I_XmlNode): Duration
}

/**
 * 解析 <accidental> 元素为 Accidental 对象。
 *
 * 处理：
 * - MusicXML accidental 名称 → songxml 名称（MX_ACCIDENTAL_NAME_MAP）
 * - parentheses / bracket 属性 → displayStyle（'parentheses'/'bracket'/'both'）
 * - print-style（color/font）→ style（简化：仅 color）
 */
export function xmlToAccidental(mxAccidental: I_XmlNode): Accidental {
  const mxName = defaultTo(mxAccidental.textContent, '').toLowerCase()
  // 名称映射
  const name = defaultTo(MX_ACCIDENTAL_NAME_MAP[mxName], mxName)
  const acc = new Accidental()
  acc.set(name, { allowNonStandardValue: true })
  // print-style
  setPosition(mxAccidental, acc)
  setColor(mxAccidental, acc)
  // parentheses / bracket → displayStyle
  const parentheses = getAttr(mxAccidental, 'parentheses')
  const bracket = getAttr(mxAccidental, 'bracket')
  if (parentheses === 'yes' && bracket === 'yes') {
    acc.displayStyle = 'both'
  } else if (parentheses === 'yes') {
    acc.displayStyle = 'parentheses'
  } else if (bracket === 'yes') {
    acc.displayStyle = 'bracket'
  }
  // TODO: attr size
  // TODO: attr cautionary
  return acc
}

/**
 * 从 `<note>` 的 `<pitch>` 子元素解析音高。
 *
 * 提取 step / octave / alter 三元组，供 parseNote 构造 Note。返回值与
 * parseNote 原内联分支逐字等价（step/octave/alter 用 findText，缺省为 undefined）。
 * 临时记号（accidental）/ 冲突 alter 处理仍在 parseNote 内联，与现行 round-trip 一致。
 * @returns { step, octave, alter } 或 undefined（无 step/无 pitch 子元素）
 */
export function xmlToPitch(mxNote: I_XmlNode): {
  step: string
  octave: number | undefined
  alter: number | undefined
} | undefined {
  const mxPitch = mxNote.tagName === 'pitch' ? mxNote : findChild(mxNote, 'pitch')
  if (isNil(mxPitch)) return undefined
  const step = findText(mxPitch, 'step')
  if (isNil(step)) return undefined
  const octaveText = findText(mxPitch, 'octave')
  const alterText = findText(mxPitch, 'alter')
  return {
    step,
    octave: isDefined(octaveText) ? parseInt(octaveText, 10) : undefined,
    alter: isDefined(alterText) ? parseFloat(alterText) : undefined,
  }
}

/**
 * 把 `<note>`（含 `<rest>` 子元素）转为 Rest。
 *
 *  的 xmlToRest 接收整个 `<note>`（已在调用方确认含 rest）
 * 用 xmlToDuration 重建 duration。本库当前实现与 parseNote 原 rest
 * 内联分支等价：仅创建 Rest 并以 xmlToDuration 设置 duration。
 */
export function xmlToRest(parser: RestParserLike, mxNote: I_XmlNode): Rest {
  const rest = new Rest()
  rest.duration = parser.xmlToDuration(mxNote)
  return rest
}

/**
 * 把 `<note>` 的 `<unpitched>` 子元素转为 Unpitched。
 *
 *  的 xmlToUnpitched 接收 `<unpitched>` 元素 + 可选的 inputSongXml
 * 仅在子元素出现时设置 displayStep/displayOctave（不覆盖 Unpitched 构造默认）。
 * 本库与 parseNote 原内联分支等价：未指定时使用默认（'C'/'4'）。
 */
export function xmlToUnpitched(mxNote: I_XmlNode): Unpitched {
  const mxUnpitched = findChild(mxNote, 'unpitched')
  const unpitched = new Unpitched()
  if (isDefined(mxUnpitched)) {
    const displayStep = defaultTo(findText(mxUnpitched, 'display-step'), 'C')
    const displayOctave = defaultTo(findText(mxUnpitched, 'display-octave'), '4')
    ;(unpitched as unknown as { displayStep: string }).displayStep = displayStep
    ;(unpitched as unknown as { displayOctave: string }).displayOctave = displayOctave
  }
  return unpitched
}

/**
 * 解析 <lyric> 元素为 Lyric 对象。
 *
 * 处理：
 * - 单一 text + syllabic
 * - 复合 lyrics（多个 text + elision
 * - number 属性 → 行号或 identifier
 * - name 属性 → identifier
 */
export function xmlToLyric(mxLyric: I_XmlNode): Lyric | undefined {
  const textElements = findChildren(mxLyric, 'text')
  const syllabicElements = findChildren(mxLyric, 'syllabic')
  const elisionElements = findChildren(mxLyric, 'elision')

  if (textElements.length === 0) return undefined

  const ly = new Lyric()

  if (textElements.length === 1) {
    // 单一歌词
    const elementText = textElements[0].textContent
    if (isDefined(elementText)) {
      ly.text = elementText.trim()
    }
    if (syllabicElements.length > 0 && isDefined(syllabicElements[0].textContent)) {
      ly.syllabic = syllabicElements[0].textContent.trim() as T_Syllabic
    }
  } else {
    // 复合歌词
    ly.components = []
    ly.syllabic = 'composite'
    for (let i = 0; i < textElements.length; i++) {
      const comp = new Lyric()
      const mxText = textElements[i]
      if (isDefined(mxText.textContent)) {
        comp.text = mxText.textContent.trim()
      }
      if (i < syllabicElements.length && isDefined(syllabicElements[i].textContent)) {
        comp.syllabic = syllabicElements[i].textContent.trim() as T_Syllabic
      }
      if (i >= 1) {
        const mxElision = elisionElements[i - 1]
        comp.elisionBefore = isDefined(mxElision) ? defaultTo(mxElision.textContent, '') : ''
      }
      ly.components.push(comp)
    }
    // 合并 text（如 "co_e"）
    ly.text = ly.components.map((c, i) => i > 0 ? defaultTo(c.elisionBefore, '') + c.text : c.text).join('')
  }

  // number 属性
  const numberAttr = getAttr(mxLyric, 'number')
  const parsed = isDefined(numberAttr) ? parseInt(numberAttr, 10) : NaN
  if (!isNaN(parsed)) {
    ly.number = parsed
  } else {
    ly.number = 0
    if (isDefined(numberAttr)) {
      ly.identifier = numberAttr
    }
  }

  // name 属性 → identifier
  const nameAttr = getAttr(mxLyric, 'name')
  if (isDefined(nameAttr)) {
    ly.identifier = nameAttr
  }

  // 样式：justify/placement/print-object + color + position
  setStyleAttributes(mxLyric, ly,
    ['justify', 'placement', 'print-object'],
    ['justify', 'placement', 'hideObjectOnPrint'])
  setColor(mxLyric, ly)
  setPosition(mxLyric, ly)

  return ly
}

/**
 * 把 MusicXML `<beam>` 文本转为 Beam 对象。
 *
 * 'begin'→start, 'continue'→continue, 'end'→stop
 * 'forward hook'→partial+right, 'backward hook'→partial+left。
 * 含 color/fan 属性。
 */
export function xmlToBeam(mxBeam: I_XmlNode): { type: string; direction?: string; number: number } {
  // color
  // fan 属性
  const fanAttr = getAttr(mxBeam, 'fan')
  const numberAttr = getAttr(mxBeam, 'number')
  const beamNumber = isDefined(numberAttr) ? parseInt(numberAttr, 10) : 1
  const mxType = isDefined(mxBeam.textContent) ? mxBeam.textContent.trim() : 'begin'
  if (mxType === 'begin') {
    return { type: 'start', number: beamNumber, ...(fanAttr ? { fan: fanAttr } : {}) } as never
  } else if (mxType === 'continue') {
    return { type: 'continue', number: beamNumber }
  } else if (mxType === 'end') {
    return { type: 'stop', number: beamNumber }
  } else if (mxType === 'forward hook') {
    return { type: 'partial', direction: 'right', number: beamNumber }
  } else if (mxType === 'backward hook') {
    return { type: 'partial', direction: 'left', number: beamNumber }
  }
  throw new MusicXMLImportException(`unexpected beam type encountered (${mxType})`)
}

/** 把 `<beam>` 列表转为 beams 数组。 */
export function xmlToBeams(mxBeamList: I_XmlNode[]): Array<{ type: string; direction?: string; number: number }> {
  return mxBeamList.map(b => xmlToBeam(b))
}

/**
 * 把 `<grace>` 元素转为 grace 标记。
 *
 * 设置 grace 时长（steal-time-previous/steal-time-next）、斜杠（slash）。
 * 返回 { isGrace, slash, stealTimePrevious, stealTimeNext, makeTime }。
 */
export function xmlGraceToGrace(mxGrace: I_XmlNode): {
  isGrace: boolean
  slash: boolean
  stealTimePrevious: number
  stealTimeNext: number
  makeTime: number
} {
  const slashAttr = getAttr(mxGrace, 'slash')
  // slash 默认 yes → slash True）
  const stealPrevText = getAttr(mxGrace, 'steal-time-previous')
  const stealNextText = getAttr(mxGrace, 'steal-time-next')
  const makeTimeText = getAttr(mxGrace, 'make-time')
  return {
    isGrace: true,
    slash: slashAttr === 'yes' || isNil(slashAttr),
    stealTimePrevious: isDefined(stealPrevText) ? parseFloat(stealPrevText) : 0,
    stealTimeNext: isDefined(stealNextText) ? parseFloat(stealNextText) : 0,
    makeTime: isDefined(makeTimeText) ? parseFloat(makeTimeText) : 0,
  }
}

/**
 * 把 `<tremolo>`（ornaments 内）转为 Tremolo 信息。
 *
 * 单音符 tremolo（type 非 start/stop）→ Tremolo expression（numberOfMarks）
 * 延音 tremolo（start/stop）→ TremoloSpanner。
 * 返回 { numberOfMarks, type }。
 */
export function xmlToTremolo(mxTremolo: I_XmlNode): { numberOfMarks: number; type: string | undefined } {
  const tremoloText = defaultTo(mxTremolo.textContent, '')
  const tremoloNum = parseInt(tremoloText.trim(), 10)
  const numMarks = isNaN(tremoloNum) ? 3 : tremoloNum
  const tremoloType = getAttr(mxTremolo, 'type')
  return { numberOfMarks: numMarks, type: tremoloType }
}
