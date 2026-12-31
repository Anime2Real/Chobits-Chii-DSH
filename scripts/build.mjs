// 构建 lib/client.js:把 tokens / CSS / 配图内联进模板,产物为免构建纯 JS。
// 用法:node scripts/build.mjs(或 pnpm build)
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, extname, basename } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { deliveryMotion, watchRelationship } from '../src/runtime/relationship.mjs'
import { createMemoryPanel } from '../src/runtime/memory-panel.mjs'
import { createMemoryClient } from '../src/runtime/memory-client.mjs'
import { createSessionRuntime } from '../src/runtime/session-runtime.mjs'
import { createCharacterRuntime } from '../src/runtime/character-runtime.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// ---- 1) token 集 ----
const { TOKENS } = await import(pathToFileURL(join(root, 'src/tokens.js')).href)

// ---- 2) 配图 → data URI ----
const MIME = {
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png'
}
const assetsDir = join(root, 'assets')
const assets = {}
for (const file of readdirSync(assetsDir)) {
  const ext = extname(file).toLowerCase()
  const mime = MIME[ext]
  if (!mime) continue
  const buf = readFileSync(join(assetsDir, file))
  assets[basename(file, ext)] = `data:${mime};base64,` + buf.toString('base64')
}

// ---- 3) CSS:解析 asset("name") 占位符 ----
let css = readFileSync(join(root, 'src/skin.css'), 'utf8')
css = css.replace(/asset\("([a-z0-9-]+)"\)/g, (_match, name) => {
  if (!assets[name]) throw new Error('skin.css 引用了不存在的资产: ' + name)
  return 'url("' + assets[name] + '")'
})
const leftover = css.match(/asset\("[a-z0-9-]+"\)/)
if (leftover) throw new Error('存在未解析的 asset() 占位符: ' + leftover[0])

// ---- 4) 组装并校验 ----
const lock = JSON.parse(readFileSync(join(root, 'chii-runtime.lock.json'), 'utf8'))
for (const [name, digest] of Object.entries(lock.sha256)) {
  if (createHash('sha256').update(readFileSync(join(root, name))).digest('hex') !== digest) {
    throw new Error('Runtime source drift: ' + name)
  }
}
const template = readFileSync(join(root, 'src/client.template.js'), 'utf8')
const runtime = JSON.parse(readFileSync(join(root, 'src/chii.runtime.json'), 'utf8'))
if (runtime.schemaVersion !== 1) throw new Error('不支持的角色清单版本')
const model = JSON.parse(readFileSync(join(assetsDir, 'live2d', runtime.live2d.model), 'utf8'))
const moc = readFileSync(join(assetsDir, 'live2d', model.FileReferences.Moc))
if (createHash('sha256').update(moc).digest('hex') !== runtime.assets.web.mocSha256) {
  throw new Error('Web 模型和角色清单版本不一致，请核对 Live2D 仓库的 character:sync')
}
for (const intent of ['idle', 'thinking']) {
  const motion = runtime.live2d.motions[runtime.states[intent]]
  const file = model.FileReferences.Motions[motion.group]?.[motion.index]?.File
  if (!file || !statSync(join(assetsDir, 'live2d', file)).size) throw new Error('角色动作不可用 ' + intent)
}
const live2d = readFileSync(join(root, 'src/live2d.js'), 'utf8')
  .replace('__DELIVERY__', () => deliveryMotion.toString())
  .replace('__CHII_RUNTIME__', () => JSON.stringify(runtime))
const out = template
  .replace('__RELATIONSHIP__', () => watchRelationship.toString())
  .replace('__MEMORY_PANEL__', () => createMemoryPanel.toString())
  .replace('__MEMORY_CLIENT__', () => createMemoryClient.toString())
  .replaceAll('__SESSION_RUNTIME__', () => createSessionRuntime.toString())
  .replaceAll('__CHARACTER_ID__', () => JSON.stringify(runtime.character.id))
  .replace('__CHARACTER_RUNTIME__', () => createCharacterRuntime.toString())
  .replaceAll('__TOKENS__', JSON.stringify(TOKENS))
  .replaceAll('__CSS__', JSON.stringify(css))
  .replaceAll('__ASSETS__', JSON.stringify(assets))
  .replaceAll('__LIVE2D__', () => live2d.trim())

if (/^\s*(import|export)\s/m.test(out)) {
  throw new Error('产物必须是无 import/export 的纯 JS(client bundle 契约)')
}

if (/https?:\/\/(?:192\.168\.|10\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)/.test(out)) {
  throw new Error('Private network endpoint in public client')
}
writeFileSync(join(root, 'lib/client.js'), out)
const kb = (statSync(join(root, 'lib/client.js')).size / 1024).toFixed(1)
console.log(
  `lib/client.js 已生成(${kb} KB,` +
    `${Object.keys(TOKENS.aliases).length} 个 token,` +
    `${Object.keys(assets).length} 张配图内联)`
)
