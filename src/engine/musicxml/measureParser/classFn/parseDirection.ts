/**
 * parseDirection 全家：MusicXML <direction> → tempo/dynamics/text/spanner。
 * 从 MeasureParser 提取（music12 风格）。
 *
 * 依赖实例状态：
 * - parseDirection / xmlDirectionTypeToSpanners: 需 spannerBundle + nLast。
 * - 其余（tempo/dynamics/text/sound）多为纯函数或互相调用。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'
import type { ReactElement } from 'react'

import { type I_XmlNode, findChild, findChildren, findText, getAttr } from '../../import/xmlUtils'
import { setPosition, setPrintObject, setTextFormatting, setEditorial } from '../styleHelpers'
import { xmlOneSpanner } from './parseNotations'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'
import { Dynamic } from '@engine/dynamics/Dynamic'
import { TextExpression, RehearsalMark } from '@engine/expressions'
import { Crescendo, Diminuendo, Ottava } from '@engine/spanner/Spanners'
import { Spanner as SpannerClass } from '@engine/spanner/Spanner'
import type { SpannerBundle } from '@engine/spanner/Spanners'
import type { SongXmlObject } from '@engine/base'
import { el } from '@engine/musicxml/renderToXml'

/** MeasureParser 上本模块用到的字段子集。 */
interface DirectionParserLike {
  spannerBundle: SpannerBundle
  nLast: SongXmlObject | undefined
}

/**
 * 把 MusicXML `<metronome>` 转为 MetronomeMark。
 *
 * 解析 beat-unit / beat-unit-dot / per-minute。当有两个 beat-unit 时为
 * metric modulation（简化为取第一个 + 记录第二个到 _newReferent）。
 */
export function xmlToTempoIndication(
  mxMetronome: I_XmlNode,
  placement: 'above' | 'below' | undefined,
): MetronomeMark {
  // 收集 beat-unit + dot
  const beatUnits = findChildren(mxMetronome, 'beat-unit')
  const beatUnitDots = findChildren(mxMetronome, 'beat-unit-dot').length
  const perMinute = findText(mxMetronome, 'per-minute')
  const bpm = isDefined(perMinute) ? parseInt(perMinute, 10) : undefined
  const beatUnit = defaultTo(beatUnits.length > 0 ? beatUnits[0].textContent : undefined, 'quarter') as never

  const mm = new MetronomeMark({
    number: bpm,
    beatUnit,
    placement,
  })
  // 存储 dot 数
  if (beatUnitDots > 0) {
    ;(mm as unknown as { _beatUnitDots: number })._beatUnitDots = beatUnitDots
  }
  // parentheses 属性
  const parentheses = getAttr(mxMetronome, 'parentheses')
  if (parentheses === 'yes') {
    ;(mm as unknown as { parentheses: boolean }).parentheses = true
  }
  // print-object
  setPrintObject(mxMetronome, mm)
  // metric modulation：第二个 beat-unit 存为 _newReferent
  if (beatUnits.length > 1) {
    ;(mm as unknown as { _newReferent: string })._newReferent = defaultTo(beatUnits[1].textContent, '')
  }
  return mm
}

/**
 * 把 `<sound>` 标签转为对象。
 * 当前仅处理 tempo 属性 → MetronomeMark。
 *
 * 其他 sound 属性（coda/dacapo/dalsegno/damper-pedal/pizzicato/segno/tocoda/swing 等）
 * 为 TODO。
 */
export function setSound(
  mxSound: I_XmlNode,
  mxDir: I_XmlNode | undefined,
): MetronomeMark | undefined {
  const tempoAttr = getAttr(mxSound, 'tempo')
  if (isNil(tempoAttr)) return undefined
  return setSoundTempo(mxSound, mxDir)
}

/**
 * 把 `<sound tempo="x">` 转为 MetronomeMark。
 *
 * qpm=0 时跳过。含 print-object/position/placement。
 */
export function setSoundTempo(
  mxSound: I_XmlNode,
  mxDir: I_XmlNode | undefined,
): MetronomeMark | undefined {
  const tempoAttr = getAttr(mxSound, 'tempo')
  if (isNil(tempoAttr)) return undefined
  const qpm = parseFloat(tempoAttr)
  if (isNaN(qpm) || qpm === 0) return undefined  //
  const mm = new MetronomeMark({
    number: qpm,
    beatUnit: 'quarter' as never,
    placement: isDefined(mxDir) ? (getAttr(mxDir, 'placement') as 'above' | 'below' | undefined) : undefined,
  })
  // print-object + position
  setPrintObject(mxSound, mm)
  setPosition(mxSound, mm)
  // editorial
  if (isDefined(mxDir)) {
    setEditorial(mxDir, mm)
  }
  return mm
}

