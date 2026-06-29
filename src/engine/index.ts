// ============================================================================
// songxml engine 引擎统一入口
// 基于 JSX 的乐谱记谱生成器 —— 引擎层
// 外部通过 songxml/engine 导入
// ============================================================================

// ---- Stream 容器 ----
export { Score, Part } from '@engine/stream/Score'
export type { I_ScoreConfig, I_PartConfig, T_KeyConfig, T_TimeConfig, T_ClefConfig } from '@engine/stream/Score'
export { Stream, Measure, Voice, makeNotation } from '@engine/stream'

// ---- 音符 ----
export { Note } from '@engine/note/Note'
export type { I_NoteConfig } from '@engine/note/Note'
export { Rest } from '@engine/note/Rest'
export type { I_RestConfig } from '@engine/note/Rest'
export { Lyric } from '@engine/note/Lyric'
export type { I_LyricConfig, T_Syllabic } from '@engine/note/Lyric'
export { Tie } from '@engine/note/Tie'
export type { T_TieType } from '@engine/note/Tie'

// ---- 和弦 / 连杠 ----
export { Chord } from '@engine/chord/Chord'
export type { I_ChordConfig } from '@engine/chord/Chord'
export { Beam } from '@engine/beam/Beam'
export type { T_BeamMode } from '@engine/beam/Beam'

// ---- 谱号 ----
export {
  Clef, TrebleClef, BassClef, AltoClef, TenorClef,
  Treble8vbClef, Treble8vaClef, PercussionClef, NoClef, TabClef,
} from '@engine/clef/Clef'
export type { I_ClefOptions } from '@engine/clef/Clef'

// ---- 调号 / 拍号 / 速度 ----
export { KeySignature } from '@engine/key/KeySignature'
export type { I_KeySignatureConfig } from '@engine/key/KeySignature'
export { Key } from '@engine/key/KeySignature'
export type { I_KeyConfig } from '@engine/key/KeySignature'
export { TimeSignature } from '@engine/meter/TimeSignature'
export type { I_TimeSignatureConfig } from '@engine/meter/TimeSignature'
export { MetronomeMark } from '@engine/tempo/MetronomeMark'
export type { I_MetronomeMarkConfig, T_BeatUnit } from '@engine/tempo/MetronomeMark'

// ---- 力度 ----
export { Dynamic, DynamicException, dynamicStrFromDecimal } from '@engine/dynamics/Dynamic'
export type { I_DynamicConfig } from '@engine/dynamics/Dynamic'

// ---- 小节线 / 反复 ----
export { Barline } from '@engine/bar/Barline'
export type { T_BarlineType, T_BarlineLocation } from '@engine/bar/Barline'
export { Repeat } from '@engine/bar/Repeat'
export type { T_RepeatDirection } from '@engine/bar/Repeat'

// ---- 装饰法 ----
export {
  Articulation, Staccato, Staccatissimo, Tenuto, Accent, StrongAccent,
  Stress, Unstress, Caesura, BreathMark, DetachedLegato,
  Scoop, Plop, Doit, Falloff,
  UpBow, DownBow, OpenString, SnapPizzicato, Harmonic, Fingering,
} from '@engine/articulations'
export type { I_ArticulationConfig } from '@engine/articulations'

// ---- 表情记号 ----
export {
  Expression, Fermata, RehearsalMark, TextExpression,
  Trill, Mordent, InvertedMordent, Turn, InvertedTurn, Tremolo, ArpeggioMark,
} from '@engine/expressions'
export type { T_ExpressionPlacement } from '@engine/expressions'

// ---- 连接线 ----
export {
  Spanner, Slur, RepeatBracket, Ottava, Line, Glissando,
  MultiMeasureRest, Crescendo, Diminuendo, SpannerBundle,
} from '@engine/spanner'
export type { I_SpannerConfig, T_OttavaType } from '@engine/spanner'

// ---- 序列化器 ----
export { renderToXml, el } from '@engine/musicxml/renderToXml'

// ---- MIDI 导出 ----
export { scoreToMidiBytes, PPQ } from '@engine/midi/midiExport'

// ---- MIDI 导入 ----
export { parseMidiBytes, midiToPitchName } from '@engine/midi/midiImport'

// ---- converter 调度层（parse/parseData/parseFile/write + SubConverter）----
export {
  Converter,
  ConverterMusicXML,
  ConverterMidi,
  ArchiveManager,
  SubConverter,
  parse,
  parseData,
  parseFile,
  write,
  registerSubConverter,
  unregisterSubConverter,
  resetSubConverters,
} from '@engine/converter'

// ---- 音程（Interval）----
export { Interval, IntervalException } from '@engine/interval/Interval'

// ---- 罗马数字和弦（RomanNumeral）----
export { RomanNumeral } from '@engine/roman/RomanNumeral'

// ---- 调性分析（analysis）----
export { analyzeKey } from '@engine/analysis/keyAnalysis'

// ---- 通用延迟注册中心（供 makeBeams/chordify/stripTies 等延迟获取跨层模块/构造函数，避免循环依赖）----
// 详见 src/engine/registry.ts。库被任意入口 import 时即完成全部注册。
import { register } from '@engine/registry'
import * as _beamModule from '@engine/beam/Beam'
import * as _chordModule from '@engine/chord/Chord'
import * as _harmonyModule from '@engine/harmony/ChordSymbol'
import * as _durationModule from '@engine/duration/Duration'
import * as _tieModule from '@engine/note/Tie'
import * as _layoutModule from '@engine/layout'
import { makeNotation, makeBeams } from '@engine/stream/makeNotation'
import { makeAccidentals } from '@engine/stream/makeAccidentals'
import { Voice } from '@engine/stream/Voice'
// 模块命名空间：register 类型会校验签名匹配 RegistryKeyMap
register('beam', _beamModule)
register('chord', _chordModule)
register('harmony', _harmonyModule)
register('duration', _durationModule)
register('tie', _tieModule)
register('layout', _layoutModule)
// 函数
register('makeNotation', makeNotation)
register('makeBeams', makeBeams)
register('makeAccidentals', makeAccidentals)
// 类（Voice 也在 Voice.ts 自注册兜底，见该文件说明）
register('voice', Voice)
