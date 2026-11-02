/**
 * 从 i18n/languages.csv 生成语言文件（构建前执行）。
 * 支持的语言由 CSV 表头动态决定（第一列 key，其余每列一种语言）：
 * - app/i18n/<lang>.json：每种语言一个客户端消息文件
 * - app/i18n/languages.json：语言列表 [{ lang, label }]，供运行时判断/切换
 * - server/i18n/messages.json：服务端消息（server.* 前缀）
 *
 * 用法：node scripts/generate-i18n.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const csvPath = resolve(__dirname, '../i18n/languages.csv')
const appI18nDir = resolve(__dirname, '../app/i18n')
const serverI18nDir = resolve(__dirname, '../server/i18n')

mkdirSync(appI18nDir, { recursive: true })
mkdirSync(serverI18nDir, { recursive: true })

// 简易 CSV 解析：支持双引号字段、字段内逗号与转义引号（""）
function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (ch !== '\r') {
      field += ch
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

function writeJson(filePath, data) {
  writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n')
}

const rows = parseCsv(readFileSync(csvPath, 'utf8')).filter((r) => r.length > 0)
const langs = rows[0].slice(1).map((l) => l.trim())

const clientByLang = Object.fromEntries(langs.map((lang) => [lang, {}]))
const serverByLang = Object.fromEntries(langs.map((lang) => [lang, {}]))

for (const row of rows.slice(1)) {
  const key = row[0]?.trim()
  if (!key) continue
  langs.forEach((lang, i) => {
    const value = (row[i + 1] ?? '').trim()
    if (!value && !key.startsWith('server.')) {
      console.warn(`[i18n] 缺少 ${lang} 翻译: ${key}`)
    }
    // 空值视为未翻译，不写入语言文件（运行时回退到默认语言）
    if (!value) return
    const target = key.startsWith('server.') ? serverByLang[lang] : clientByLang[lang]
    target[key] = value
  })
}

// 语言列表：label 取各语言的 lang.name（语言自称），缺失时回退为语言代码
const languages = langs.map((lang) => ({
  lang,
  label: clientByLang[lang]['lang.name'] || lang
}))

for (const lang of langs) {
  writeJson(resolve(appI18nDir, `${lang}.json`), clientByLang[lang])
}
writeJson(resolve(appI18nDir, 'languages.json'), languages)
writeJson(resolve(serverI18nDir, 'messages.json'), serverByLang)

// 清理：删除已不在 CSV 语言列表中的旧语言文件（如某语言列被移除）
for (const file of readdirSync(appI18nDir)) {
  if (file === 'languages.json' || file === 'index.ts') continue
  if (!langs.includes(file.replace(/\.json$/, ''))) {
    rmSync(resolve(appI18nDir, file))
  }
}

const clientCount = Object.keys(clientByLang[langs[0] ?? ''] ?? {}).length
const serverCount = Object.keys(serverByLang[langs[0] ?? ''] ?? {}).length
console.log(
  `[i18n] 已生成语言文件: ${langs.join(', ')}（客户端 ${clientCount} 条/语言，服务端 ${serverCount} 条/语言）`
)
