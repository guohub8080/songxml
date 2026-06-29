import type { CaseMeta } from './types'

// 基础
import ScaleCase from './ScaleCase'
import MelodyCase from './MelodyCase'
import ClefsCase from './ClefsCase'
// 时值与小节
import TripletCase from './TripletCase'
import CrossMeasureCase from './CrossMeasureCase'
import TimeChangeCase from './TimeChangeCase'
import BeamingCase from './BeamingCase'
import CompoundMeterCase from './CompoundMeterCase'
import SyncopationCase from './SyncopationCase'
// 临时记号
import AccidentalKeyCase from './AccidentalKeyCase'
import AccidentalRepeatCase from './AccidentalRepeatCase'
import AccidentalCrossCase from './AccidentalCrossCase'
// 记号
import SpannerCase from './SpannerCase'
import ChordCase from './ChordCase'
import ArticulationCase from './ArticulationCase'
import ArticulationsCase from './ArticulationsCase'
import TechnicalCase from './TechnicalCase'
import OrnamentsCase from './OrnamentsCase'
import ExpressionsCase from './ExpressionsCase'
import DynamicChangeCase from './DynamicChangeCase'
import TempoCase from './TempoCase'
import LyricsCase from './LyricsCase'
import TieCase from './TieCase'
import RepeatCase from './RepeatCase'
import OttavaCase from './OttavaCase'
import LineCase from './LineCase'
import GlissandoCase from './GlissandoCase'
// 多声部
import MultiPartCase from './MultiPartCase'
// 综合
import FullCase from './FullCase'

/**
 * 案例注册表。新增案例只需在此数组追加一项。
 * group 用于侧边栏分组。
 */
export const CASES: CaseMeta[] = [
  // 基础
  { id: 'scale', name: 'C 大调音阶', description: '基础音符 append。', group: '基础', component: ScaleCase },
  { id: 'melody', name: '简单旋律', description: '休止 + 附点。', group: '基础', component: MelodyCase },
  { id: 'clefs', name: '各种谱号', description: 'G/F/C 谱号。', group: '基础', component: ClefsCase },
  // 时值与小节
  { id: 'triplet', name: '三连音', description: '分数时值 → tuplet。', group: '时值与小节', component: TripletCase },
  { id: 'cross-measure', name: '跨小节拆分', description: '自动 tie。', group: '时值与小节', component: CrossMeasureCase },
  { id: 'time-change', name: '变拍号', description: '4/4 → 3/4。', group: '时值与小节', component: TimeChangeCase },
  { id: 'beaming', name: '连杠', description: '八分音符连杠。', group: '时值与小节', component: BeamingCase },
  { id: 'compound-meter', name: '复合拍子 6/8', description: '6/8 拍。', group: '时值与小节', component: CompoundMeterCase },
  { id: 'syncopation', name: '切分音', description: '跨拍切分。', group: '时值与小节', component: SyncopationCase },
  // 临时记号
  { id: 'accidental-key', name: '调号内还原', description: 'D大调 F→natural。', group: '临时记号', component: AccidentalKeyCase },
  { id: 'accidental-repeat', name: '同小节去重', description: '重复不显示。', group: '临时记号', component: AccidentalRepeatCase },
  { id: 'accidental-cross', name: '跨小节再升', description: '还原后 re-sharp。', group: '临时记号', component: AccidentalCrossCase },
  // 记号
  { id: 'spanner', name: '连音线 + 渐强', description: 'slur + crescendo。', group: '记号', component: SpannerCase },
  { id: 'tie', name: '连音线 Tie', description: '同音持续。', group: '记号', component: TieCase },
  { id: 'chord', name: '和弦', description: '多音展平。', group: '记号', component: ChordCase },
  { id: 'articulation', name: '装饰法', description: 'staccato + fermata。', group: '记号', component: ArticulationCase },
  { id: 'articulations', name: '装饰法全集', description: 'accent/tenuto 等。', group: '记号', component: ArticulationsCase },
  { id: 'technical', name: '技术记号', description: 'up-bow/fingering。', group: '记号', component: TechnicalCase },
  { id: 'ornaments', name: '装饰音', description: 'trill/mordent/turn。', group: '记号', component: OrnamentsCase },
  { id: 'expressions', name: '文字表情', description: 'RehearsalMark。', group: '记号', component: ExpressionsCase },
  { id: 'dynamic-change', name: '力度变化', description: 'pp→ff 序列。', group: '记号', component: DynamicChangeCase },
  { id: 'tempo', name: '速度标记', description: 'MetronomeMark。', group: '记号', component: TempoCase },
  { id: 'lyrics', name: '歌词', description: 'lyric 导出。', group: '记号', component: LyricsCase },
  { id: 'repeat', name: '反复记号', description: 'repeat start/end。', group: '记号', component: RepeatCase },
  { id: 'ottava', name: '八度移位', description: 'Ottava 8va。', group: '记号', component: OttavaCase },
  { id: 'line', name: '线条', description: 'bracket 线条。', group: '记号', component: LineCase },
  { id: 'glissando', name: '滑音', description: 'glissando。', group: '记号', component: GlissandoCase },
  // 多声部
  { id: 'multi-part', name: '二声部', description: '多 Part。', group: '多声部', component: MultiPartCase },
  // 综合
  { id: 'full', name: '综合示例', description: '多特性组合。', group: '综合', component: FullCase },
]
