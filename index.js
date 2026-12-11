/**
 * dsh-find — Host half.
 *
 * The find bar is pure browser UI over the conversation DOM, so the Host half
 * mounts no services. It exists so the bundle owns one plugin row in Plugins
 * and so the package's dsh.client Web half activates with it.
 */

/** Plugin display name used by the plugin inventory. */
export const name = 'dsh-find'

/** Host half registers nothing; keep the export shape the loader expects. */
export function apply() {}