/**
 * 把 `<words>` 转为 TextExpression。
 * 调用 setTextFormatting 设置全部样式（font/justify/enclosure/position 等）。
 */
export function xmlToTextExpression(mxWords: I_XmlNode): TextExpression {
  const wordText = defaultTo(mxWords.textContent, '')
  const te = new TextExpression(wordText)
  setTextFormatting(mxWords, te)
  return te
}

/**
 * 把 `<rehearsal>` 转为 RehearsalMark。
 * 调用 setTextFormatting 设置全部样式。
 */
export function xmlToRehearsalMark(mxRehearsal: I_XmlNode): RehearsalMark {
  const text = defaultTo(mxRehearsal.textContent, '')
  const rm = new RehearsalMark(text)
  setTextFormatting(mxRehearsal, rm)
  return rm
}

/**
 * 把 `<words>` 转为 TextExpression。
 * xmlToWords 的别名（ 中 xmlToWords 实际调 xmlToTextExpression）。
 */
export function xmlToWords(mxWords: I_XmlNode): TextExpression {
  return xmlToTextExpression(mxWords)
}

/**
 * 把 MusicXML `<dynamics>` 下的单个力度标记（如 `<p/>`、`<pp/>`、`<other-dynamic>`）
 * 转成  {@link Dynamic}。
 *
 * - 力度文本 = 子标签名；`<other-dynamic>` 取其文本内容。
 * - placement 从 `<direction>` 继承。
 * - 位置/颜色从 `<dynamics>` 元素继承（setPosition）。
 */
export function setDynamicsDirection(
  mxDir: I_XmlNode,
  mxDyn: I_XmlNode,
  mxDirection: I_XmlNode,
): Dynamic | undefined {
  let dynamicText = mxDyn.tagName
  if (dynamicText === 'other-dynamic') {
    const txt = mxDyn.textContent
    dynamicText = isDefined(txt) ? txt.trim() : ''
    if (dynamicText === '') return undefined
  }
  const dyn = new Dynamic(dynamicText)
  // placement 从 <direction> 继承
  const placement = getAttr(mxDirection, 'placement') as 'above' | 'below' | undefined
  if (isDefined(placement)) {
    ;(dyn as unknown as { placement: 'above' | 'below' }).placement = placement
  }
  // setPosition 用 <dynamics> 元素
  setPosition(mxDir, dyn)
  return dyn
}

/**
 * direction-type 中的 spanner 解析。
 *
 * 处理 <wedge>（Crescendo/Diminuendo）和 <octave-shift>（Ottava）。
 * start 端：新建 spanner + setPending('GeneralNote')，起始音稍后由 freePending 绑定
 * stop 端：按 (className, idLocal) 找回未完成的 spanner，置 completeStatus + addSpannedElements(nLast)。
 */
