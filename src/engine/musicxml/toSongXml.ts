/**
 * MusicXML 解析器。
 *
 * 核心架构（三层解析器）：
 * - MusicXmlParser: MusicXML 字符串/XML → Score
 * - PartParser: <part> → Part（遍历 measures）
 * - MeasureParser: <measure> → Measure（遍历 elements）
 *
 * 使用 DOMParser（浏览器）或正则（Node 无 DOM 时）解析 XML。
 */

import isDefined from '@engine/common/isDefined'
import { Score } from '@engine/stream/Score'
import { Part, PartStaff } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { Voice } from '@engine/stream/Voice'
import { tryLayout } from '@engine/registry'
import { fromString as instrumentFromString, instrumentFromMidiProgram, Instrument } from '@engine/instrument'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Pitch } from '@engine/pitch/Pitch'
import { Accidental } from '@engine/pitch/Accidental'
import { Duration } from '@engine/duration/Duration'
import { durationTupleFromTypeDots } from '@engine/duration/Duration'
import { Tie } from '@engine/note/Tie'
import { Lyric, type T_Syllabic } from '@engine/note/Lyric'
import { Clef, TrebleClef, BassClef, AltoClef, TenorClef, PercussionClef, TabClef, Treble8vbClef, Treble8vaClef, Bass8vbClef, Bass8vaClef, GSopranoClef, SopranoClef, MezzoSopranoClef, CBaritoneClef, FBaritoneClef } from '@engine/clef/Clef'
import { KeySignature, Key } from '@engine/key/KeySignature'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'
import { Dynamic } from '@engine/dynamics/Dynamic'
import { Barline } from '@engine/bar/Barline'
import { Repeat } from '@engine/bar/Repeat'
import { Chord } from '@engine/chord/Chord'
import { Beam } from '@engine/beam/Beam'
import { Tuplet } from '@engine/duration/Duration'
import type { Articulation, TechnicalIndication } from '@engine/articulations'
import { Accent, Staccato, Staccatissimo, Tenuto, StrongAccent, DetachedLegato, Stress, Unstress, BreathMark, Caesura, Scoop, Plop, Doit, Falloff, UpBow, DownBow, Harmonic, OpenString, SnapPizzicato, Fingering, DoubleTongue, TripleTongue, Stopped, OrganHeel, OrganToe, HarpFingerNails, HandbellIndication } from '@engine/articulations'
import type { Expression } from '@engine/expressions'
import { Trill, Mordent, InvertedMordent, Turn, InvertedTurn, Shake, Schleifer, Fermata, Tremolo, TremoloSpanner } from '@engine/expressions'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'
import isNumber from 'lodash/isNumber'
import defaultTo from 'lodash/defaultTo'
import { TextExpression, RehearsalMark } from '@engine/expressions'
import { Slur, RepeatBracket, Ottava, Crescendo, Diminuendo, Glissando } from '@engine/spanner/Spanners'
import { SpannerBundle } from '@engine/spanner/Spanners'
import type { Spanner as SpannerType } from '@engine/spanner/Spanner'
import type { GeneralNote } from '@engine/note/GeneralNote'
import type { SongXmlObject } from '@engine/base'
import type { ReactElement } from 'react'
import { PageLayout, SystemLayout, ScoreLayout, StaffLayout, StaffGroup as StaffGroupClass } from '@engine/layout'
import { ArpeggioMark } from '@engine/expressions/Ornaments'
import { TextBox } from '@engine/text'
import { Fraction } from '@engine/common/Fraction'
import { TextStyle } from '@engine/style'
import { Unpitched } from '@engine/note/Unpitched'
import { Spanner as SpannerClass } from '@engine/spanner/Spanner'
import { el } from '@engine/musicxml/renderToXml'
import { DIVISIONS_PER_QUARTER } from '@engine/common/constants'
import { numToIntOrFloat } from '@engine/common'

// 从 import/ 子目录提取的模块级工具（原样搬运，保留原有命名）。
import { MusicXMLImportException } from './import/exceptions'
import {
  type I_XmlNode,
  findChild,
  findChildren,
  findText,
  cleanXmlText,
  getAttr,
  strippedText,
  yesNoToBoolean,
  floatOrIntStr,
  applyFontAttrs,
  setAttributeFromTagText,
  parseXml,
} from './import/xmlUtils'
import {
  MX_ACCIDENTAL_NAME_MAP,
  CHORD_ALIASES,
  STYLE_NUMERIC_FIELDS,
  musicXMLTypeToType,
  xmlKindToKindStr,
  clefFromSign,
  clefFromString,
  fifthsToTonic,
} from './import/importHelpers'

// 重新导出，保持公共 API 兼容（外部若直接从此文件导入）。
export { MusicXMLImportException } from './import/exceptions'
export { parseXml } from './import/xmlUtils'
export type { I_XmlNode } from './import/xmlUtils'

