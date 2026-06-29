/**
 * parseAttributes 全家：MusicXML <attributes> → clef/key/time/divisions/transpose 等。
 * 从 MeasureParser 提取（music12 风格）。
 *
 * 依赖实例状态（较重）：
 * - parseAttributes: 读/写 divisions/transposition/transpositionDiatonic/staves/
 *   activeAttributes + parent.activeAttributes；调 handle* 委托桩。
 * - handleClef/handleMeasureStyle: 写 parent.lastClefs / parent.multiMeasureRestsToCapture /
 *   parent.activeMultiMeasureRestSpanner；调 insertCoreAndRef 委托桩。
 * - xmlTo{Clef,Key,Time}/nonTraditionalKeySignature/mxKeyOctaves: 多为纯函数或互相调用。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import { type I_XmlNode, findChild, findChildren, findText, getAttr } from '../../import/xmlUtils'
import { setPrintStyle, setPrintObject, setPrintStyleAlign } from '../styleHelpers'
import { MX_ACCIDENTAL_NAME_MAP, fifthsToTonic } from '../../import/importHelpers'
import { clefFromString } from '../../import/importHelpers'
import { DIVISIONS_PER_QUARTER } from '@engine/common/constants'
import { Measure } from '@engine/stream/measure'
import { Rest } from '@engine/note/Rest'
import { Clef } from '@engine/clef/Clef'
import { KeySignature, Key } from '@engine/key/KeySignature'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { Pitch } from '@engine/pitch/Pitch'
import { Accidental } from '@engine/pitch/Accidental'
import { StaffLayout } from '@engine/layout'
import { Spanner as SpannerClass } from '@engine/spanner/Spanner'
import type { SongXmlObject } from '@engine/base'

/** MeasureParser 上本模块用到的字段子集（含 parent 的可写字段）。 */
interface AttributesParserLike {
  divisions: number
  transposition: number
  transpositionDiatonic: number
  staves: number
  activeAttributes: I_XmlNode | undefined
  parent: {
    activeAttributes: I_XmlNode | undefined
    allStaffReferences: Record<number, SongXmlObject[]>
    lastClefs: Record<number, Clef | undefined>
    multiMeasureRestsToCapture: number
    activeMultiMeasureRestSpanner: SpannerClass | undefined
  } | undefined
  // 委托桩（外提到 classFn 的方法）。
  handleKeySignature(mxKey: I_XmlNode, measure: Measure): void
  handleTimeSignature(mxTime: I_XmlNode, measure: Measure): void
  handleClef(mxClef: I_XmlNode, measure: Measure): void
  handleStaffDetails(mxDetails: I_XmlNode, measure: Measure): void
  handleMeasureStyle(mxMeasureStyle: I_XmlNode, measure: Measure): void
  insertCoreAndRef(offset: number, staffSource: I_XmlNode | undefined, scoreObj: SongXmlObject): void
}

/**
 * 解析非传统调号。
 *
 * 处理 `<key-step>` / `<key-alter>` / `<key-accidental>` 三元组。
 */
export function nonTraditionalKeySignature(mxKey: I_XmlNode): KeySignature {
  const steps: string[] = []
  const alters: number[] = []
  const accidentals: (string | undefined)[] = []
  let lastTag: string | undefined
  for (const c of mxKey.children) {
    if (lastTag === 'key-alter' && c.tagName === 'key-step') {
      accidentals.push(undefined)
    }
    if (c.tagName === 'key-step') {
      steps.push(defaultTo(c.textContent, ''))
    } else if (c.tagName === 'key-alter') {
      alters.push(parseFloat(defaultTo(c.textContent, '0')))
    } else if (c.tagName === 'key-accidental') {
      accidentals.push(defaultTo(c.textContent, undefined))
    }
    lastTag = c.tagName
  }
  // 补齐 accidentals
  if (accidentals.length < alters.length) {
    accidentals.push(undefined)
  }
  // 创建 KeySignature（sharps=null 表示非传统）
  const ks = new KeySignature()
  // 构造 alteredPitches
  const alteredPitches: Pitch[] = []
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]
    const alter = defaultTo(alters[i], 0)
    const accidentalName = accidentals[i]
    const p = new Pitch(step + '4')
    if (isDefined(accidentalName)) {
      // key-accidental 提供显示名称
      const mappedName = defaultTo(MX_ACCIDENTAL_NAME_MAP[accidentalName.toLowerCase()], accidentalName)
      const acc = new Accidental()
      acc.set(mappedName, { allowNonStandardValue: true })
      acc.setAttributeIndependently('alter', alter)
      p.accidental = acc
    } else {
      p.accidental = new Accidental(alter)
    }
    alteredPitches.push(p)
  }
  ks.alteredPitches = alteredPitches
  return ks
}

