/**
 * Stream 枚举。
 *
 * **叶子基础模块**：纯枚举/常量，零依赖。
 * 定义 Stream 操作的行为控制枚举。
 *
 *  stream/enums
 * 注意： 的 `StreamType` 在 `common/types
 * 此处不还原（语义角色 Score/Part/Measure 由类层级表达，不是枚举）。
 */

/**
 * 已存在元素的行为。
 *
 * 表示"一批元素带的是什么语义"：
 * - `APPEND`：append 语义（offset = highestTime 顺序追加，不指定 offset）
 * - `OFFSETS`：元素自带 offset（按其 offset 插入）
 * - `INSERT`：指定位置 insert（不推进 highestTime）
 *
 * 用于 Stream 内部批量插入时的语义判定。
 */
export enum GivenElementsBehavior {
  /** append 语义（顺序追加，offset = 末尾）。 */
  APPEND = 'append',
  /** 元素自带 offset（按 offset 定位插入）。 */
  OFFSETS = 'offsets',
  /** 指定位置 insert（不推进 highestTime）。 */
  INSERT = 'insert',
}

/**
 * 递归遍历方式。
 *
 * - `ELEMENTS_FIRST`：先 yield 元素自身，再递归子 Stream（默认）
 * - `FLATTEN`：递归但只 yield 叶子元素（跳过中间 Stream 自身）
 * - `ELEMENTS_ONLY`：只 yield 当前层元素，不递归
 */
export enum RecursionType {
  /** 先元素后递归子 Stream。 */
  ELEMENTS_FIRST = 'elementsFirst',
  /** 递归但只取叶子（拍平）。 */
  FLATTEN = 'flatten',
  /** 只取当前层，不递归。 */
  ELEMENTS_ONLY = 'elementsOnly',
}

/**
 * 谱表类型。
 *
 * 用于 PartStaff 的多谱表标记。
 */
export enum StaffType {
  /** 常规谱表。 */
  REGULAR = 'regular',
  /** 略读谱表（小型，辅助声部）。 */
  OSSIA = 'ossia',
  /** 提示谱表（cue，小型，提示其他声部）。 */
  CUE = 'cue',
  /** 编辑谱表（编辑标注用）。 */
  EDITORIAL = 'editorial',
  /** 替代谱表。 */
  ALTERNATE = 'alternate',
  /** 其他。 */
  OTHER = 'other',
}

/**
 * 小节号显示方式。
 *
 * 控制 measure numbering 的显示策略。
 */
export enum ShowNumber {
  /** 默认（按系统规则显示）。 */
  DEFAULT = 'default',
  /** 总是显示。 */
  ALWAYS = 'always',
  /** 从不显示。 */
  NEVER = 'never',
}
