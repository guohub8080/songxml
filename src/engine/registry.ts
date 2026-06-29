/**
 * 通用延迟注册中心。
 *
 * 解决"基类/工厂需要在运行时拿到子类或跨层模块的构造函数/函数，但顶层
 * import 又会形成循环依赖"的问题。替代旧的 globalThis.__songxmlXxx 散落模式。
 *
 * 设计：
 * - 纯内存 Map 存储，不依赖 globalThis（浏览器/Node/测试环境一致）
 * - 注册端 register 接受 unknown（生产者的具体类型各异，且与消费端形参
 *   逆变不兼容，强行统一类型会过度约束）。
 * - 类型由消费端各自的 resolveXxx 辅助函数收口：每个 key 一个具名 getter，
 *   返回该 key 在读取点所需的精确类型，替代旧的内联 `as unknown as {...}` 断言。
 * - 三种访问语义：register / resolve（抛错）/ tryResolve（回退 undefined）
 *
 * 注册时机：
 * - 库内通用模块（Chord/Duration/Tie/Beam/Harmony/Layout/makeNotation 等）
 *   在 src/engine/index.ts 顶层注册（库被任意入口 import 时即完成）
 * - Voice 因 extends Stream 与 base.ts 有顶层循环，在 Voice.ts 模块加载完成时
 *   自注册（base.ts 不 import Voice，避免 TDZ）
 * - converter 的 write registry 在 converter/index.ts 加载时注册
 */

import defaultTo from 'lodash/defaultTo'
import type { Fraction } from '@engine/common/Fraction'

// ============================================================================
// makeBeams / makeAccidentals 形参的结构化类型（读取点用于 cast）
// ============================================================================

/** TimeSignature 在 makeBeams 读取点所需的形状子集。 */
export interface I_TimeSignatureLike {
  beatDuration: { quarterLength: { toNumber(): number } }
  beatOffsets: number[]
}
/** KeySignature 在 makeAccidentals 读取点所需的形状子集。 */
export interface I_KeySignatureLike {
  alteredPitches: unknown[]
}

// ============================================================================
// key 定义
// ============================================================================

/**
 * 所有注册 key。
 * 新增 key 时：在此追加 + 写一个对应的 resolveXxx 辅助函数。
 */
export type T_RegistryKey =
  | 'duration'
  | 'chord'
  | 'tie'
  | 'harmony'
  | 'layout'
  | 'beam'
  | 'makeNotation'
  | 'makeBeams'
  | 'makeAccidentals'
  | 'voice'
  | 'writeRegistry'

// ============================================================================
// 注册中心实现（纯 unknown 存储）
// ============================================================================

const _registry = new Map<T_RegistryKey, unknown>()

/**
 * 注册一项。
 * 幂等：重复注册同一 key 会覆盖（用于"模块加载即注册"的多次加载场景）。
 */
export function register(key: T_RegistryKey, value: unknown): void {
  _registry.set(key, value)
}

/**
 * 解析一项。未注册时抛错。
 * 返回 unknown，由各 resolveXxx 辅助函数断言为精确类型。
 */
export function resolve(key: T_RegistryKey): unknown {
  const v = _registry.get(key)
  if (v === undefined) {
    throw new Error(`[registry] "${key}" 未注册。请在入口处 import '@engine/index'，或单独 register('${key}', ...)`)
  }
  return v
}

/**
 * 尝试解析一项。未注册时返回 undefined（用于带回退逻辑的读取点）。
 */
export function tryResolve(key: T_RegistryKey): unknown {
  return _registry.get(key)
}

/**
 * 仅测试用：清空注册中心（恢复初始状态）。
 * 生产代码不应调用。
 */
export function __clearRegistryForTests(): void {
  _registry.clear()
}

// ============================================================================
// 类型化的 resolve 辅助函数（每个 key 一个，集中类型声明）
// 替代旧的内联 `(globalThis as unknown as { __songxmlXxx?: {...} }).__songxmlXxx`
// ============================================================================

// ---- 模块命名空间类 ----

/** Duration 模块（@engine/duration/Duration）的 Duration 构造函数。 */
export interface I_DurationCtor {
  Duration: new (quarterLength: number | Fraction) => { quarterLength: { toNumber(): number } }
}
/** 解析 duration 模块。未注册返回 undefined。 */
export function tryDuration(): I_DurationCtor | undefined {
  return tryResolve('duration') as I_DurationCtor | undefined
}