// MeasureParser 无状态 style/print 辅助（已外提到 measureParser/styleHelpers.ts）。
import {
  setStyleAttributes,
  setPosition,
  setFont,
  setPrintStyle,
  setPrintStyleAlign,
  setTextFormatting,
  setLineStyle,
  setPlacement,
  setColor,
  setPrintObject,
  setEditorial,
  getStaffNumber,
} from './measureParser/styleHelpers'
// MeasureParser 时值解析（已外提到 measureParser/classFn/xmlToDuration.ts）。
import { xmlToDuration, xmlToTuplets } from './measureParser/classFn/xmlToDuration'
// MeasureParser note 解析（已外提到 measureParser/classFn/parseNote.ts）。
import { parseNote, parseNoteExtras } from './measureParser/classFn/parseNote'
// MeasureParser notations 解析（已外提到 measureParser/classFn/parseNotations.ts）。
import {
  parseNotations,
  xmlOneSpanner,
  xmlArticulationToSongXml,
  xmlTechnicalToSongXml,
  xmlOrnamentToSongXml,
} from './measureParser/classFn/parseNotations'
// MeasureParser direction 解析（已外提到 measureParser/classFn/parseDirection.ts）。
import {
  parseDirection,
  xmlDirectionTypeToSpanners,
  xmlToTempoIndication,
  setSound,
  setSoundTempo,
  xmlToTextExpression,
  xmlToRehearsalMark,
  xmlToWords,
  setDynamicsDirection,
  xmlSound,
} from './measureParser/classFn/parseDirection'
// MeasureParser barline 解析（已外提到 measureParser/classFn/parseBarline.ts）。
import { parseBarline, xmlToRepeat, xmlToBarline } from './measureParser/classFn/parseBarline'
// MeasureParser harmony 解析（已外提到 measureParser/classFn/parseHarmony.ts）。
import {
  parseHarmony,
  xmlToChordSymbol,
  xmlHarmony,
  insertCoreAndRef,
  xmlToOffset,
  xmlTransposeToInterval,
} from './measureParser/classFn/parseHarmony'
// MeasureParser attributes 解析（已外提到 measureParser/classFn/parseAttributes.ts）。
import {
  parseAttributes,
  nonTraditionalKeySignature,
  mxKeyOctaves,
  xmlToClef,
  handleClef,
  xmlToKeySignature,
  handleKeySignature,
  xmlToTimeSignature,
  handleTimeSignature,
  xmlStaffLayoutFromStaffDetails,
  handleStaffDetails,
  handleMeasureStyle,
} from './measureParser/classFn/parseAttributes'
// MeasureParser note 微方法（已外提到 measureParser/classFn/noteHelpers.ts）。
import {
  xmlToAccidental,
  xmlToPitch,
  xmlToRest,
  xmlToUnpitched,
  xmlToLyric,
  xmlToBeam,
  xmlToBeams,
  xmlGraceToGrace,
  xmlToTremolo,
} from './measureParser/classFn/noteHelpers'
// MeasureParser 通用微方法（已外提到 measureParser/classFn/measureUtils.ts）。
import {
  parseMeasureNumbers,
  synchronizeIds,
  setAttributeFromAttribute,
} from './measureParser/classFn/measureUtils'

/**
 * MusicXmlParser（  L751 MusicXmlParser）。
 *
 * 入口：{@link parseXmlText}，接收 MusicXML 字符串，返回 Score。
 */
export class MusicXmlParser {
  static className = 'MusicXmlParser'
  score: Score
  mxScorePartDict: Record<string, I_XmlNode> = {}
  /**
   * 全局 spanner 容器。
   *
   * 跨 part 共享，供 slur/wedge/ottava/ending 的 start/stop 配对。
   * 由 PartParser/MeasureParser 透传引用，解析结束后把完成的 spanner 收集进 part。
   */
  spannerBundle: SpannerBundle = new SpannerBundle()

  constructor() {
    this.score = new Score()
  }

  /**
   * 从 XML 字符串解析为 Score。
   */
  parseXmlText(xmlText: string): Score {
    const root = parseXml(xmlText)
    if (root.tagName !== 'score-partwise') {
      throw new MusicXMLImportException(`Cannot parse MusicXML files not in score-partwise. Root tag was '${root.tagName}'`)
    }
    this.xmlRootToScore(root, this.score)
    return this.score
  }

