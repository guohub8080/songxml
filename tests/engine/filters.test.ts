import { describe, it, expect } from 'vitest'
import {
  StreamFilter, StopFilterIteration,
  IsFilter, IsNotFilter,
  IdFilter,
  ClassFilter, ClassNotFilter,
  GroupFilter,
  OffsetFilter, OffsetHierarchyFilter,
} from '@engine/stream/filters'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Chord } from '@engine/chord/Chord'
import { Stream } from '@engine/stream/base'
import { TimeSignature } from '@engine/meter/TimeSignature'

/**
 * filters 完整测试（对照 stream/filters.py）。
 */
describe('StreamFilter 基类', () => {
  it('derivationStr 默认 streamFilter', () => {
    expect(new StreamFilter().derivationStr).toBe('streamFilter')
  })

  it('matches 默认返回 true', () => {
    expect(new StreamFilter().matches(new Note('C4'))).toBe(true)
  })

  it('reset 空实现（不抛错）', () => {
    expect(() => new StreamFilter().reset()).not.toThrow()
  })
})

describe('ClassFilter（对照 filters.py:218）', () => {
  it('单个类匹配（构造器）', () => {
    const f = new ClassFilter(Note)
    expect(f.matches(new Note('C4'))).toBe(true)
    expect(f.matches(new Rest())).toBe(false)
  })

  it('类数组（OR）', () => {
    const f = new ClassFilter([Note, Chord])
    expect(f.matches(new Note('C4'))).toBe(true)
    expect(f.matches(new Chord(['C4', 'E4']))).toBe(true)
    expect(f.matches(new Rest())).toBe(false)
  })

  it('字符串类名（对照 filters.py:263 用 classSet）', () => {
    const f = new ClassFilter('Note')
    expect(f.matches(new Note('C4'))).toBe(true)
    expect(f.matches(new Rest())).toBe(false)
  })

  it('字符串类名匹配父类（继承链）', () => {
    const f = new ClassFilter('SongXmlObject')
    expect(f.matches(new Note('C4'))).toBe(true)
  })

  it('derivationStr = getByClass', () => {
    expect(new ClassFilter(Note).derivationStr).toBe('getElementsByClass')
  })
})

describe('ClassNotFilter（对照 filters.py:273）', () => {
  it('返回不属于该类的元素', () => {
    const f = new ClassNotFilter(Note)
    expect(f.matches(new Note('C4'))).toBe(false)
    expect(f.matches(new Rest())).toBe(true)
  })

  it('字符串类名', () => {
    const f = new ClassNotFilter('Note')
    expect(f.matches(new Note('C4'))).toBe(false)
    expect(f.matches(new Rest())).toBe(true)
  })

  it('derivationStr = getElementsNotOfClass', () => {
    expect(new ClassNotFilter(Note).derivationStr).toBe('getElementsNotOfClass')
  })
})

describe('IsFilter（对照 filters.py:79）', () => {
  it('单个 target（引用相等）', () => {
    const n = new Note('C4')
    const f = new IsFilter(n)
    expect(f.matches(n)).toBe(true)
  })

  it('非匹配元素 → false', () => {
    const n = new Note('C4')
    const f = new IsFilter(n)
    expect(f.matches(new Note('D4'))).toBe(false)  // 非目标
  })

  it('target 元组（OR）', () => {
    const n1 = new Note('C4')
    const n2 = new Note('D4')
    const f = new IsFilter([n1, n2])
    expect(f.matches(n1)).toBe(true)  // numToFind: 2→1
    expect(f.matches(n2)).toBe(true)  // numToFind: 1→0
  })

  it('numToFind 短路：找全后抛 StopFilterIteration', () => {
    const n1 = new Note('C4')
    const f = new IsFilter(n1)
    expect(f.numToFind).toBe(1)
    expect(f.matches(n1)).toBe(true)
    expect(f.numToFind).toBe(0)
    expect(() => f.matches(new Note('D4'))).toThrow(StopFilterIteration)
  })

  it('reset 重置 numToFind', () => {
    const f = new IsFilter([new Note('C4'), new Note('D4')])
    f.numToFind = 0
    f.reset()
    expect(f.numToFind).toBe(2)
  })
})

describe('IsNotFilter（对照 filters.py:144）', () => {
  it('排除 target，保留其余', () => {
    const n = new Note('C4')
    const f = new IsNotFilter(n)
    expect(f.matches(n)).toBe(false)
    expect(f.matches(new Note('D4'))).toBe(true)
    expect(f.matches(new Rest())).toBe(true)
  })

  it('numToFind 恒 Infinity（不短路）', () => {
    const f = new IsNotFilter(new Note('C4'))
    expect(f.numToFind).toBe(Infinity)
    f.reset()  // 不应改变
    expect(f.numToFind).toBe(Infinity)
  })
})

