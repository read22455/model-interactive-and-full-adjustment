import type { MsgKey, Params } from '../locales/catalog'

/** A message kept as data so it can be rendered in any locale later. */
export interface MsgSpec {
  key: MsgKey
  params?: Params
}

export function msg(key: MsgKey, params?: Params): MsgSpec {
  return params ? { key, params } : { key }
}
