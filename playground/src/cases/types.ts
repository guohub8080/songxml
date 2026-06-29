import type { ComponentType } from 'react'

/**
 * 案例元信息（注册表用）。每个案例是一个独立的路由页。
 */
export interface CaseMeta {
  /** 路由 id（URL 段，如 'triplet'）。 */
  id: string
  /** 菜单显示名。 */
  name: string
  /** 一句话说明。 */
  description: string
  /** 分类（用于菜单分组）。 */
  group: string
  /** 案例页组件。 */
  component: ComponentType
}
