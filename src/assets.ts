// The standalone edition embeds the same files in a JSON block. The normal
// Vite build keeps separate image requests so the browser can cache them.
const block = typeof document !== 'undefined' && document.getElementById('keymuse-assets')
const files: Record<string, string> = block ? JSON.parse(block.textContent || '{}') : {}
export const asset = (name: string) => files[name] ?? './' + name
export const embedded = (name: string) => Object.hasOwn(files, name)