  /**
   * 解析 <score-partwise> 根元素。
   */
  xmlRootToScore(mxScore: I_XmlNode, s: Score): void {
    // 1. metadata
    const md = this.xmlMetadata(mxScore)
    if (isDefined(md)) {
      ;(s as unknown as { title: string }).title = md
    }

    // 1b. identification → 完整 metadata
    const mxIdentification = findChild(mxScore, 'identification')
    if (isDefined(mxIdentification)) {
      // creator 角色解析
      const creators = findChildren(mxIdentification, 'creator')
      for (const creator of creators) {
        const type = defaultTo(getAttr(creator, 'type'), 'composer')
        const name = defaultTo(creator.textContent?.trim(), '')
        if (type === 'composer') {
          ;(s as unknown as { composer: string }).composer = name
        } else if (type === 'lyricist') {
          ;(s as unknown as { lyricist: string }).lyricist = name
        } else if (type === 'arranger') {
          ;(s as unknown as { arranger: string }).arranger = name
        } else if (type === 'transcriber') {
          ;(s as unknown as { translator: string }).translator = name
        } else if (type === 'poet') {
          ;(s as unknown as { lyricist: string }).lyricist = name
        }
      }
      // rights → copyright
      const mxRights = findChildren(mxIdentification, 'rights')
      if (mxRights.length > 0) {
        const rightsText = defaultTo(mxRights[0].textContent?.trim(), '')
        ;(s as unknown as { copyright: string }).copyright = rightsText
      }
      // encoding → supports
      const mxEncoding = findChild(mxIdentification, 'encoding')
      if (isDefined(mxEncoding)) {
        const mxEncoder = findChild(mxEncoding, 'software')
        if (isDefined(mxEncoder) && isDefined(mxEncoder.textContent)) {
          ;(s as unknown as { software: string }).software = mxEncoder.textContent
        }
        const mxSupports = findChildren(mxEncoding, 'supports')
        for (const mxSupport of mxSupports) {
          const attr5 = getAttr(mxSupport, 'element')
          const attrVal = getAttr(mxSupport, 'value')
          if (attr5 === 'new-system' && attrVal === 'yes') {
            ;(s as unknown as { definesExplicitSystemBreaks: boolean }).definesExplicitSystemBreaks = true
          }
          if (attr5 === 'new-page' && attrVal === 'yes') {
            ;(s as unknown as { definesExplicitPageBreaks: boolean }).definesExplicitPageBreaks = true
          }
        }
      }
      // miscellaneous-field
      const mxMisc = findChild(mxIdentification, 'miscellaneous')
      if (isDefined(mxMisc)) {
        for (const mxMiscField of findChildren(mxMisc, 'miscellaneous-field')) {
          const fieldName = getAttr(mxMiscField, 'name')
          if (isDefined(fieldName)) {
            const fieldValue = defaultTo(mxMiscField.textContent, '')
            // 存储到 score 的自定义字段
            ;(s as unknown as Record<string, unknown>)[`_misc_${fieldName}`] = fieldValue
          }
        }
      }
    }

    // 1c. credit → TextBox
    this.parseCredits(mxScore, s)

    // 2. part-list
    this.parsePartList(mxScore)

    // 3. parts
    const parts = findChildren(mxScore, 'part')
    for (const mxPart of parts) {
      const partId = defaultTo(getAttr(mxPart, 'id'), Object.keys(this.mxScorePartDict)[0])
      if (isNil(partId)) continue
      const mxScorePart = this.mxScorePartDict[partId]
      const part = this.xmlPartToPart(mxPart, mxScorePart)
      if (isDefined(part)) {
        s.append(part)
      }
    }

    // 4. <defaults> → ScoreLayout + page-layout + system-layout
    const mxDefaults = findChild(mxScore, 'defaults')
    if (isDefined(mxDefaults)) {
      const mxScaling = findChild(mxDefaults, 'scaling')
      if (isDefined(mxScaling)) {
        const scoreLayout = new ScoreLayout()
        const millimeters = findText(mxScaling, 'millimeters')
        const tenths = findText(mxScaling, 'tenths')
        if (isDefined(millimeters) && isDefined(tenths)) {
          ;(scoreLayout as unknown as { scalingMillimeters: number }).scalingMillimeters = parseFloat(millimeters)
          ;(scoreLayout as unknown as { scalingTenths: number }).scalingTenths = parseFloat(tenths)
        }
        s.insert(0, scoreLayout as never)
      }
      // page-layout
      const mxPageLayout = findChild(mxDefaults, 'page-layout')
      if (isDefined(mxPageLayout)) {
        const pl = new PageLayout()
        const pageHeight = findText(mxPageLayout, 'page-height')
        const pageWidth = findText(mxPageLayout, 'page-width')
        if (isDefined(pageHeight)) {
          ;(pl as unknown as { pageHeight: number }).pageHeight = parseFloat(pageHeight)
        }
        if (isDefined(pageWidth)) {
          ;(pl as unknown as { pageWidth: number }).pageWidth = parseFloat(pageWidth)
        }
        s.insert(0, pl as never)
      }
      // system-layout
      const mxSystemLayout = findChild(mxDefaults, 'system-layout')
      if (isDefined(mxSystemLayout)) {
        const sl = new SystemLayout()
        const sysDistance = findText(mxSystemLayout, 'system-distance')
        const topSysDistance = findText(mxSystemLayout, 'top-system-distance')
        if (isDefined(sysDistance)) {
          ;(sl as unknown as { systemDistance: number }).systemDistance = parseFloat(sysDistance)
        }
        if (isDefined(topSysDistance)) {
          ;(sl as unknown as { topSystemDistance: number }).topSystemDistance = parseFloat(topSysDistance)
        }
        s.insert(0, sl as never)
      }
      // appearance
      // music-font / word-font / lyric-font / lyric-language
      this.styleFromXmlDefaults(mxDefaults, s)
    }

    // 5. part-groups → StaffGroup spanners
    for (const pg of this.partGroupList) {
      if (pg.partIds.length < 2) continue  // 仅多 part 的 group 才创建 StaffGroup
      // 找到的 Part 对象
      const groupedParts = pg.partIds
        .map(id => s.getElementsByClass('Part' as never).find((p: unknown) =>
          (p as { id?: string }).id === id))
        .filter(p => isDefined(p))
      if (groupedParts.length >= 2) {
        // 创建 StaffGroup spanner（registry，避免循环依赖）
        const StaffGroupMod = tryLayout()
        if (isDefined(StaffGroupMod)) {
          // 读取 group-name/group-symbol
          const sg = new StaffGroupMod.StaffGroup(groupedParts as unknown as SongXmlObject[])
          if (isDefined(pg.groupName)) {
            ;(sg as unknown as { name?: string }).name = pg.groupName
          }
          if (isDefined(pg.groupSymbol)) {
            ;(sg as unknown as { symbol?: string }).symbol = pg.groupSymbol
          }
          ;(sg as unknown as { style?: { hideObjectOnPrint?: boolean } }).style = { hideObjectOnPrint: true }
          s.insert(0, sg as never)
        }
      }
    }
  }

  /** 从 <score-partwise> 提取 metadata（已外提到 classFn/scoreMeta.ts）。 */
  xmlMetadata(mxScore: I_XmlNode): string | undefined {
    return xmlMetadata(mxScore)
  }

  /** <credit> → TextBox（已外提到 classFn/scoreMeta.ts）。 */
  xmlCreditToTextBox(mxCredit: I_XmlNode): TextBox {
    return xmlCreditToTextBox(mxCredit)
  }

  /** <defaults> → ScoreLayout（已外提，纯函数）。 */
  xmlDefaultsToScoreLayout(mxDefaults: I_XmlNode): ScoreLayout {
    return xmlDefaultsToScoreLayout(mxDefaults)
  }

  /** <defaults> appearance/font → score.style（已外提）。 */
  styleFromXmlDefaults(mxDefaults: I_XmlNode, score: Score): void {
    styleFromXmlDefaults(mxDefaults, score)
  }

  /** <appearance> line-width/note-size/distance（已外提，纯函数）。 */
  xmlAppearanceToStyle(
    mxAppearance: I_XmlNode,
    stStyle: { lineWidths: Array<[string, number]>; noteSizes: Array<[string, number]>; distances: Array<[string, number]>; otherAppearances: Array<[string, string]> },
  ): void {
    xmlAppearanceToStyle(mxAppearance, stStyle)
  }

  /** partGroup 列表。 */
  partGroupList: PartGroup[] = []

