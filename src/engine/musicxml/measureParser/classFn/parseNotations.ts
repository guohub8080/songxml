/**
 * parseNotations 全家：MusicXML <notations> → articulations/expressions/tied/slur。
 * 从 MeasureParser 提取（music12 风格）。
 *
 * - parseNotations: 需 spannerBundle（slur/glissando 等通过 xmlOneSpanner 配对）。
 * - xmlOneSpanner: 需 spannerBundle（按 className+idLocal 复用/新建 spanner）。
 * - xmlArticulationToSongXml/xmlTechnicalToSongXml/xmlOrnamentToSongXml: 纯 tag→对象映射。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import { type I_XmlNode, findChild, findChildren, getAttr } from '../../import/xmlUtils'
import { setStyleAttributes, setPosition, setColor, setPrintStyle, setLineStyle, setPlacement } from '../styleHelpers'
import { Tie } from '@engine/note/Tie'
import { Tremolo, TremoloSpanner, Trill, Mordent, InvertedMordent, Turn, InvertedTurn, Shake, Schleifer, Fermata } from '@engine/expressions'
import { ArpeggioMark } from '@engine/expressions/Ornaments'
import { Slur, Glissando } from '@engine/spanner/Spanners'
import type { Spanner as SpannerType } from '@engine/spanner/Spanner'
import type { SpannerBundle } from '@engine/spanner/Spanners'
import type { Note } from '@engine/note/Note'
import type { Articulation, TechnicalIndication } from '@engine/articulations'
import type { Expression } from '@engine/expressions'
import type { SongXmlObject } from '@engine/base'
import { Accent, Staccato, Staccatissimo, Tenuto, StrongAccent, DetachedLegato, Stress, Unstress, BreathMark, Caesura, Scoop, Plop, Doit, Falloff, UpBow, DownBow, Harmonic, OpenString, SnapPizzicato, Fingering, DoubleTongue, TripleTongue, Stopped, OrganHeel, OrganToe, HarpFingerNails, HandbellIndication } from '@engine/articulations'

/** XML tag → Articulation 对象。 */
export function xmlArticulationToSongXml(tag: string): Articulation | undefined {
  const map: Record<string, new () => Articulation> = {
    'accent': Accent,
    'staccato': Staccato,
    'staccatissimo': Staccatissimo,
    'tenuto': Tenuto,
    'strong-accent': StrongAccent,
    'detached-legato': DetachedLegato,
    'stress': Stress,
    'unstress': Unstress,
    'breath-mark': BreathMark,
    'caesura': Caesura,
    'spiccato': Staccato,
    'scoop': Scoop,
    'plop': Plop,
    'doit': Doit,
    'falloff': Falloff,
  }
  const Klass = map[tag]
  return isNil(Klass) ? undefined : new Klass()
}

/** XML tag → TechnicalIndication 对象。 */
export function xmlTechnicalToSongXml(tag: string): TechnicalIndication | undefined {
  const map: Record<string, new () => TechnicalIndication> = {
    'up-bow': UpBow,
    'down-bow': DownBow,
    'harmonic': Harmonic,
    'open-string': OpenString,
    'snap-pizzicato': SnapPizzicato,
    'fingering': Fingering,
    'double-tongue': DoubleTongue,
    'triple-tongue': TripleTongue,
    'stopped': Stopped,
    'heel': OrganHeel,
    'toe': OrganToe,
    'fingernails': HarpFingerNails,
    'handbell': HandbellIndication,
  }
  const Klass = map[tag]
  return isNil(Klass) ? undefined : new Klass()
}

/** XML tag → Ornament/Expression 对象。 */
export function xmlOrnamentToSongXml(tag: string): Expression | undefined {
  const map: Record<string, new () => Expression> = {
    'trill-mark': Trill,
    'mordent': Mordent,
    'inverted-mordent': InvertedMordent,
    'turn': Turn,
    'inverted-turn': InvertedTurn,
    'shake': Shake,
    'schleifer': Schleifer,
  }
  const Klass = map[tag]
  return isNil(Klass) ? undefined : new Klass()
}

/**
 * 单个 spanner 元素解析。
 *
 * 按 (className, idLocal) 双键在 bundle 中找未完成（completeStatus=false）的同名 spanner 复用
 * 否则新建、设 idLocal（来自 number 属性）、append 进 bundle。
 * target 非空时 addSpannedElements(target)；type=stop 时置 completeStatus=true。
 *
 * @param spannerBundle 跨 part 共享的 spanner 容器。
 * @param mxObj XML 元素（含 type/number/placement 属性）。
 * @param target 当前关联的音符（slur 的起止音、ending 的 measure 等）。
 * @param className spanner 类名（用于 getByClassIdLocalComplete 匹配）。
 * @param spannerCtor spanner 构造器（用于新建）。
 * @param allowDuplicateIds 是否允许重复 id（wedge 等无 number 属性时为 true）。
 */