describe('IdFilter（对照 filters.py:190）', () => {
  it('按 id 匹配', () => {
    const f = new IdFilter('note-1')
    const n1 = new Note('C4'); n1.id = 'note-1'
    const n2 = new Note('D4'); n2.id = 'note-2'
    expect(f.matches(n1)).toBe(true)
    expect(f.matches(n2)).toBe(false)
  })

  it('大小写归一（searchId 和 item.id 都 .lower()）', () => {
    const f = new IdFilter('NOTE-1')  // 会 lower 为 'note-1'
    const n = new Note('C4'); n.id = 'Note-1'  // 会 lower 为 'note-1'
    expect(f.searchId).toBe('note-1')
    expect(f.matches(n)).toBe(true)
  })
})

describe('GroupFilter（对照 filters.py:297）', () => {
  it('单个 group', () => {
    const f = new GroupFilter('trombone')
    const n1 = new Note('C4'); n1.groups = ['trombone']
    const n2 = new Note('D4'); n2.groups = ['tuba']
    expect(f.matches(n1)).toBe(true)
    expect(f.matches(n2)).toBe(false)
  })

  it('groupFilterList 列表（OR）', () => {
    const f = new GroupFilter(['trombone', 'tuba'])
    const n1 = new Note('C4'); n1.groups = ['trombone']
    const n2 = new Note('D4'); n2.groups = ['tuba']
    const n3 = new Note('E4'); n3.groups = ['flute']
    expect(f.matches(n1)).toBe(true)
    expect(f.matches(n2)).toBe(true)
    expect(f.matches(n3)).toBe(false)
  })
})

describe('OffsetFilter（对照 filters.py:339）', () => {
  // 注意 OffsetFilter 默认 mustBeginInSpan=true, includeEndBoundary=true
  it('起始在区间内 → 匹配（mustBeginInSpan=true 默认）', () => {
    const f = new OffsetFilter(1, 3)
    const n0 = new Note('C4', { duration: 1 }); n0.offset = 0
    const n1 = new Note('D4', { duration: 1 }); n1.offset = 1
    const n2 = new Note('E4', { duration: 1 }); n2.offset = 2
    const n3 = new Note('F4', { duration: 1 }); n3.offset = 3
    expect(f.matches(n0)).toBe(false)  // 0 < 1，不在 span 内起始
    expect(f.matches(n1)).toBe(true)
    expect(f.matches(n2)).toBe(true)
    // n3 offset=3 === offsetEnd=3，includeEndBoundary=true → 匹配（边界）
    expect(f.matches(n3)).toBe(true)
  })

  it('includeEndBoundary=false 排除右边界起始', () => {
    const f = new OffsetFilter(1, 3, { includeEndBoundary: false })
    const n3 = new Note('F4', { duration: 1 }); n3.offset = 3
    expect(f.matches(n3)).toBe(false)
  })

  it('mustBeginInSpan=false 允许跨越元素', () => {
    // 元素 offset=0 时长 4，跨越 [1,3]
    const f = new OffsetFilter(1, 3, { mustBeginInSpan: false })
    const n = new Note('C4', { duration: 4 }); n.offset = 0
    expect(f.matches(n)).toBe(true)  // 跨越，允许
  })

  it('mustFinishInSpan=true 要求元素完全结束在区间内', () => {
    const f = new OffsetFilter(1, 3, { mustFinishInSpan: true })
    const n = new Note('C4', { duration: 3 }); n.offset = 1  // end=4 > 3
    expect(f.matches(n)).toBe(false)
  })

  it('offsetEnd 缺省 → 零长搜索（单点）', () => {
    const f = new OffsetFilter(2)
    expect(f.zeroLengthSearch).toBe(true)
    const n2 = new Note('C4', { duration: 1 }); n2.offset = 2
    expect(f.matches(n2)).toBe(true)  // offsetStart=2, 元素起于 2
  })

  it('stopAfterEnd 短路（offset > offsetEnd 抛 StopFilterIteration）', () => {
    const f = new OffsetFilter(1, 3, { stopAfterEnd: true })
    const n = new Note('C4', { duration: 1 }); n.offset = 10
    expect(() => f.matches(n)).toThrow(StopFilterIteration)
  })
})

describe('OffsetHierarchyFilter（对照 filters.py:469）', () => {
  it('加上层级偏移后判定', () => {
    const f = new OffsetHierarchyFilter(0, 5)
    f.iteratorStartOffsetInHierarchy = 10
    // 元素在子 Stream 内 offset=2，层级偏移 10 → 全局 12，不在 [0,5]
    const n = new Note('C4', { duration: 1 }); n.offset = 2
    expect(f.matches(n)).toBe(false)
    // 元素 offset=0 → 全局 10，也不在 [0,5]
    const n0 = new Note('C4', { duration: 1 }); n0.offset = 0
    expect(f.matches(n0)).toBe(false)
  })

  it('层级偏移 0 时等同 OffsetFilter', () => {
    const f = new OffsetHierarchyFilter(1, 3)
    const n1 = new Note('D4', { duration: 1 }); n1.offset = 1
    expect(f.matches(n1)).toBe(true)
  })
})