/** Chord 模块（@engine/chord/Chord）的 Chord 构造函数。 */
export interface I_ChordCtor {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Chord: new (notes: any, config: { duration: number | Fraction }) => any
}
/** 解析 chord 模块。未注册返回 undefined。 */
export function tryChord(): I_ChordCtor | undefined {
  return tryResolve('chord') as I_ChordCtor | undefined
}

/** Tie 模块（@engine/note/Tie）的 Tie 构造函数。 */
export interface I_TieCtor {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Tie: new (type: any) => any
}
/** 解析 tie 模块。未注册返回 undefined。 */
export function tryTie(): I_TieCtor | undefined {
  return tryResolve('tie') as I_TieCtor | undefined
}

/** Harmony 模块（@engine/harmony/ChordSymbol）。 */
export interface I_HarmonyCtor {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ChordSymbol: new (cfg: any) => any
  ChordStepModification: new () => { degree: number | undefined; interval: number; modType: string | undefined }
}
/** 解析 harmony 模块。未注册返回 undefined。 */
export function tryHarmony(): I_HarmonyCtor | undefined {
  return tryResolve('harmony') as I_HarmonyCtor | undefined
}

/** Layout 模块（@engine/layout）的 StaffGroup 构造函数。 */
export interface I_LayoutCtor {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  StaffGroup: new (...args: any[]) => any
}
/** 解析 layout 模块。未注册返回 undefined。 */
export function tryLayout(): I_LayoutCtor | undefined {
  return tryResolve('layout') as I_LayoutCtor | undefined
}

// ---- 函数 ----

/** makeNotation 函数（@engine/stream/makeNotation）。 */
export type T_MakeNotationFn = (stream: import('@engine/stream/base').Stream) => import('@engine/stream/base').Stream
let _cachedMakeNotation: T_MakeNotationFn | undefined
/**
 * 解析 makeNotation 函数（返回函数本身，调用方再传参）。
 * 未注册时回退为恒等函数（保留旧行为兼容）。首次解析后缓存。
 */
export function resolveMakeNotation(): T_MakeNotationFn {
  if (!_cachedMakeNotation) {
    const fn = tryResolve('makeNotation') as T_MakeNotationFn | undefined
    _cachedMakeNotation = defaultTo(fn, ((s) => s))
  }
  return _cachedMakeNotation
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type T_MakeBeamsFn = (measures: any, ts: any) => void
let _cachedMakeBeams: T_MakeBeamsFn | undefined
/** 解析 makeBeams 函数（返回函数本身）。未注册时回退为 no-op。 */
export function resolveMakeBeams(): T_MakeBeamsFn {
  if (!_cachedMakeBeams) {
    const fn = tryResolve('makeBeams') as T_MakeBeamsFn | undefined
    _cachedMakeBeams = defaultTo(fn, (() => {}))
  }
  return _cachedMakeBeams
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type T_MakeAccidentalsFn = (measures: any, key: any) => void
let _cachedMakeAccidentals: T_MakeAccidentalsFn | undefined
/** 解析 makeAccidentals 函数（返回函数本身）。未注册时回退为 no-op。 */
export function resolveMakeAccidentals(): T_MakeAccidentalsFn {
  if (!_cachedMakeAccidentals) {
    const fn = tryResolve('makeAccidentals') as T_MakeAccidentalsFn | undefined
    _cachedMakeAccidentals = defaultTo(fn, (() => {}))
  }
  return _cachedMakeAccidentals
}

// ---- 类 ----

/** Voice 构造函数（@engine/stream/Voice）。 */
export interface I_VoiceCtor {
  new (voiceNumber?: number): import('@engine/stream/base').Stream
}
let _cachedVoice: I_VoiceCtor | undefined
/**
 * 解析 Voice 构造函数。未注册时抛错（无回退，Voice 是 makeVoices 必需依赖）。
 * 首次解析后缓存。
 */
export function getVoiceCtor(): I_VoiceCtor {
  if (!_cachedVoice) {
    _cachedVoice = resolve('voice') as I_VoiceCtor
  }
  return _cachedVoice
}

// ---- 对象 ----

/** converter 的 write 注册表（@engine/converter）。 */
export interface I_WriteRegistry {
  write: (obj: unknown, fmt: string, fp?: string) => string | Uint8Array
}
/** 解析 write 注册表。未注册返回 undefined（base.write 会回退到 toMusicXmlString）。 */
export function tryWriteRegistry(): I_WriteRegistry | undefined {
  return tryResolve('writeRegistry') as I_WriteRegistry | undefined
}