/**
 * 处理 <key-octave> 标签，修改 KeySignature 的 alteredPitches 八度
 * 。
 */
export function mxKeyOctaves(mxKey: I_XmlNode, ks: KeySignature): void {
  const keyOctaves = findChildren(mxKey, 'key-octave')
  if (keyOctaves.length === 0) return

  // 深拷贝 alteredPitches
  const alteredPitches = ks.alteredPitches.map(p => p.clone())

  for (const mxKeyOctave of keyOctaves) {
    const cancel = getAttr(mxKeyOctave, 'cancel')
    if (cancel === 'yes') continue  // TODO: cancel
    const pitchIndexStr = getAttr(mxKeyOctave, 'number')
    const pitchIndex = isDefined(pitchIndexStr) ? parseInt(pitchIndexStr, 10) - 1 : -1
    if (pitchIndex < 0 || pitchIndex >= alteredPitches.length) continue
    const octaveText = mxKeyOctave.textContent
    if (isDefined(octaveText)) {
      const octaveToSet = parseInt(octaveText, 10)
      if (!isNaN(octaveToSet)) {
        alteredPitches[pitchIndex].octave = octaveToSet
      }
    }
  }
  ks.alteredPitches = alteredPitches
}

/**
 * 把 `<clef>` 转为 Clef 对象。
 *
 * sign + line + clef-octave-change → clefFromString。
 * TAB/PERCUSSION/none/jianpu 仅用 sign。含 print-style/print-object。
 */
export function xmlToClef(mxClef: I_XmlNode): Clef | undefined {
  const sign = defaultTo(findText(mxClef, 'sign'), '').trim()
  if (sign === '') return undefined
  if (['tab', 'percussion', 'none', 'jianpu'].includes(sign.toLowerCase())) {
    const clefObj = clefFromString(sign, undefined, 0)
    setPrintStyle(mxClef, clefObj)
    setPrintObject(mxClef, clefObj)
    return clefObj
  }
  // line
  let line = findText(mxClef, 'line')
  if (isNil(line)) {
    line = sign === 'G' ? '2' : '4'
  }
  // clef-octave-change
  const octaveChangeStr = findText(mxClef, 'clef-octave-change')
  const octaveChange = isDefined(octaveChangeStr) ? parseInt(octaveChangeStr, 10) : 0
  const clefObj = clefFromString(sign, line, octaveChange)
  setPrintStyle(mxClef, clefObj)
  setPrintObject(mxClef, clefObj)
  return clefObj
}

/**
 * 解析 `<clef>` 并设到 measure.clef + 更新 lastClefs
 * 。
 */
export function handleClef(parser: AttributesParserLike, mxClef: I_XmlNode, measure: Measure): void {
  const clefObj = xmlToClef(mxClef)
  if (isNil(clefObj)) return
  measure.clef = clefObj
  // 更新 lastClefs
  const clefNumberAttr = getAttr(mxClef, 'number')
  const clefStaffNumber = isDefined(clefNumberAttr) ? parseInt(clefNumberAttr, 10) : 1
  if (isDefined(parser.parent)) {
    parser.parent.lastClefs[clefStaffNumber] = clefObj
  }
  //
  parser.insertCoreAndRef(0, mxClef, clefObj as unknown as SongXmlObject)
}

/**
 * 把 `<key>` 转为 KeySignature 或 Key。
 *
 * 有 fifths → KeySignature(fifths)；有 mode → Key。
 * 无 fifths → 非传统调号（nonTraditionalKeySignature）。
 * 含 key-octave（mxKeyOctaves）、print-style。
 */
export function xmlToKeySignature(mxKey: I_XmlNode): KeySignature {
  const mxFifths = findChild(mxKey, 'fifths')
  if (isNil(mxFifths)) {
    // 非传统调号
    return nonTraditionalKeySignature(mxKey)
  }
  const fifths = mxFifths.textContent
  const mode = findText(mxKey, 'mode')
  let ks: KeySignature
  if (isDefined(mode)) {
    ks = new Key({ tonic: fifthsToTonic(parseInt(defaultTo(fifths, '0'), 10), mode), mode })
  } else {
    ks = new KeySignature({ fifths: parseInt(defaultTo(fifths, '0'), 10) })
  }
  // key-octave 处理
  mxKeyOctaves(mxKey, ks)
  setPrintStyle(mxKey, ks)
  return ks
}