  /**
   * 解析 <part-list>。
   * 含 <part-group type="start/stop"> → PartGroup 对象跟踪。
   */
  parsePartList(mxScore: I_XmlNode): void {
    const mxPartList = findChild(mxScore, 'part-list')
    if (isNil(mxPartList)) return
    const openPartGroups: PartGroup[] = []
    for (const child of mxPartList.children) {
      if (child.tagName === 'score-part') {
        const partId = getAttr(child, 'id')
        if (isDefined(partId)) {
          this.mxScorePartDict[partId] = child
          // 添加到所有打开的 part-group
          for (const pg of openPartGroups) {
            pg.add(partId)
          }
        }
      } else if (child.tagName === 'part-group') {
        const pgType = getAttr(child, 'type')
        const pgNumber = parseInt(defaultTo(getAttr(child, 'number'), '1'), 10)
        if (pgType === 'start') {
          const pg = new PartGroup(child)
          this.partGroupList.push(pg)
          openPartGroups.push(pg)
        } else if (pgType === 'stop') {
          // 移除匹配 number 的 openPartGroups
          for (let i = openPartGroups.length - 1; i >= 0; i--) {
            if (openPartGroups[i].number === pgNumber) {
              openPartGroups.splice(i, 1)
            }
          }
        }
      }
    }
  }

  /**
   * 解析 <part>。
   * 含 score-part 的 part-name/part-abbreviation/score-instrument/midi-instrument。
   */
  xmlPartToPart(mxPart: I_XmlNode, mxScorePart?: I_XmlNode): Part | undefined {
    const partId = defaultTo(getAttr(mxPart, 'id'), 'P1')
    // 解析 score-part 属性
    const sp = isNil(mxScorePart) ? undefined : this.parseScorePart(mxScorePart)
    const partName = isNil(sp) ? undefined : sp.partName
    const part = new Part({ id: partId, name: partName })

    // part-abbreviation
    if (isDefined(sp) && isDefined(sp.partAbbreviation)) {
      ;(part as unknown as { abbreviation: string }).abbreviation = sp.partAbbreviation
    }

    // part-name / part-abbreviation 的 print-object="no"
    if (isDefined(sp)) {
      if (!sp.printPartName) {
        ;(part.style as unknown as { printPartName: boolean }).printPartName = false
      }
      if (!sp.printPartAbbreviation) {
        ;(part.style as unknown as { printPartAbbreviation: boolean }).printPartAbbreviation = false
      }
    }

    // score-instrument + midi-instrument → Instrument
    // 仅在有 score-instrument 或 midi-instrument 时才创建并插入（避免空 Instrument 干扰元素排序）
    if (isDefined(mxScorePart)) {
      const mxScoreInstr = findChild(mxScorePart, 'score-instrument')
      const mxMidiInstr = findChild(mxScorePart, 'midi-instrument')
      if (isDefined(mxScoreInstr) || isDefined(mxMidiInstr)) {
        const inst = this.getDefaultInstrument(mxScorePart, part)
        if (isDefined(inst)) {
          part.insert(0, inst as never)
        }
      }
    }

    const parser = new PartParser(mxPart, part, this.spannerBundle, this)
    parser.parse()
    // separateOutPartStaves 已在 parse 内调用（多 staff 时直接把 PartStaff 插入 score
    // 并置 appendToScoreAfterParse=false）；单 staff 时返回原 part 由调用方 append。
    return parser.appendToScoreAfterParse ? part : undefined
  }

  /** <score-instrument>/<midi-instrument> → Instrument（已外提，纯函数）。 */
  private getDefaultInstrument(mxScorePart: I_XmlNode, part: Part): Instrument | undefined {
    return getDefaultInstrument(mxScorePart, part)
  }

  /** 解析 <credit> → TextBox（已外提到 classFn/scoreMeta.ts）。 */
  parseCredits(mxScore: I_XmlNode, score: Score): void {
    parseCredits(mxScore, score)
  }

  /** 解析 <score-part>（已外提到 classFn/scoreMeta.ts）。 */
  parseScorePart(mxScorePartNd: I_XmlNode): {
    partName: string | undefined
    partAbbreviation: string | undefined
    printPartName: boolean
    printPartAbbreviation: boolean
    partId: string | undefined
  } {
    return parseScorePart(mxScorePartNd)
  }
}

// PartGroup 已外提到 partParser/PartGroup.ts。
import { PartGroup } from './partParser/PartGroup'
export { PartGroup } from './partParser/PartGroup'
// MusicXmlParser 无状态 score-meta 方法（已外提到 musicXmlParser/classFn/scoreMeta.ts）。
import {
  xmlMetadata,
  xmlCreditToTextBox,
  xmlDefaultsToScoreLayout,
  xmlAppearanceToStyle,
  styleFromXmlDefaults,
  parseScorePart,
  getDefaultInstrument,
  parseCredits,
} from './musicXmlParser/classFn/scoreMeta'

// PartParser 已外提到 partParser/PartParser.ts。
// PartParser.parse 内 new MeasureParser（值导入，来自本文件 re-export）
// MusicXmlParser.xmlPartToPart 内 new PartParser（值导入，来自 partParser）。
// 两处都是方法内调用，ES module 按需求值，循环依赖安全。
import { PartParser } from './partParser/PartParser'
export { PartParser } from './partParser/PartParser'

/**
 * MeasureParser（  L2373 MeasureParser）。
 *
 * <measure> → Measure，遍历内部元素（attributes/note/direction/barline）。
 */
export class MeasureParser {
  static className = 'MeasureParser'
  mxMeasure: I_XmlNode
  /** spanner 容器（从 PartParser 透传*/
  spannerBundle: SpannerBundle
  /** 父 PartParser，用于共享 lastClefs/lastDivisions 等。 */
  parent: PartParser | undefined
  /**
   * 上一个解析的音符。
   * 用于 direction 中的 wedge/ottava stop 端绑定结束锚点。
   */
  nLast: GeneralNote | undefined
  /**
   * divisions（每四分音符的 tick 数
   * 由 parseAttributes 从 <divisions> 读取，用于 <offset> 等换算。
   */
  divisions = DIVISIONS_PER_QUARTER
  /**
   * 移调半音数。
   * 由 parseAttributes 从 <transpose> 的 chromatic + octave-change 计算。
   * 用于 toSoundingPitch/toWrittenPitch。
   */
  transposition = 0
  /**
   * 移调自然音数。
   * 与 transposition（chromatic）配合，构成完整 Interval 语义。
   */
  transpositionDiatonic = 0
  /**
   * 谱表数量。
   * 由 parseAttributes 从 <staves> 读取，用于多 staff 支持。
   */
  staves = 1
  /** 当前活跃的 <attributes> 元素。 */
  activeAttributes: I_XmlNode | undefined
  /**
   * staffReference：按 staff number 索引的元素列表
   * 。
   * 用于多 staff 谱的元素关联。
   */
  staffReference: Record<number, SongXmlObject[]> = {}
  /**
   * 活跃连音列表。
   * 按 tuplet number（1-6）索引，用于嵌套连音解析。
   * activeTuplets[0] 是无 number 属性的默认槽。
   */
  activeTuplets: (Tuplet | undefined)[] = new Array(8).fill(undefined)
  /** voice 索引集合。 */
  voiceIndices: Set<string> = new Set()
  /** 是否使用多 voice。 */
  useVoices = false
  /** voice id → Voice 对象映射。 */
  voicesById: Record<string, Voice> = {}