export function xmlDirectionTypeToSpanners(parser: DirectionParserLike, mxObj: I_XmlNode): void {
  const targetLast = parser.nLast

  if (mxObj.tagName === 'wedge') {
    const mType = getAttr(mxObj, 'type')
    if (mType === 'crescendo') {
      const sp = xmlOneSpanner(parser.spannerBundle, mxObj, undefined, 'Crescendo', Crescendo, true)
      parser.spannerBundle.setPendingSpannedElementAssignment(sp, 'GeneralNote')
    } else if (mType === 'diminuendo') {
      const sp = xmlOneSpanner(parser.spannerBundle, mxObj, undefined, 'Diminuendo', Diminuendo, true)
      parser.spannerBundle.setPendingSpannedElementAssignment(sp, 'GeneralNote')
    } else if (mType === 'stop') {
      // stop 端：用父类 DynamicWedge 查找（Cresc/Dim 的 classes 均含 DynamicWedge）
      const idFound = getAttr(mxObj, 'number')
      const sp = parser.spannerBundle.getByClassIdLocalComplete('DynamicWedge', idFound as string, false)
      if (isDefined(sp)) {
        sp.completeStatus = true
        if (isDefined(targetLast)) sp.addSpannedElements(targetLast)
      }
    }
    return
  }

  if (mxObj.tagName === 'octave-shift') {
    const mxType = getAttr(mxObj, 'type')
    const mxSize = getAttr(mxObj, 'size')
    const idFound = getAttr(mxObj, 'number')
    const size = isDefined(mxSize) ? parseInt(mxSize, 10) : 8
    if (mxType === 'up' || mxType === 'down') {
      // MusicXML 与 songxml 的 up/down 反向
      const typeStr = mxType === 'up' ? 'down' : 'up'
      const ottavaType = typeStr === 'up'
        ? (size === 15 ? '15ma' : '8va')
        : (size === 15 ? '15mb' : '8vb')
      const sp = new Ottava(ottavaType)
      sp.idLocal = idFound
      // MusicXML 音高是 sounding 八度，故标记不移调
      sp.placement = mxType === 'up' ? 'below' : 'above'
      parser.spannerBundle.append(sp)
      parser.spannerBundle.setPendingSpannedElementAssignment(sp, 'GeneralNote')
    } else if (mxType === 'stop' || mxType === 'continue') {
      //
      const sp = parser.spannerBundle.getByClassIdLocalComplete('Ottava', idFound as string, false)
      if (isDefined(sp)) {
        if (mxType === 'continue') {
          // continue：保持挂起
          parser.spannerBundle.setPendingSpannedElementAssignment(sp, 'GeneralNote')
        } else {
          sp.completeStatus = true
          if (isDefined(targetLast)) sp.addSpannedElements(targetLast)
        }
      }
    }
    return
  }

  // <bracket> / <dashes>→ Line spanner
  if (mxObj.tagName === 'bracket' || mxObj.tagName === 'dashes') {
    const mType = getAttr(mxObj, 'type')
    const idFound = getAttr(mxObj, 'number')
    const isDashes = mxObj.tagName === 'dashes'
    if (mType === 'start') {
      // 创建内联 LineSpanner
      class LineSpanner extends SpannerClass {
        static className = 'LineSpanner'
        lineType: string = isDashes ? 'dashed' : 'solid'
        startTick: string | undefined
        startHeight: number | undefined
        endTick: string | undefined
        endHeight: number | undefined
        override toStartElement(): ReactElement {
          return el('direction', undefined,
            el('direction-type', undefined,
              el(isDashes ? 'dashes' : 'bracket', { type: 'start', number: this.idLocal })))
        }
        override toStopElement(): ReactElement {
          return el('direction', undefined,
            el('direction-type', undefined,
              el(isDashes ? 'dashes' : 'bracket', { type: 'stop', number: this.idLocal })))
        }
      }
      const sp = new LineSpanner()
      sp.idLocal = idFound
      //
      // bracket 解析 end-length（startHeight）/line-end（startTick）/line-type
      if (isDashes) {
        sp.startTick = 'none'
        sp.lineType = 'dashed'
      } else {
        const endLength = getAttr(mxObj, 'end-length')
        if (isDefined(endLength)) sp.startHeight = parseFloat(endLength)
        sp.startTick = getAttr(mxObj, 'line-end')
        const lt = getAttr(mxObj, 'line-type')
        if (isDefined(lt)) sp.lineType = lt
      }
      const placement = getAttr(mxObj, 'placement') as 'above' | 'below' | undefined
      if (isDefined(placement)) sp.placement = placement
      parser.spannerBundle.append(sp)
      parser.spannerBundle.setPendingSpannedElementAssignment(sp, 'GeneralNote')
    } else if (mType === 'stop') {
      const sp = parser.spannerBundle.getByClassIdLocalComplete('LineSpanner', idFound as string, false)
      if (isDefined(sp)) {
        sp.completeStatus = true
        //
        // bracket 设 endTick=line-end/endHeight=end-length/lineType=line-type
        const lineSp = sp as unknown as { endTick?: string; endHeight?: number; lineType?: string }
        if (isDashes) {
          lineSp.endTick = 'none'
          lineSp.lineType = 'dashed'
        } else {
          lineSp.endTick = getAttr(mxObj, 'line-end')
          const endLength = getAttr(mxObj, 'end-length')
          if (isDefined(endLength)) lineSp.endHeight = parseFloat(endLength)
          const lt = getAttr(mxObj, 'line-type')
          if (isDefined(lt)) lineSp.lineType = lt
        }
        if (isDefined(targetLast)) sp.addSpannedElements(targetLast)
      }
    }
    return
  }

  // <pedal>→ PedalMark spanner
  if (mxObj.tagName === 'pedal') {
    const mxType = getAttr(mxObj, 'type')
    const mxLine = getAttr(mxObj, 'line')   // 'yes'/'no'
    const mxSign = getAttr(mxObj, 'sign')   // 'yes'/'no'
    const idFound = getAttr(mxObj, 'number')
    if (mxType === 'start' || mxType === 'sostenuto') {
      // 创建内联 PedalSpanner
      class PedalMarkSpanner extends SpannerClass {
        static className = 'PedalMarkSpanner'
        pedalType: string = mxType === 'sostenuto' ? 'sostenuto' : 'sustain'
        pedalForm: string | undefined  // 'line' | 'symbol' | 'symbol-line'
        override toStartElement(): ReactElement {
          return el('direction', { placement: 'below' },
            el('direction-type', undefined, el('pedal', { type: this.pedalType, sign: 'yes' })))
        }
        override toStopElement(): ReactElement {
          return el('direction', { placement: 'below' },
            el('direction-type', undefined, el('pedal', { type: 'stop' })))
        }
      }
      const sp = new PedalMarkSpanner()
      sp.idLocal = idFound
      // pedalForm
      if (mxLine === 'yes') {
        sp.pedalForm = 'line'
      } else if (mxLine === 'no' || mxSign === 'yes') {
        sp.pedalForm = 'symbol'
      }
      parser.spannerBundle.append(sp)
      parser.spannerBundle.setPendingSpannedElementAssignment(sp, 'GeneralNote')
    } else if (mxType === 'continue' || mxType === 'stop' || mxType === 'discontinue'
               || mxType === 'resume' || mxType === 'change') {
      //
      const sp = parser.spannerBundle.getByClassIdLocalComplete('PedalMarkSpanner', idFound as string, false)
      if (isDefined(sp)) {
        if (mxType === 'continue') {
          // continue：挂起
          parser.spannerBundle.setPendingSpannedElementAssignment(sp, 'GeneralNote')
        } else if (mxType === 'stop') {
          sp.completeStatus = true
          if (isDefined(targetLast)) sp.addSpannedElements(targetLast)
        }
        // discontinue/resume/change：简化处理
      }
    }
    return
  }
}

