/**
 * 内置背景图配置生成脚本
 * 
 * 扫描 public/bg-images/ 目录，自动生成 app/data/bg-images.json
 * 支持通过 bg-images.meta.json 自定义图片名称
 * 
 * 用法: node scripts/generate-bg-images.mjs
 * 关联: npm run prebuild（在 nuxt build 前自动执行）
 */

import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs'
import { resolve, extname, basename } from 'path'

const BG_IMAGES_DIR = resolve('public/bg-images')
const OUTPUT_FILE = resolve('app/data/bg-images.json')
const META_FILE = resolve('public/bg-images/bg-images.meta.json')

// 支持的图片格式
const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg']

// 读取名称映射（可选）
let nameMap = {}
if (existsSync(META_FILE)) {
  try {
    nameMap = JSON.parse(readFileSync(META_FILE, 'utf-8'))
    console.log(`[bg-images] 已加载名称映射: ${Object.keys(nameMap).length} 条`)
  } catch (e) {
    console.warn('[bg-images] bg-images.meta.json 解析失败，将使用自动生成名称')
  }
}

// 确保目录存在
if (!existsSync(BG_IMAGES_DIR)) {
  mkdirSync(BG_IMAGES_DIR, { recursive: true })
  console.log('[bg-images] 已创建目录 public/bg-images/')
}

// 扫描图片文件
const files = readdirSync(BG_IMAGES_DIR)
  .filter(f => IMAGE_EXTS.includes(extname(f).toLowerCase()))
  .sort()

if (files.length === 0) {
  console.log('[bg-images] public/bg-images/ 中没有找到图片文件')
  writeFileSync(OUTPUT_FILE, JSON.stringify([], null, 2), 'utf-8')
  process.exit(0)
}

// 生成配置
const images = files.map(file => {
  const url = `/bg-images/${file}`

  // 优先使用名称映射
  let name = nameMap[file]

  if (!name) {
    // 从文件名自动生成显示名称
    name = basename(file, extname(file))
      // 移除末尾的数字ID（如 -2411851_1920、_1920）
      .replace(/[-_]\d+[_-]?\d*$/, '')
      // 替换连接符为空格
      .replace(/[-_]/g, ' ')
      // 每个单词首字母大写
      .replace(/\b\w/g, c => c.toUpperCase())
      .trim()
  }

  return { url, name }
})

// 确保输出目录存在
mkdirSync(resolve(OUTPUT_FILE, '..'), { recursive: true })

// 写入配置
writeFileSync(OUTPUT_FILE, JSON.stringify(images, null, 2), 'utf-8')
console.log(`[bg-images] ✅ 已生成 ${images.length} 个内置背景图配置 → ${OUTPUT_FILE}`)
console.table(images)
