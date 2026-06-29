/**
 * Stream 工具模块。
 *
 * 当前仅含 {@link removeDuplicates} 一个函数。
 *
 * 接近叶子：默认 classesToRemove 引用 clef/key/meter 三类
 * 但这些是可选参数（调用方可覆盖），运行时按需导入。
 */

import { Stream } from '@engine/stream/base'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { KeySignature } from '@engine/key/KeySignature'
import { Clef } from '@engine/clef/Clef'
import type { Score } from '@engine/stream/Score'
import type { SongXmlObject } from '@engine/base'
import defaultTo from 'lodash/defaultTo'

/** 受支持的类。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SUPPORTED_CLASSES: Array<new (...args: any[]) => SongXmlObject> = [
  TimeSignature, KeySignature, Clef,
]

/**
 * 移除重复的拍号/调号/谱号。
 *
 * 某些类（note）的重复是常见的，但 clef/key/time 的显式重复通常是错误
 * （如复制粘贴导致）。此函数移除这些重复项。
 *
 * @param thisStream 目标 Stream
 * @param classesToRemove 要检查的类（默认拍号/调号/谱号）
 * @param inPlace 是否原地修改（默认 true）
 * @returns 处理后的 Stream
 */
export function removeDuplicates(
  thisStream: Stream,
  classesToRemove: Array<new (...args: unknown[]) => SongXmlObject> = SUPPORTED_CLASSES,
  inPlace = true,
): Stream {
  /** 待移除项：按所属 Stream 分组。 */
  const removalDict = new Map<Stream, SongXmlObject[]>()

  let target = thisStream
  if (!inPlace) {
    target = thisStream.coreCopyAsDerivation('removeDuplicates')
  }

  // Score：应用到每个 Part
  const score = target as unknown as { parts?: readonly Stream[] }
  if (Array.isArray(score.parts) && score.parts.length > 0) {
    for (const p of score.parts) {
      removeDuplicates(p, classesToRemove, true)
    }
    return target
  }

  for (const thisClass of classesToRemove) {
    // 校验是否受支持
    const isSupported = SUPPORTED_CLASSES.some(sc => {
      try {
        return thisClass === sc || thisClass.prototype instanceof sc
      } catch {
        return false
      }
    })
    if (!isSupported) {
      throw new Error(`Invalid class. Only ${SUPPORTED_CLASSES.map(c => c.name)} are supported.`)
    }

    // 取所有该类元素（递归
    const states = [...target.recurse().getElementsByClass(thisClass as never)]

    if (states.length < 2) {
      // 未使用或无变化
      continue
    }

    let currentState = states[0]  // 第一个不能是重复
    for (let i = 1; i < states.length; i++) {
      const thisState = states[i]
      if (thisState.equals(currentState)) {
        // 重复：按 activeSite 分组
        const activeSite = defaultTo((thisState as { activeSite?: Stream }).activeSite, target)
        const existing = removalDict.get(activeSite)
        if (existing) {
          existing.push(thisState)
        } else {
          removalDict.set(activeSite, [thisState])
        }
      } else {
        currentState = thisState
      }
    }
  }

  // 执行移除
  for (const [activeSiteKey, valuesToRemove] of removalDict) {
    for (const v of valuesToRemove) {
      activeSiteKey.remove(v)
    }
  }

  return target
}