  constructor(mxMeasure: I_XmlNode, spannerBundle: SpannerBundle = new SpannerBundle()) {
    this.mxMeasure = mxMeasure
    this.spannerBundle = spannerBundle
  }

  /**
   * 解析 voice 信息。
   *
   * 扫描所有 <note>/<forward> 的 <voice> 子元素，收集 voice 索引集合。
   * 若有 >1 个 voice，为每个 voice 创建 Voice 对象插入 measure。
   */
  updateVoiceInformation(measure: Measure): void {
    for (const tag of ['note', 'forward'] as const) {
      for (const mxn of findChildren(this.mxMeasure, tag)) {
        const voiceEl = findChild(mxn, 'voice')
        if (isDefined(voiceEl) && isDefined(voiceEl.textContent) && voiceEl.textContent.trim() !== '') {
          this.voiceIndices.add(voiceEl.textContent.trim())
        }
      }
    }
    if (this.voiceIndices.size > 1) {
      for (const vIndex of [...this.voiceIndices].sort()) {
        const v = new Voice(parseInt(vIndex, 10) || 1)
        ;(v as unknown as { id: string }).id = vIndex
        measure.insert(0, v as never)
        this.voicesById[vIndex] = v
      }
      this.useVoices = true
    }
  }

  parse(): Measure | undefined {
    // parseMeasureAttributes
    // implicit 属性
    const implicit = getAttr(this.mxMeasure, 'implicit')
    const measure = new Measure()

    // parseMeasureNumbers
    const mNumRaw = getAttr(this.mxMeasure, 'number')
    const mNumMatch = mNumRaw?.match(/^(\d+)(.*)$/)
    if (isDefined(mNumMatch)) {
      measure.number = parseInt(mNumMatch[1], 10)
      if (mNumMatch[2]) measure.numberSuffix = mNumMatch[2]
    } else if (isDefined(mNumRaw) && mNumRaw.match(/^X(\d+)$/)) {
      // Finale unnumbered measures: X1, X2 → number=1, suffix='X'
      const xMatch = mNumRaw.match(/^X(\d+)$/)
      measure.number = parseInt(xMatch![1], 10)
      measure.numberSuffix = 'X'
    } else {
      measure.number = 1
    }

    // implicit="yes" → showNumber=NEVER
    if (implicit === 'yes') {
      ;(measure as unknown as { showNumber: string }).showNumber = 'never'
    }

    // width 属性
    const widthAttr = getAttr(this.mxMeasure, 'width')
    if (isDefined(widthAttr)) {
      const width = parseFloat(widthAttr)
      if (!isNaN(width)) {
        ;(measure as unknown as { layoutWidth: number }).layoutWidth = width
      }
    }

    // updateVoiceInformation
    // 扫描 <voice> 元素，若多 voice 则创建 Voice 子 Stream
    this.updateVoiceInformation(measure)

    let measureOffset = 0

    /**
     * 插入元素到 measure 或正确的 voice。
     * useVoices 时，根据元素的 voice 属性路由到 Voice 子 Stream。
     */
    const currentVoice = (): Voice | undefined => {
      if (!this.useVoices) return undefined
      // 取最后一个累积和弦的 voice
      if (chordAccum.length > 0) {
        const v = (chordAccum[0] as unknown as { voice?: number }).voice
        if (isDefined(v)) return this.voicesById[String(v)]
      }
      return undefined
    }
    const insertEl = (offset: number, el: SongXmlObject): void => {
      const v = currentVoice()
      if (isDefined(v)) {
        v.insert(offset, el as never)
      } else {
        measure.insert(offset, el as never)
      }
    }

    /**
     * 累积中的和弦音符。
     * MusicXML 约定：和弦首音无 <chord/> 标记，后续音带 <chord/>。
     * 因此非和弦音符先暂存到 pendingNote，仅当下一个音符不是和弦成员时才提交。
     */
    let chordAccum: Note[] = []

    /** 把累积的和弦音符收尾为 Chord 或单个 Note 并插入。 */
    const flushChord = () => {
      if (chordAccum.length === 0) return
      const ql = chordAccum[0].quarterLength
      if (chordAccum.length === 1) {
        const n = chordAccum[0]
        n.offset = measureOffset
        insertEl(measureOffset, n)
      } else {
        const pitches = chordAccum.map(n => n.pitch.nameWithOctave)
        // 用首音的 Duration 对象（保留 cooked type/dots/unlinked，）
        const chord = new Chord(pitches)
        chord.duration = chordAccum[0].duration
        // 合并 articulations/expressions/tie（取首音）
        chord.tie = chordAccum[0].tie
        chord.offset = measureOffset
        insertEl(measureOffset, chord)
      }
      chordAccum = []
      measureOffset += Number(ql)
    }

    for (const child of this.mxMeasure.children) {
      if (child.tagName === 'attributes') {
        this.parseAttributes(child, measure)
      } else if (child.tagName === 'note') {
        const isChord = isDefined(findChild(child, 'chord'))
        const note = this.parseNote(child)
        if (isNil(note)) continue
        //
        this.addToStaffReference(child, note as unknown as SongXmlObject)

        if (isChord) {
          // 和弦成员：累积（仅 Note 可入和弦）
          if (note instanceof Note) {
            chordAccum.push(note)
          }
        } else {
          // 非和弦音符：先收尾之前的和弦/音符
          flushChord()
          // 暂存当前音符（可能成为和弦首音，仅 Note 可入和弦）
          if (note instanceof Note) {
            chordAccum = [note]
          } else {
            // Rest 等：直接插入（通过 insertEl 支持 voice 路由）
            note.offset = measureOffset
            insertEl(measureOffset, note)
            measureOffset += Number(note.quarterLength)
          }
          // 记录最后解析的音符 + 释放 pending spanner。
          // direction 中的 wedge/ottava 先于起始音出现
          // 待起始音到达时通过 freePending 绑定（insertFirst 到 spanner 最前）。
          this.nLast = note
          this.spannerBundle.freePendingSpannedElementAssignment(note as unknown as SongXmlObject)
        }
      } else if (child.tagName === 'direction') {
        flushChord()
        const dirs = this.parseDirection(child)
        // <offset>
        const mxDirOffset = findChild(child, 'offset')
        let dirOffset = 0
        if (isDefined(mxDirOffset) && isDefined(mxDirOffset.textContent)) {
          const offsetVal = parseInt(mxDirOffset.textContent, 10)
          if (!isNaN(offsetVal)) {
            dirOffset = offsetVal / this.divisions
          }
        }
        const insertOffset = measureOffset + dirOffset
        for (const dir of dirs) {
          dir.offset = insertOffset
          measure.insert(insertOffset, dir)
        }
      } else if (child.tagName === 'backup') {
        flushChord()
        const duration = findText(child, 'duration')
        if (isDefined(duration)) {
          measureOffset = Math.max(0, measureOffset - parseInt(duration, 10) / 10080)
        }
      } else if (child.tagName === 'forward') {
        flushChord()
        const duration = findText(child, 'duration')
        if (isDefined(duration)) {
          measureOffset += parseInt(duration, 10) / 10080
        }
      } else if (child.tagName === 'barline') {
        flushChord()
        this.parseBarline(child, measure)
      } else if (child.tagName === 'harmony') {
        flushChord()  // 确保 measureOffset 已推进到当前播放位置
        //
        this.xmlHarmony(child, measure, measureOffset)
      } else if (child.tagName === 'print') {
        // <print> 布局解析
        const mxPageLayout = findChild(child, 'page-layout')
        const mxSystemLayout = findChild(child, 'system-layout')
        if (isDefined(mxPageLayout)) {
          // page-height/page-width
          const pl = new PageLayout()
          const pageHeight = findText(mxPageLayout, 'page-height')
          const pageWidth = findText(mxPageLayout, 'page-width')
          if (isDefined(pageHeight)) {
            ;(pl as unknown as { pageHeight: number }).pageHeight = parseFloat(pageHeight)
          }
          if (isDefined(pageWidth)) {
            ;(pl as unknown as { pageWidth: number }).pageWidth = parseFloat(pageWidth)
          }
          measure.insert(0, pl as never)
        }
        if (isDefined(mxSystemLayout)) {
          // system-distance/top-system-distance
          const sl = new SystemLayout()
          const sysDistance = findText(mxSystemLayout, 'system-distance')
          const topSysDistance = findText(mxSystemLayout, 'top-system-distance')
          if (isDefined(sysDistance)) {
            ;(sl as unknown as { systemDistance: number }).systemDistance = parseFloat(sysDistance)
          }
          if (isDefined(topSysDistance)) {
            ;(sl as unknown as { topSystemDistance: number }).topSystemDistance = parseFloat(topSysDistance)
          }
          measure.insert(0, sl as never)
        }
      } else if (child.tagName === 'sound') {
        // <sound tempo="...">
        // MuseScore 4 用 <sound> 编码速度，需转为 MetronomeMark
        const tempoAttr = getAttr(child, 'tempo')
        if (isDefined(tempoAttr)) {
          const qpm = parseFloat(tempoAttr)
          if (!isNaN(qpm) && qpm > 0) {
            const mm = new MetronomeMark({ number: qpm })
            mm.offset = measureOffset
            measure.insert(measureOffset, mm as never)
          }
        }
      }
      // staff-details / measure-style / part-symbol 在 <attributes> 内
      // 由 parseAttributes 处理
    }
    // 收尾剩余的和弦音符
    flushChord()

    return measure
  }

