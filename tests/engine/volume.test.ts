import { describe, it, expect } from 'vitest'
import { Volume, VolumeException } from '@engine/volume'

describe('Volume', () => {
  it('默认值', () => {
    const v = new Volume()
    expect(v.velocity).toBeUndefined()
    expect(v.velocityScalar).toBeUndefined()
    expect(v.velocityIsRelative).toBe(true)
  })

  it('velocity=90', () => {
    const v = new Volume({ velocity: 90 })
    expect(v.velocity).toBe(90)
    expect(v.velocityScalar).toBeCloseTo(90 / 127)
  })

  it('velocity=127 → scalar=1', () => {
    const v = new Volume({ velocity: 127 })
    expect(v.velocityScalar).toBe(1.0)
  })

  it('velocity=0 → scalar=0', () => {
    const v = new Volume({ velocity: 0 })
    expect(v.velocityScalar).toBe(0.0)
  })

  it('velocityScalar=0.5 → velocity=64', () => {
    const v = new Volume({ velocityScalar: 0.5 })
    expect(v.velocity).toBe(64)
  })

  it('velocity setter clamp', () => {
    const v = new Volume()
    v.velocity = 200
    expect(v.velocityScalar).toBe(1.0)
    v.velocity = -5
    expect(v.velocityScalar).toBe(0.0)
  })

  it('velocityScalar setter clamp', () => {
    const v = new Volume()
    v.velocityScalar = 1.5
    expect(v.velocityScalar).toBe(1.0)
    v.velocityScalar = -0.5
    expect(v.velocityScalar).toBe(0.0)
  })

  it('velocity=None 清除', () => {
    const v = new Volume({ velocity: 90 })
    v.velocity = undefined
    expect(v.velocity).toBeUndefined()
    expect(v.velocityScalar).toBeUndefined()
  })

  it('getRealized: velocity=128 → 1.0', () => {
    const v = new Volume({ velocity: 128 })
    expect(v.getRealized()).toBeCloseTo(1.0)
  })

  it('getRealized: velocity=64 → ~0.5', () => {
    const v = new Volume({ velocity: 64 })
    const r = v.getRealized()
    expect(r).toBeGreaterThan(0.4)
    expect(r).toBeLessThan(0.6)
  })

  it('velocityIsRelative=False: velocity 直接决定', () => {
    const v = new Volume({ velocity: 64, velocityIsRelative: false })
    const r = v.getRealized()
    expect(r).toBeCloseTo(64 / 127)
  })

  it('cachedRealized', () => {
    const v = new Volume({ velocity: 64 })
    const c = v.cachedRealized
    expect(c).toBeGreaterThan(0)
  })

  it('cachedRealizedStr', () => {
    const v = new Volume({ velocity: 128 })
    expect(v.cachedRealizedStr).toBe('1')
  })

  it('mergeAttributes', () => {
    const v1 = new Volume({ velocity: 111 })
    const v2 = new Volume()
    v2.mergeAttributes(v1)
    expect(v2.velocity).toBe(111)
  })

  it('toString 含 realized', () => {
    const v = new Volume({ velocity: 90 })
    expect(v.toString()).toContain('realized=')
  })

  it('getRealizedStr 返回四舍五入字符串', () => {
    const v = new Volume({ velocity: 64 })
    expect(typeof v.getRealizedStr()).toBe('string')
    // velocity 64 → scalar 64/127 ≈ 0.504，realized ≈ 0.5*0.504*2 ≈ 0.504
    const num = parseFloat(v.getRealizedStr())
    expect(num).toBeGreaterThan(0.4)
    expect(num).toBeLessThan(0.6)
  })

  it('getRealized 受 useDynamicContext（直接传 Dynamic 对象）影响', () => {
    const v = new Volume({ velocity: 64 })  // velocityIsRelative=true
    // 不传 dynamic
    const withoutDyn = v.getRealized(false)
    // 传一个 volumeScalar=0.7 的假 Dynamic（对照 volume.py:260）
    const withDyn = v.getRealized({ volumeScalar: 0.7 })
    // 有 dynamic 应缩放（翻倍 0.7=1.4）
    expect(withDyn).not.toBeCloseTo(withoutDyn, 1)
  })

  it('getRealized 受 articulations volumeShift 影响', () => {
    const v = new Volume({ velocity: 64 })
    const withoutArt = v.getRealized(true, true, false)
    // 传一个 volumeShift=0.2 的装饰法（对照 volume.py:287）
    const withArt = v.getRealized(true, true, [{ volumeShift: 0.2, classes: [] }])
    expect(withArt).toBeGreaterThan(withoutArt)
  })

  it('velocityIsRelative=false 时 velocity 完全决定', () => {
    const v = new Volume({ velocityScalar: 0.8 })
    v.velocityIsRelative = false
    expect(v.getRealized()).toBeCloseTo(0.8, 5)
  })

  it('getRealized clip 到 [0,1]', () => {
    const v = new Volume({ velocityScalar: 1.0 })
    // 大 volumeShift 应被 clip 到 1
    expect(v.getRealized(true, true, [{ volumeShift: 100 }])).toBe(1.0)
  })

  it('getDynamicContext 无 client 返回 undefined', () => {
    const v = new Volume()
    expect(v.getDynamicContext()).toBeUndefined()
  })

  it('getDynamicContext 通过 client.getContextByClass 查找', () => {
    const fakeDynamic = { volumeScalar: 0.7, value: 'f' }
    const client = { getContextByClass: (klass: string) => (klass === 'Dynamic' ? fakeDynamic : undefined) }
    const v = new Volume({ client })
    expect(v.getDynamicContext()).toBe(fakeDynamic)
  })
})
