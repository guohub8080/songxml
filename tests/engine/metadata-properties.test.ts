import { describe, it, expect } from 'vitest'
import {
  NAMESPACE_NAME_TO_UNIQUE_NAME,
  UNIQUE_NAME_TO_NAMESPACE_NAME,
  UNIQUE_NAME_TO_PROPERTY_DESCRIPTION,
  STANDARD_PROPERTY_DESCRIPTIONS,
  ALL_UNIQUE_NAMES,
} from '@engine/metadata/properties'

describe('metadata/properties 命名空间查找', () => {
  it('marcrel:LBT → librettist', () => {
    expect(NAMESPACE_NAME_TO_UNIQUE_NAME['marcrel:LBT']).toBe('librettist')
  })
  it('dcterms:alternative → alternativeTitle', () => {
    expect(NAMESPACE_NAME_TO_UNIQUE_NAME['dcterms:alternative']).toBe('alternativeTitle')
  })
  it('soundtracker:X → undefined（无此标准属性）', () => {
    expect(NAMESPACE_NAME_TO_UNIQUE_NAME['soundtracker:X']).toBeUndefined()
  })
  it('反向 uniqueName → namespace:name', () => {
    expect(UNIQUE_NAME_TO_NAMESPACE_NAME['librettist']).toBe('marcrel:LBT')
    expect(UNIQUE_NAME_TO_NAMESPACE_NAME['composer']).toBe('marcrel:CMP')
  })
  it('isContributor 标记', () => {
    expect(UNIQUE_NAME_TO_PROPERTY_DESCRIPTION['librettist'].isContributor).toBe(true)
    expect(UNIQUE_NAME_TO_PROPERTY_DESCRIPTION['otherContributor'].isContributor).toBe(true)
    expect(UNIQUE_NAME_TO_PROPERTY_DESCRIPTION['title'].isContributor).not.toBe(true)
  })
  it('valueType：date* 为 DatePrimitive，其它为 Text', () => {
    expect(UNIQUE_NAME_TO_PROPERTY_DESCRIPTION['dateCreated'].valueType).toBe('DatePrimitive')
    expect(UNIQUE_NAME_TO_PROPERTY_DESCRIPTION['title'].valueType).toBe('Text')
  })
  it('清单条目数 = 92（排除 humdrum）', () => {
    expect(STANDARD_PROPERTY_DESCRIPTIONS.length).toBe(92)
    expect(ALL_UNIQUE_NAMES.length).toBe(92)
  })
})