export function xmlOneSpanner(
  spannerBundle: SpannerBundle,
  mxObj: I_XmlNode,
  target: SongXmlObject | undefined,
  className: string,
  spannerCtor: new () => SpannerType,
  allowDuplicateIds = false,
): SpannerType {
  const idFound = getAttr(mxObj, 'number')
  // 复用未完成的同名同 id spanner（idLocal === idFound，含 undefined === undefined）
  let su: SpannerType | undefined = (!allowDuplicateIds)
    ? spannerBundle.getByClassIdLocalComplete(className, idFound as string, false) as SpannerType | undefined
    : undefined
  if (isNil(su)) {
    su = new spannerCtor()
    ;(su as SpannerType).idLocal = idFound
    const placement = getAttr(mxObj, 'placement') as 'above' | 'below' | undefined
    if (isDefined(placement)) {
      ;(su as { placement?: 'above' | 'below' }).placement = placement
    }
    //  xmlOneSpanner：setPosition/setColor/setPrintStyle
    setPosition(mxObj, su)
    setColor(mxObj, su)
    setPrintStyle(mxObj, su)
    spannerBundle.append(su)
  }
  // 关联当前元素到 spanner
  if (isDefined(target)) {
    ;(su as SpannerType).addSpannedElements(target)
  }
  const typeAttr = getAttr(mxObj, 'type')
  if (typeAttr === 'stop') {
    ;(su as SpannerType).completeStatus = true
  }
  return su as SpannerType
}

/**
 * 解析 <notations>（ parseNotations）。
 * 含：articulations / technical / ornaments / tied / slur / fermata。
 *
 * @param spannerBundle slur/glissando 等通过 xmlOneSpanner 配对所需。
 */