/**
 * 解析 `<key>` 并设到 measure.keySignature + addToStaffReference
 * 。
 */
export function handleKeySignature(parser: AttributesParserLike, mxKey: I_XmlNode, measure: Measure): void {
  const ks = xmlToKeySignature(mxKey)
  measure.keySignature = ks
  //
  parser.insertCoreAndRef(0, mxKey, ks as unknown as SongXmlObject)
}

/**
 * 把 `<time>` 转为 TimeSignature。
 *
 * 支持 senza-misura、复合拍号（多 beats/beat-type）、additive（3+2）、symbol。
 * 含 print-style-align + print-object。
 */
export function xmlToTimeSignature(mxTime: I_XmlNode): TimeSignature | undefined {
  const mxSenzaMisura = findChild(mxTime, 'senza-misura')
  if (isDefined(mxSenzaMisura)) return undefined  // senza-misura：跳过

  // 收集所有 beats/beat-type 对
  const beatsList = findChildren(mxTime, 'beats').map(b => defaultTo(b.textContent, '0'))
  const beatTypeList = findChildren(mxTime, 'beat-type').map(b => defaultTo(b.textContent, '0'))
  if (beatsList.length === 0 || beatTypeList.length === 0) return undefined

  const msg = beatsList.map((b, i) => `${b}/${defaultTo(beatTypeList[i], '4')}`)
  const tsStr = msg.join('+')
  const symbol = getAttr(mxTime, 'symbol')
  const ts = new TimeSignature(tsStr)
  if (isDefined(symbol) && ['common', 'cut', 'single-number', 'normal'].includes(symbol)) {
    ts.symbol = symbol
  }
  // print-style-align + print-object
  setPrintStyleAlign(mxTime, ts)
  setPrintObject(mxTime, ts)
  return ts
}

/**
 * 解析 `<time>` 并设到 measure.timeSignature + addToStaffReference
 * 。
 */
export function handleTimeSignature(parser: AttributesParserLike, mxTime: I_XmlNode, measure: Measure): void {
  const ts = xmlToTimeSignature(mxTime)
  if (isDefined(ts)) {
    measure.timeSignature = ts
    //
    parser.insertCoreAndRef(0, mxTime, ts as unknown as SongXmlObject)
  }
}

/**
 * 把 `<staff-details>` 转为 StaffLayout 对象的属性
 * 。
 *
 * 解析 number/print-object/staff-lines/staff-type/staff-size。
 * 若传入已有 StaffLayout 则在其上设置属性，否则返回 undefined（由调用方新建）。
 */
export function xmlStaffLayoutFromStaffDetails(
  mxDetails: I_XmlNode,
  stl: {
    number: number
    hidden?: boolean
    staffLines?: number
    staffType?: string
    staffSize?: number
  },
): void {
  // number 属性
  const staffNumberAttr = getAttr(mxDetails, 'number')
  if (isDefined(staffNumberAttr)) {
    stl.number = parseInt(staffNumberAttr, 10)
  }
  // print-object → hidden
  const staffPrinted = getAttr(mxDetails, 'print-object')
  if (staffPrinted === 'no') {
    stl.hidden = true
  } else if (staffPrinted === 'yes') {
    stl.hidden = false
  }
  // staff-lines
  const staffLines = findText(mxDetails, 'staff-lines')
  if (isDefined(staffLines)) {
    stl.staffLines = parseInt(staffLines, 10)
  }
  // staff-type
  const mxStaffType = findChild(mxDetails, 'staff-type')
  if (isDefined(mxStaffType) && isDefined(mxStaffType.textContent)) {
    stl.staffType = mxStaffType.textContent.trim()
  }
  // staff-size
  const staffSize = findText(mxDetails, 'staff-size')
  if (isDefined(staffSize)) {
    const sz = parseFloat(staffSize)
    if (!isNaN(sz)) stl.staffSize = sz
  }
}

/**
 * 解析 `<staff-details>` 并插入 StaffLayout。
 * 直接构造 StaffLayout 并插入 measure（行为与原内联分支等价：仅在属性出现时覆盖）。
 */
