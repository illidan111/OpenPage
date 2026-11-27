import type { Motion } from './nativeNavigation'
export function playTransition(
  stage: HTMLElement,
  from: string,
  to: string,
  frames: string[],
  motion: Motion,
  signal?: AbortSignal
): Promise<void>