export function parseNotations(spannerBundle: SpannerBundle, mxNotations: I_XmlNode, note: Note): void {
  // <tied>（可能有多个：stop+start → continue
  const mxTieds = findChildren(mxNotations, 'tied')
  if (mxTieds.length > 0) {
    const tiedTypes = mxTieds.map(t => getAttr(t, 'type')).filter(t => isDefined(t)) as string[]
    let tieType: 'start' | 'stop' | 'continue' | undefined
    if (tiedTypes.length === 1) {
      tieType = tiedTypes[0] as 'start' | 'stop'
    } else if (tiedTypes.includes('stop') && tiedTypes.includes('start')) {
      tieType = 'continue'
    }
    if (isDefined(tieType)) {
      note.tie = new Tie(tieType)
    }
  }

  // <articulations>
  const mxArticulations = findChild(mxNotations, 'articulations')
  if (isDefined(mxArticulations)) {
    for (const child of mxArticulations.children) {
      const articulation = xmlArticulationToSongXml(child.tagName)
      if (isDefined(articulation)) {
        // placement 属性
        const placement = getAttr(child, 'placement') as 'above' | 'below' | undefined
        if (isDefined(placement)) {
          ;(articulation as unknown as { placement: 'above' | 'below' }).placement = placement
        }
        // strong-accent 的 type 属性
        if (child.tagName === 'strong-accent') {
          const pointDir = getAttr(child, 'type')
          if (isDefined(pointDir)) {
            ;(articulation as unknown as { pointDirection: string }).pointDirection = pointDir
          }
        }
        // breath-mark 的 text 内容
        if (child.tagName === 'breath-mark' && isDefined(child.textContent) && child.textContent.trim() !== '') {
          ;(articulation as unknown as { symbol: string }).symbol = child.textContent.trim()
        }
        note.articulations.push(articulation)
      }
    }
  }

  // <technical>
  const mxTechnical = findChild(mxNotations, 'technical')
  if (isDefined(mxTechnical)) {
    for (const child of mxTechnical.children) {
      const technical = xmlTechnicalToSongXml(child.tagName)
      if (isDefined(technical)) {
        // placement 属性
        const placement = getAttr(child, 'placement') as 'above' | 'below' | undefined
        if (isDefined(placement)) {
          ;(technical as unknown as { placement: 'above' | 'below' }).placement = placement
        }
        // fingering 的 text 内容
        if (child.tagName === 'fingering' && isDefined(child.textContent) && child.textContent.trim() !== '') {
          ;(technical as unknown as { fingeringText: string }).fingeringText = child.textContent.trim()
        }
        note.articulations.push(technical)
      }
    }
  }

  // <ornaments>
  const mxOrnaments = findChild(mxNotations, 'ornaments')
  if (isDefined(mxOrnaments)) {
    for (const child of mxOrnaments.children) {
      // <tremolo> 在 ornaments 内
      if (child.tagName === 'tremolo') {
        const tremoloText = defaultTo(child.textContent, '')
        const tremoloNum = parseInt(tremoloText.trim(), 10)
        const numMarks = isNaN(tremoloNum) ? 3 : tremoloNum
        const tremoloType = getAttr(child, 'type')
        if (tremoloType !== 'start' && tremoloType !== 'stop') {
          // 单音符 tremolo → Tremolo expression
          const trem = new Tremolo()
          ;(trem as unknown as { numberOfMarks: number }).numberOfMarks = numMarks
          note.expressions.push(trem as never)
        } else {
          // 延音 tremolo → TremoloSpanner
          // 通过 xmlOneSpanner 配对 start/stop
          const tremSpan = xmlOneSpanner(spannerBundle, child, note, 'TremoloSpanner', TremoloSpanner)
          ;(tremSpan as unknown as { numberOfMarks: number }).numberOfMarks = numMarks
        }
        continue
      }
      // <wavy-line> → TrillExtension spanner
      if (child.tagName === 'wavy-line') {
        // 简化：作为 Trill expression 添加（ 用 TrillExtension spanner）
        const wavyType = getAttr(child, 'type')
        if (wavyType === 'start' || wavyType === 'stop') {
          // spanner 型 wavy-line：跳过（需配对，简化处理）
        } else {
          // 单独 wavy-line：作为 Trill
          const trill = new Trill()
          note.expressions.push(trill)
        }
        continue
      }
      const ornament = xmlOrnamentToSongXml(child.tagName)
      if (isDefined(ornament)) {
        // placement 属性
        const placement = getAttr(child, 'placement') as 'above' | 'below' | undefined
        if (isDefined(placement)) {
          ;(ornament as unknown as { placement: 'above' | 'below' }).placement = placement
        }
        note.expressions.push(ornament)
      }
    }
  }

  // <fermata>
  const mxFermatas = findChildren(mxNotations, 'fermata')
  for (const mxFermata of mxFermatas) {
    const fermata = new Fermata()
    // type 属性（upright/inverted
    const fermataType = getAttr(mxFermata, 'type')
    if (isDefined(fermataType)) {
      ;(fermata as unknown as { type: string }).type = fermataType
    }
    // shape（text 内容：normal/angled/square/
    const shapeText = mxFermata.textContent
    if (isDefined(shapeText) && shapeText.trim() !== '') {
      ;(fermata as unknown as { shape: string }).shape = shapeText.trim()
    }
    note.expressions.push(fermata)
  }

  // <arpeggiate>
  const mxArpeggiate = findChild(mxNotations, 'arpeggiate')
  if (isDefined(mxArpeggiate)) {
    //
    note.expressions.push(new ArpeggioMark() as never)
  }

  // <non-arpeggiate>
  const mxNonArp = findChild(mxNotations, 'non-arpeggiate')
  if (isDefined(mxNonArp)) {
    note.expressions.push(new ArpeggioMark() as never)
  }

  // <slur>
  const mxSlurs = findChildren(mxNotations, 'slur')
  for (const mxSlur of mxSlurs) {
    const slur = xmlOneSpanner(spannerBundle, mxSlur, note, 'Slur', Slur)
    //
    setLineStyle(mxSlur, slur)
    setPosition(mxSlur, slur)
    setPlacement(mxSlur, slur)
    // bezier 属性
    setStyleAttributes(mxSlur, slur,
      ['bezier-offset', 'bezier-offset2', 'bezier-x', 'bezier-y', 'bezier-x2', 'bezier-y2'])
    setColor(mxSlur, slur)
  }

  // <glissando> / <slide>
  for (const tag of ['glissando', 'slide'] as const) {
    for (const mxObj of findChildren(mxNotations, tag)) {
      const gliss = xmlOneSpanner(spannerBundle, mxObj, note, 'Glissando', Glissando)
      if (tag === 'slide') {
        ;(gliss as unknown as { slideType?: string }).slideType = 'continuous'
      }
      //
      setLineStyle(mxObj, gliss)
      if (tag === 'slide' && isNil(getAttr(mxObj, 'line-type'))) {
        ;(gliss as unknown as { lineType?: string }).lineType = 'solid'
        ;(((gliss as unknown as { style?: Record<string, unknown> }).style = defaultTo((gliss as unknown as { style?: Record<string, unknown> }).style, {}))).lineType = 'solid'
      }
      //
      setPrintStyle(mxObj, gliss)
    }
  }

  // technical/hammer-on, technical/pull-off
  const mxTechnicalNotations = findChild(mxNotations, 'technical')
  if (isDefined(mxTechnicalNotations)) {
    for (const tag of ['hammer-on', 'pull-off'] as const) {
      for (const mxObj of findChildren(mxTechnicalNotations, tag)) {
        // hammer-on/pull-off 是 spanner
        // 简化：作为 Articulation 添加到 note
        const tech = xmlTechnicalToSongXml(tag)
        if (isDefined(tech)) {
          note.articulations.push(tech)
        }
      }
    }
  }
}

export default parseNotations