  /** 解析 <attributes>（已外提到 classFn/parseAttributes.ts）。 */
  parseAttributes(mxAttributes: I_XmlNode, measure: Measure): void {
    parseAttributes(this, mxAttributes, measure)
  }

  /** 解析非传统调号（已外提，纯函数）。 */
  nonTraditionalKeySignature(mxKey: I_XmlNode): KeySignature {
    return nonTraditionalKeySignature(mxKey)
  }

  /** 处理 <key-octave>（已外提，纯函数）。 */
  mxKeyOctaves(mxKey: I_XmlNode, ks: KeySignature): void {
    mxKeyOctaves(mxKey, ks)
  }

  /** 解析连音（已外提到 classFn/xmlToDuration.ts）。 */
  xmlToTuplets(mxNote: I_XmlNode, typeText: string, dots: number): Tuplet[] {
    return xmlToTuplets(this, mxNote, typeText, dots)
  }

  /** 解析 <note>（已外提到 classFn/parseNote.ts）。 */
  parseNote(mxNote: I_XmlNode): Note | Rest | Chord | undefined {
    return parseNote(this, mxNote)
  }

  /** 把 <note> 时值翻译成 Duration（已外提到 classFn/xmlToDuration.ts）。 */
  xmlToDuration(mxNote: I_XmlNode): Duration {
    return xmlToDuration(this, mxNote)
  }

  /** 解析 note 额外属性（已外提到 classFn/parseNote.ts，纯函数）。 */
  private parseNoteExtras(mxNote: I_XmlNode, note: Note, typeText: string | undefined, dots: number): void {
    parseNoteExtras(mxNote, note, typeText, dots)
  }


