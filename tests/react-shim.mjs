/**
 * Test-only substitute for `react`, reached through the resolve hook in
 * `harness-boot.mjs`. It implements just the surface the find bar touches:
 * element creation plus stable hook identities.
 */

/** Create one element record; string props pass through unchanged. */
export const createElement = (type, props, ...children) => ({
  type,
  props: {
    ...props,
    children: children.length === 0 ? undefined : children.length === 1 ? children[0] : children,
  },
})

/** Read the source synchronously; the harness supplies stable sources. */
export const useSyncExternalStore = (subscribe, getSnapshot) => getSnapshot()

export const useState = initial => [typeof initial === 'function' ? initial() : initial, () => {}]
export const useEffect = () => {}
export const useLayoutEffect = () => {}
export const useRef = value => ({ current: value })
export const useCallback = callback => callback
export const useMemo = factory => factory()
export const useId = () => 'id'

export default {
  createElement,
  useSyncExternalStore,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  useMemo,
  useId,
}
