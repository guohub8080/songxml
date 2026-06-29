/**
 * 库级默认值常量。
 *
 * 所有模块共享的默认配置。不还原的：
 * - jupyterImageDpi（Jupyter 专用）
 * - abcVersionDefault（ABC 格式专用）
 * - minIdNumberToConsiderMemoryLocation（freezeThaw 专用）
 * - quantizationQuarterLengthDivisors（MIDI 量化，导入用）
 */

// ---- 标题/软件信息（defaults

/** 默认乐谱标题。 */
export const TITLE = 'SongXML Fragment'

/** 默认作者。 */
export const AUTHOR = 'SongXML'

/** 软件标识（用于 XML encoding 的 software 字段）。 */
export const SOFTWARE = 'SongXML Builder'

/** MusicXML 版本。 */
export const MUSICXML_VERSION = '4.0'

// ---- 拍号默认（defaults

/** 默认拍号分子。 */
export const METER_NUMERATOR = 4

/** 默认拍号分母（文字描述）。 */
export const METER_DENOMINATOR = 'quarter'

/** 默认拍号分母（MusicXML 数字表示）。 */
export const METER_DENOMINATOR_BEAT_TYPE = 4

// ---- offset 精度（defaults

/** offset 分母限制（>CD 轨道精度）。 */
export const LIMIT_OFFSET_DENOMINATOR = 65535

// ---- 音高默认（defaults

/** 默认音名。 */
export const PITCH_STEP = 'C' as const

/** 默认八度。 */
export const PITCH_OCTAVE = 4

// ---- 声部组（defaults

/** 默认声部组名。 */
export const PART_GROUP = 'Part Group'

/** 默认声部组缩写。 */
export const PART_GROUP_ABBREVIATION = 'PG'

// ---- 时值默认（defaults

/** 默认时值类型。 */
export const DURATION_TYPE = 'quarter'

// ---- 乐器默认（defaults

/** 默认乐器名。 */
export const INSTRUMENT_NAME = ''

/** 默认声部名。 */
export const PART_NAME = ''

// ---- 调号默认（defaults

/** 默认调号升降号数。 */
export const KEY_FIFTHS = 0

/** 默认调式。 */
export const KEY_MODE = 'major'

// ---- 谱号默认（defaults

/** 默认谱号 sign。 */
export const CLEF_SIGN = 'G'

/** 默认谱号线。 */
export const CLEF_LINE = 2

// ---- 音符头默认（defaults

/** 无音高打击乐的默认音符头。 */
export const NOTEHEAD_UNPITCHED = 'square'

// ---- divisions / ticks（defaults

/**
 * 每个 quarter 的 divisions 数（defaults
 * = 32 * 3 * 3 * 5 * 7 = 10080
 * 选择此基数使得 128分音符、三连音、五连音、七连音都能整除表示。
 */
export const DIVISIONS_PER_QUARTER = 32 * 3 * 3 * 5 * 7 // 10080

/** MIDI ticks per quarter（defaults*/
export const TICKS_PER_QUARTER = DIVISIONS_PER_QUARTER

/** MIDI 文件起始/结束的 padding ticks（defaults*/
export const TICKS_AT_START = TICKS_PER_QUARTER

// ---- 缩放（defaults

/** MusicXML scaling：毫米数（defaults*/
export const SCALING_MILLIMETERS = 7

/** MusicXML scaling：tenths 数（defaults*/
export const SCALING_TENTHS = 40

// ---- 多小节休止（defaults

/** 多小节休止是否用符号表示（defaults*/
export const MULTI_MEASURE_REST_USE_SYMBOLS = true

/** 多小节休止最大符号数（defaults*/
export const MULTI_MEASURE_REST_MAX_SYMBOLS = 11

// ---- XML 声明（导出用）----

/** MusicXML 文档头部声明。 */
export const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>\n'
