/**
 * overlayLayer.ts — The layer a floating panel opens on.
 *
 * Popovers, menus and hover cards open on `--z-popover`, below the dialogs (`--z-dialog`). One
 * opened from inside a dialog opens on `--z-dialog-popover`, over that dialog: `CoreDialog`
 * provides `IN_DIALOG` to what it holds, and the panels read it with `useOverDialog`.
 */
import { inject, type InjectionKey } from 'vue'

/** Provided by `CoreDialog` to its content. */
export const IN_DIALOG: InjectionKey<boolean> = Symbol('core-in-dialog')

/** Whether the floating panel calling it opens from inside a dialog, and so goes over it. */
export function useOverDialog(): boolean {
  return inject(IN_DIALOG, false)
}