  /**
   * 将元素加入 staffReference。
   */
  addToStaffReference(mxObject: I_XmlNode | undefined, scoreObj: SongXmlObject): void {
    const staffNumber = getStaffNumber(mxObject)
    if (staffNumber === 0) return  // NO_STAFF_ASSIGNED → 不加入
    if (isNil(this.staffReference[staffNumber])) {
      this.staffReference[staffNumber] = []
    }
    this.staffReference[staffNumber].push(scoreObj)
    // 汇总到 PartParser
    if (isDefined(this.parent)) {
      if (isNil(this.parent.allStaffReferences[staffNumber])) {
        this.parent.allStaffReferences[staffNumber] = []
      }
      this.parent.allStaffReferences[staffNumber].push(scoreObj)
    }
  }

  /** <accidental> → Accidental（已外提到 classFn/noteHelpers.ts，纯函数）。 */
  xmlToAccidental(mxAccidentalNd: I_XmlNode): Accidental {
    return xmlToAccidental(mxAccidentalNd)
  }

  /** <pitch> → step/octave/alter（已外提，纯函数）。 */
  xmlToPitch(mxNote: I_XmlNode): { step: string; octave: number | undefined; alter: number | undefined } | undefined {
    return xmlToPitch(mxNote)
  }

  /** <note><rest> → Rest（已外提到 classFn/noteHelpers.ts）。 */
  xmlToRest(mxNote: I_XmlNode): Rest {
    return xmlToRest(this, mxNote)
  }

  /** <unpitched> → Unpitched（已外提，纯函数）。 */
  xmlToUnpitched(mxNote: I_XmlNode): Unpitched {
    return xmlToUnpitched(mxNote)
  }

  /**
   * `<note>` 分发器。
   * 根据 chord/rest/pitch/unpitched 分发到相应解析。
   * 当前 parseNote 已内联此逻辑；此方法提供等价的入口。
   */
  xmlToNote(mxNote: I_XmlNode): Note | Rest | Chord | undefined {
    return this.parseNote(mxNote)
  }

  /** <lyric> → Lyric（已外提，纯函数）。 */
  xmlToLyric(mxLyric: I_XmlNode): Lyric | undefined {
    return xmlToLyric(mxLyric)
  }

  /** 解析 <notations>（已外提到 classFn/parseNotations.ts）。 */
  parseNotations(mxNotations: I_XmlNode, note: Note): void {
    parseNotations(this.spannerBundle, mxNotations, note)
  }

  /** 单个 spanner 元素解析（已外提到 classFn/parseNotations.ts）。 */
  private xmlOneSpanner(
    mxObj: I_XmlNode,
    target: SongXmlObject | undefined,
    className: string,
    spannerCtor: new () => SpannerType,
    allowDuplicateIds = false,
  ): SpannerType {
    return xmlOneSpanner(this.spannerBundle, mxObj, target, className, spannerCtor, allowDuplicateIds)
  }

  /** XML tag → Articulation（已外提到 classFn/parseNotations.ts，纯函数）。 */
  private xmlArticulationToSongXml(tag: string): Articulation | undefined {
    return xmlArticulationToSongXml(tag)
  }

  /** XML tag → TechnicalIndication（已外提，纯函数）。 */
  private xmlTechnicalToSongXml(tag: string): TechnicalIndication | undefined {
    return xmlTechnicalToSongXml(tag)
  }

  /** XML tag → Ornament/Expression（已外提，纯函数）。 */
  private xmlOrnamentToSongXml(tag: string): Expression | undefined {
    return xmlOrnamentToSongXml(tag)
  }

  /** 解析 <direction>（已外提到 classFn/parseDirection.ts）。 */
  parseDirection(mxDirection: I_XmlNode): SongXmlObject[] {
    return parseDirection(this, mxDirection)
  }

  /** 把 <metronome> 转 MetronomeMark（已外提，纯函数）。 */
  xmlToTempoIndication(mxMetronome: I_XmlNode, placement: 'above' | 'below' | undefined): MetronomeMark {
    return xmlToTempoIndication(mxMetronome, placement)
  }

  /** <sound> → 对象（已外提，纯函数）。 */
  setSound(mxSound: I_XmlNode, mxDir: I_XmlNode | undefined): MetronomeMark | undefined {
    return setSound(mxSound, mxDir)
  }

  /** <sound tempo> → MetronomeMark（已外提，纯函数）。 */
  setSoundTempo(mxSound: I_XmlNode, mxDir: I_XmlNode | undefined): MetronomeMark | undefined {
    return setSoundTempo(mxSound, mxDir)
  }

  /** <words> → TextExpression（已外提，纯函数）。 */
  xmlToTextExpression(mxWords: I_XmlNode): TextExpression {
    return xmlToTextExpression(mxWords)
  }

  /** <rehearsal> → RehearsalMark（已外提，纯函数）。 */
  xmlToRehearsalMark(mxRehearsal: I_XmlNode): RehearsalMark {
    return xmlToRehearsalMark(mxRehearsal)
  }

  /** <words> → TextExpression 别名（已外提，纯函数）。 */
  xmlToWords(mxWords: I_XmlNode): TextExpression {
    return xmlToWords(mxWords)
  }

  /** <dynamics> 子标记 → Dynamic（已外提，纯函数）。 */
  setDynamicsDirection(mxDir: I_XmlNode, mxDyn: I_XmlNode, mxDirection: I_XmlNode): Dynamic | undefined {
    return setDynamicsDirection(mxDir, mxDyn, mxDirection)
  }

  /** direction-type spanner 解析（已外提到 classFn/parseDirection.ts）。 */
  private xmlDirectionTypeToSpanners(mxObj: I_XmlNode): void {
    xmlDirectionTypeToSpanners(this, mxObj)
  }

  /** 解析 <barline>（已外提到 classFn/parseBarline.ts）。 */
  parseBarline(mxBarline: I_XmlNode, measure: Measure): void {
    parseBarline(this, mxBarline, measure)
  }

  /** <barline><repeat> → Repeat（已外提，纯函数）。 */
  xmlToRepeat(mxBarline: I_XmlNode): Repeat {
    return xmlToRepeat(mxBarline)
  }