/**
 * 解析 <direction>（ parseDirection）。
 * 返回元素数组（一个 <direction> 可能含多力度标记
 */
export function parseDirection(parser: DirectionParserLike, mxDirection: I_XmlNode): SongXmlObject[] {
  const mxDirectionType = findChild(mxDirection, 'direction-type')
  if (isNil(mxDirectionType)) return []

  // metronome
  const mxMetronome = findChild(mxDirectionType, 'metronome')
  if (isDefined(mxMetronome)) {
    const placement = getAttr(mxDirection, 'placement') as 'above' | 'below' | undefined
    const mm = xmlToTempoIndication(mxMetronome, placement)
    setPosition(mxDirection, mm)
    return [mm as unknown as SongXmlObject]
  }

  // dynamics
  // 一个 <dynamics> 可能含多个力度标记，逐个创建 Dynamic。
  const mxDynamics = findChild(mxDirectionType, 'dynamics')
  if (isDefined(mxDynamics)) {
    const dynamicsOut: SongXmlObject[] = []
    for (const mxDyn of mxDynamics.children) {
      const dyn = setDynamicsDirection(mxDynamics, mxDyn, mxDirection)
      if (isDefined(dyn)) dynamicsOut.push(dyn)
    }
    if (dynamicsOut.length > 0) return dynamicsOut
  }

  // segno / coda
  const mxSegno = findChild(mxDirectionType, 'segno')
  if (isDefined(mxSegno)) {
    const te = new TextExpression('𝄋')
    ;(te as unknown as { style: { enclosure: string } }).style = { enclosure: 'rectangle' }
    setPosition(mxDirection, te)
    return [te as unknown as SongXmlObject]
  }
  const mxCoda = findChild(mxDirectionType, 'coda')
  if (isDefined(mxCoda)) {
    const te = new TextExpression('𝄐')
    ;(te as unknown as { style: { enclosure: string } }).style = { enclosure: 'rectangle' }
    setPosition(mxDirection, te)
    return [te as unknown as SongXmlObject]
  }

  // wedge / octave-shift / bracket / dashes / pedal（spanner
  // 这些是 direction 型 spanner，通过 bundle 配对，不作为单个元素 insert。
  for (const child of mxDirectionType.children) {
    if (child.tagName === 'wedge' || child.tagName === 'octave-shift'
        || child.tagName === 'bracket' || child.tagName === 'dashes'
        || child.tagName === 'pedal') {
      xmlDirectionTypeToSpanners(parser, child)
    }
  }

  // words（文字表情
  const mxWords = findChild(mxDirectionType, 'words')
  if (isDefined(mxWords)) {
    const te = xmlToTextExpression(mxWords)
    return [te as unknown as SongXmlObject]
  }

  // rehearsal（排练标记
  const mxRehearsal = findChild(mxDirectionType, 'rehearsal')
  if (isDefined(mxRehearsal)) {
    const rm = xmlToRehearsalMark(mxRehearsal)
    return [rm as unknown as SongXmlObject]
  }

  // pedal 已在上方 xmlDirectionTypeToSpanners 循环中处理

  return []
}

/** xmlSound：把 <sound> 转为 MetronomeMark（setSound 的入口别名）。 */
export function xmlSound(mxSound: I_XmlNode): MetronomeMark | undefined {
  return setSound(mxSound, undefined)
}

export default parseDirection