export function handleStaffDetails(mxDetails: I_XmlNode, measure: Measure): void {
  const staffLayout = new StaffLayout()
  xmlStaffLayoutFromStaffDetails(mxDetails, staffLayout)
  measure.insert(0, staffLayout as never)
}

/**
 * 解析 `<measure-style>`。
 * 当前仅支持 multiple-rest（多小节休止）+ use-symbols + font。
 * beat-repeat/measure-repeat/slash 为 TODO。
 */
export function handleMeasureStyle(parser: AttributesParserLike, mxMeasureStyle: I_XmlNode, measure: Measure): void {
  const mxMultiRest = findChild(mxMeasureStyle, 'multiple-rest')
  if (isNil(mxMultiRest)) return
  const restCount = parseInt(defaultTo(mxMultiRest.textContent, '1'), 10)
  //
  if (isDefined(parser.parent)) {
    parser.parent.multiMeasureRestsToCapture = restCount
    // 创建 MultiMeasureRest spanner
    const mmrSpanner = new (class MultiMeasureRestSpanner extends SpannerClass {
      override get classes(): readonly string[] {
        return ['MultiMeasureRest', 'Spanner', 'SongXmlObject', 'ProtoSongXmlObject']
      }
    })()
    const useSymbols = getAttr(mxMultiRest, 'use-symbols')
    if (useSymbols === 'yes') {
      ;(mmrSpanner as unknown as { useSymbols: boolean }).useSymbols = true
    }
    parser.parent.activeMultiMeasureRestSpanner = mmrSpanner
  }
  // 当前 measure 也创建 fullMeasure Rest
  const rest = new Rest({ duration: 4 })
  ;(rest as unknown as { fullMeasure: string | boolean }).fullMeasure = 'always'
  const useSymbols = getAttr(mxMultiRest, 'use-symbols')
  if (useSymbols === 'yes') {
    ;(rest as unknown as { useSymbols: boolean }).useSymbols = true
  }
  measure.insert(0, rest)
}

/**
 * 解析 <attributes>（ parseAttributes）。
 */
export function parseAttributes(parser: AttributesParserLike, mxAttributes: I_XmlNode, measure: Measure): void {
  // 记录 activeAttributes
  parser.activeAttributes = mxAttributes
  if (isDefined(parser.parent)) {
    parser.parent.activeAttributes = mxAttributes
  }
  // 遍历所有子元素
  for (const mxSub of mxAttributes.children) {
    const tag = mxSub.tagName
    if (tag === 'divisions') {
      const divisions = mxSub.textContent
      if (isDefined(divisions)) {
        parser.divisions = parseInt(divisions, 10) || DIVISIONS_PER_QUARTER
      }
    } else if (tag === 'transpose') {
      // <transpose>
      const diatonicStr = findText(mxSub, 'diatonic')
      const chromaticStr = findText(mxSub, 'chromatic')
      const octaveChangeStr = findText(mxSub, 'octave-change')
      let diatonic = 0
      let chromatic = 0
      let octaveChange = 0
      if (isDefined(diatonicStr)) diatonic = parseInt(diatonicStr, 10)
      if (isDefined(chromaticStr)) chromatic = parseInt(chromaticStr, 10)
      if (isDefined(octaveChangeStr)) {
        const oc = parseInt(octaveChangeStr, 10)
        octaveChange = oc * 12
        diatonic += oc * 7  //* octaveChange
      }
      // 存储 diatonic 和 chromatic
      parser.transposition = chromatic + octaveChange
      parser.transpositionDiatonic = diatonic
    } else if (tag === 'key') {
      // key
      parser.handleKeySignature(mxSub, measure)
    } else if (tag === 'time') {
      // time
      parser.handleTimeSignature(mxSub, measure)
    } else if (tag === 'clef') {
      // clef
      parser.handleClef(mxSub, measure)
    } else if (tag === 'staff-details') {
      // <staff-details>
      parser.handleStaffDetails(mxSub, measure)
    } else if (tag === 'measure-style') {
      // <measure-style>
      parser.handleMeasureStyle(mxSub, measure)
    } else if (tag === 'staves') {
      // <staves>
      const stavesText = mxSub.textContent
      if (isDefined(stavesText)) {
        parser.staves = parseInt(stavesText, 10)
      }
    }
    // TODO: part-symbol（ 也未实现
    // TODO: for-part（ 也未实现
    // directive 已废弃
  }
}

export default parseAttributes