  /** <barline> → Barline（已外提，纯函数）。 */
  xmlToBarline(mxBarline: I_XmlNode): Barline {
    return xmlToBarline(mxBarline)
  }

  /** 解析 <harmony>（已外提到 classFn/parseHarmony.ts）。 */
  parseHarmony(mxHarmonyNd: I_XmlNode): SongXmlObject | undefined {
    return parseHarmony(this, mxHarmonyNd)
  }

  /** xmlToChordSymbol 别名（已外提）。 */
  xmlToChordSymbol(mxHarmonyNd: I_XmlNode): SongXmlObject | undefined {
    return xmlToChordSymbol(this, mxHarmonyNd)
  }

  /** 解析 <harmony> 并插入 measure（已外提）。 */
  xmlHarmony(mxHarmonyNd: I_XmlNode, measure: Measure, measureOffset: number): void {
    xmlHarmony(this, mxHarmonyNd, measure, measureOffset)
  }

  /** 插入对象 + staffReference 登记（已外提）。 */
  insertCoreAndRef(offset: number, staffSource: I_XmlNode | undefined, scoreObj: SongXmlObject): void {
    insertCoreAndRef(this, offset, staffSource, scoreObj)
  }

  /** <offset> → quarterLength（已外提）。 */
  xmlToOffset(mxObj: I_XmlNode): number {
    return xmlToOffset(this, mxObj)
  }

  /** <transpose> → semitones/diatonic（已外提，纯函数）。 */
  xmlTransposeToInterval(mxTranspose: I_XmlNode): { semitones: number; diatonic: number } {
    return xmlTransposeToInterval(mxTranspose)
  }

  /** 解析小节号（已外提，纯函数）。 */
  parseMeasureNumbers(mNumRaw?: string): { number: number; suffix: string } | undefined {
    return parseMeasureNumbers(mNumRaw)
  }

  /** 把 <staff-details> 转 StaffLayout 属性（已外提，纯函数）。 */
  xmlStaffLayoutFromStaffDetails(
    mxDetails: I_XmlNode,
    stl: { number: number; hidden?: boolean; staffLines?: number; staffType?: string; staffSize?: number },
  ): void {
    xmlStaffLayoutFromStaffDetails(mxDetails, stl)
  }

  /** 解析 <measure-style>（已外提到 classFn/parseAttributes.ts）。 */
  handleMeasureStyle(mxMeasureStyle: I_XmlNode, measure: Measure): void {
    handleMeasureStyle(this, mxMeasureStyle, measure)
  }

  /** 解析 <staff-details>（已外提，纯函数）。 */
  handleStaffDetails(mxDetails: I_XmlNode, measure: Measure): void {
    handleStaffDetails(mxDetails, measure)
  }

  /** 把 <clef> 转 Clef（已外提，纯函数）。 */
  xmlToClef(mxClef: I_XmlNode): Clef | undefined {
    return xmlToClef(mxClef)
  }

  /** 解析 <clef> 并设到 measure.clef（已外提）。 */
  handleClef(mxClef: I_XmlNode, measure: Measure): void {
    handleClef(this, mxClef, measure)
  }

  /** 把 <key> 转 KeySignature（已外提，纯函数）。 */
  xmlToKeySignature(mxKey: I_XmlNode): KeySignature {
    return xmlToKeySignature(mxKey)
  }

  /** 解析 <key> 并设到 measure.keySignature（已外提）。 */
  handleKeySignature(mxKey: I_XmlNode, measure: Measure): void {
    handleKeySignature(this, mxKey, measure)
  }

  /** 把 <time> 转 TimeSignature（已外提，纯函数）。 */
  xmlToTimeSignature(mxTime: I_XmlNode): TimeSignature | undefined {
    return xmlToTimeSignature(mxTime)
  }

  /** 解析 <time> 并设到 measure.timeSignature（已外提）。 */
  handleTimeSignature(mxTime: I_XmlNode, measure: Measure): void {
    handleTimeSignature(this, mxTime, measure)
  }

  /** <beam> → Beam 信息（已外提，纯函数）。 */
  xmlToBeam(mxBeam: I_XmlNode): { type: string; direction?: string; number: number } {
    return xmlToBeam(mxBeam)
  }

  /** <beam>[] → beams 数组（已外提，纯函数）。 */
  xmlToBeams(mxBeamList: I_XmlNode[]): Array<{ type: string; direction?: string; number: number }> {
    return xmlToBeams(mxBeamList)
  }

  /** <grace> → grace 标记（已外提，纯函数）。 */
  xmlGraceToGrace(mxGrace: I_XmlNode): { isGrace: boolean; slash: boolean; stealTimePrevious: number; stealTimeNext: number; makeTime: number } {
    return xmlGraceToGrace(mxGrace)
  }

  /** <tremolo> → Tremolo 信息（已外提，纯函数）。 */
  xmlToTremolo(mxTremolo: I_XmlNode): { numberOfMarks: number; type: string | undefined } {
    return xmlToTremolo(mxTremolo)
  }

  /** 同步 id 属性（已外提，纯函数）。 */
  synchronizeIds(mxObject: I_XmlNode, scoreObj: { id?: string }): void {
    synchronizeIds(mxObject, scoreObj)
  }

  /** 从 XML 属性设到对象属性（已外提，纯函数）。 */
  setAttributeFromAttribute(scoreObj: Record<string, unknown>, mxObject: I_XmlNode, xmlName: string, attrName: string = xmlName): void {
    setAttributeFromAttribute(scoreObj, mxObject, xmlName, attrName)
  }

  /**
   * 把 `<sound tempo="...">`（在 measure 子元素中独立出现，非 direction 内）转为 MetronomeMark
   * 。
   * MuseScore 4 用 <sound> 编码速度。仅处理 tempo 属性。
   */
  /** <sound> → MetronomeMark（已外提，纯函数）。 */
  xmlSound(mxSoundNd: I_XmlNode): MetronomeMark | undefined {
    return xmlSound(mxSoundNd)
  }
}

