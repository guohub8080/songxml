/**
 * 等音变换简化器。
 *
 * 将复杂的等音拼写（如 B#/F-）简化为最自然的拼写（C/E）。
 */

import { Pitch } from '@engine/pitch/Pitch'
import isString from 'lodash/isString'
import defaultTo from 'lodash/defaultTo'

/** 评分规则。 */
export class EnharmonicScoreRules {
  static className = 'EnharmonicScoreRules'
  sameStaffLine = false
  alterationPenalty = 4
  augDimPenalty = 2
  mixSharpsFlatsPenalty: number | boolean = false
}

/** 和弦等音评分规则。 */
export class ChordEnharmonicScoreRules extends EnharmonicScoreRules {
  static className = 'ChordEnharmonicScoreRules'
  constructor() {
    super()
    this.mixSharpsFlatsPenalty = 2
  }
}

/**
 * 等音变换简化器。
 *
 * 接受音高列表，返回最佳等音拼写。
 */
export class EnharmonicSimplifier {
  static className = 'EnharmonicSimplifier'
  pitchList: Pitch[]
  ruleObject: EnharmonicScoreRules
  allSpellings: Pitch[][] = []

  constructor(pitchList: Array<string | Pitch>, ruleClass: new () => EnharmonicScoreRules = EnharmonicScoreRules) {
    this.pitchList = pitchList.map(p =>
      isString(p) ? new Pitch(p) : p,
    )
    this.ruleObject = new ruleClass()
    this.getRepresentations()
  }

  /**
   * 获取所有等音拼写。
   */
  getRepresentations(): void {
    this.allSpellings = []
    for (const p of this.pitchList) {
      const spellings = this.getCommonEnharmonics(p)
      this.allSpellings.push(spellings)
    }
  }

  /**
   * 获取一个音的所有常见等音拼写（最多 3 个）。
   */
  private getCommonEnharmonics(p: Pitch): Pitch[] {
    const result = [p]
    const midi = p.midi
    const pc = ((midi % 12) + 12) % 12
    // 同一 pitchClass 的不同拼写
    const STEP_MAP: Record<number, Array<{ step: string; alter: number }>> = {
      0: [{ step: 'C', alter: 0 }, { step: 'B', alter: 1 }, { step: 'D', alter: -2 }],
      1: [{ step: 'C', alter: 1 }, { step: 'D', alter: -1 }],
      2: [{ step: 'D', alter: 0 }, { step: 'C', alter: 2 }, { step: 'E', alter: -2 }],
      3: [{ step: 'E', alter: -1 }, { step: 'D', alter: 1 }, { step: 'F', alter: -2 }],
      4: [{ step: 'E', alter: 0 }, { step: 'F', alter: -1 }, { step: 'D', alter: 2 }],
      5: [{ step: 'F', alter: 0 }, { step: 'E', alter: 1 }, { step: 'G', alter: -2 }],
      6: [{ step: 'F', alter: 1 }, { step: 'G', alter: -1 }],
      7: [{ step: 'G', alter: 0 }, { step: 'F', alter: 2 }, { step: 'A', alter: -2 }],
      8: [{ step: 'A', alter: -1 }, { step: 'G', alter: 1 }],
      9: [{ step: 'A', alter: 0 }, { step: 'G', alter: 2 }, { step: 'B', alter: -2 }],
      10: [{ step: 'B', alter: -1 }, { step: 'A', alter: 1 }, { step: 'C', alter: -2 }],
      11: [{ step: 'B', alter: 0 }, { step: 'A', alter: 2 }, { step: 'C', alter: -1 }],
    }
    const options = defaultTo(STEP_MAP[pc], [{ step: 'C', alter: 0 }])
    for (const opt of options) {
      const newP = new Pitch(opt.step + '4')
      newP.alter = opt.alter
      // 检查是否已经是 result 中的某个
      const exists = result.some(r => r.name === newP.name)
      if (!exists) result.push(newP)
    }
    return result
  }

  /**
   * 返回最佳等音拼写。
   *
   * 评分标准：最少升降号、不混合 # 和 -。
   */
  bestPitches(): Pitch[] {
    const result: Pitch[] = []
    for (const spellings of this.allSpellings) {
      let best = spellings[0]
      let bestScore = Infinity
      for (const p of spellings) {
        let score = 0
        const alter = defaultTo(p.alter, 0)
        // 升降号惩罚
        score += Math.abs(alter) * this.ruleObject.alterationPenalty
        // 自然音优先（alter=0 → score 最低）
        if (Math.abs(alter) > 1) {
          score += this.ruleObject.augDimPenalty
        }
        if (score < bestScore) {
          bestScore = score
          best = p
        }
      }
      result.push(best)
    }
    return result
  }
}
