/**
 * 压测数据灌入脚本
 *
 * 把 seed-stress-data.json 里的真实站点通过 HTTP API 灌进目标实例，
 * 用于观察浏览器端在大量站点下的渲染表现（项目没有虚拟滚动，卡片全量渲染）。
 *
 * 目标实例地址与帐号必须由调用方给出，脚本内不保存任何凭据：
 *   node scripts/seed-stress-data.mjs --base http://host:port --user admin --pass xxx --seed
 * 也可以用环境变量 SEED_BASE / SEED_USER / SEED_PASS。
 *
 * 子命令:
 *   --verify   探活主站与候选子域，生成 verified.json 缓存
 *   --seed     灌库（无缓存则先自动探活）
 *   --dry      只打印统计，不写库
 *
 * 可调参数:
 *   --per-cat / SEED_PER_CAT        每个分类最多取多少站点，默认 13（约 208 站）
 *   SEED_CONCURRENCY                探活并发数，默认 24
 *   SEED_PROBE_TIMEOUT              单次探活超时毫秒，默认 9000
 *
 * 注意: 脚本每次运行都会新建环境和分类，对同一帐号重复执行会产生重复分类。
 * 重跑前需要先清掉该帐号的数据。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DATA_FILE = path.join(HERE, 'seed-stress-data.json')
const VERIFIED_FILE = path.join(HERE, 'verified.json')

function parseArgs(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (!arg.startsWith('--')) continue
    const key = arg.slice(2)
    const next = argv[i + 1]
    if (next && !next.startsWith('--')) {
      out[key] = next
      i++
    } else {
      out[key] = true
    }
  }
  return out
}

const cli = parseArgs(process.argv.slice(2))

const BASE = cli.base || process.env.SEED_BASE
const USERNAME = cli.user || process.env.SEED_USER
const PASSWORD = cli.pass || process.env.SEED_PASS
const PER_CAT = Number(cli['per-cat'] || process.env.SEED_PER_CAT || 13)
const CONCURRENCY = Number(process.env.SEED_CONCURRENCY || 24)
const PROBE_TIMEOUT = Number(process.env.SEED_PROBE_TIMEOUT || 9000)

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const ENVIRONMENTS = [
  { name: '生产', color: '#10b981' },
  { name: '测试', color: '#f59e0b' },
  { name: '开发', color: '#3b82f6' }
]

// ---------- 通用 ----------

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length)
  let cursor = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++
      results[index] = await worker(items[index], index)
    }
  })
  await Promise.all(runners)
  return results
}

function registrableDomain(hostname) {
  const parts = hostname.split('.').filter(Boolean)
  if (parts.length < 2) return null
  const twoPartTld = ['com.cn', 'net.cn', 'org.cn', 'gov.cn', 'edu.cn', 'co.uk', 'com.hk', 'co.jp', 'com.tw']
  const tail2 = parts.slice(-2).join('.')
  const tail3 = parts.slice(-3).join('.')
  return twoPartTld.includes(tail2) ? tail3 : tail2
}

/** HEAD 优先，失败退 GET；403/405 也认为站点是活的（说明域名可达） */
async function probe(url) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const res = await fetch(url, {
        method,
        redirect: 'follow',
        headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
        signal: AbortSignal.timeout(PROBE_TIMEOUT)
      })
      if (res.ok) return { ok: true, status: res.status, finalUrl: res.url }
      if (res.status === 403 || res.status === 405 || res.status === 429) {
        return { ok: true, status: res.status, finalUrl: res.url, degraded: true }
      }
      if (method === 'HEAD' && res.status >= 400) continue
      return { ok: false, status: res.status, finalUrl: res.url }
    } catch (err) {
      if (method === 'HEAD') continue
      return { ok: false, error: err.name === 'TimeoutError' ? 'timeout' : String(err.message || err).slice(0, 80) }
    }
  }
  return { ok: false, error: 'unreachable' }
}

function candidateAlts(entry) {
  const out = []
  const push = (u) => {
    if (u && !out.includes(u)) out.push(u)
  }
  for (const a of entry.alt || []) push(a)

  let parsed
  try {
    parsed = new URL(entry.url)
  } catch {
    return out
  }
  const reg = registrableDomain(parsed.hostname)
  if (!reg) return out

  const prefixes = ['www', 'docs', 'api', 'app', 'console', 'status', 'blog', 'help', 'm', 'dash']
  for (const p of prefixes) {
    const host = `${p}.${reg}`
    if (host === parsed.hostname) continue
    push(`https://${host}`)
  }
  return out
}

// ---------- 数据集裁剪 ----------

function loadTrimmed() {
  const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))
  const byCat = new Map()
  for (const item of raw) {
    if (!byCat.has(item.cat)) byCat.set(item.cat, [])
    byCat.get(item.cat).push(item)
  }
  const trimmed = []
  for (const [cat, items] of byCat) {
    trimmed.push(...items.slice(0, PER_CAT).map((x) => ({ ...x, cat })))
  }
  return trimmed
}

// ---------- 校验 ----------

async function verify(entries) {
  console.log(`[verify] 站点数 ${entries.length}，开始探活...`)

  const probed = await mapLimit(entries, CONCURRENCY, async (entry) => {
    const main = await probe(entry.url)
    if (!main.ok) {
      console.log(`  [drop] ${entry.name} 主站不可达: ${entry.url} (${main.error || main.status})`)
      return null
    }

    const alts = []
    for (const candidate of candidateAlts(entry)) {
      if (alts.length >= 2) break
      const r = await probe(candidate)
      if (r.ok) alts.push(candidate)
    }
    return { ...entry, mainUrl: entry.url, alts }
  })

  const kept = probed.filter(Boolean)
  const dropped = entries.length - kept.length
  const with3 = kept.filter((k) => k.alts.length >= 2).length
  const with2 = kept.filter((k) => k.alts.length === 1).length
  const with1 = kept.filter((k) => k.alts.length === 0).length

  console.log(`[verify] 保留 ${kept.length}，丢弃 ${dropped}`)
  console.log(`[verify] 3 条 URL: ${with3}，2 条: ${with2}，仅 1 条: ${with1}`)

  fs.writeFileSync(VERIFIED_FILE, JSON.stringify(kept, null, 2), 'utf8')
  console.log(`[verify] 写入 ${VERIFIED_FILE}`)
  return kept
}

// ---------- 灌库 ----------

async function api(method, pathname, { body, cookie } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  })
  const setCookie = res.headers.getSetCookie?.() ?? []
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = { raw: text.slice(0, 300) }
  }
  if (!res.ok) throw new Error(`${method} ${pathname} -> ${res.status} ${text.slice(0, 300)}`)
  return { json, setCookie }
}

async function login() {
  const { json, setCookie } = await api('POST', '/api/auth/login', {
    body: { username: USERNAME, password: PASSWORD, keepLoggedIn: true }
  })
  if (!json?.success) throw new Error(`登录失败: ${JSON.stringify(json)}`)
  const sid = setCookie.map((c) => c.split(';')[0]).find((c) => c.startsWith('sessionid='))
  if (!sid) throw new Error('未拿到 sessionid cookie')
  console.log(`[seed] 已登录 ${json.user.username} (role=${json.user.role})`)
  return sid
}

async function seed(entries, { dry = false } = {}) {
  const cats = [...new Set(entries.map((e) => e.cat))]
  const totalUrls = entries.reduce((n, e) => n + 1 + e.alts.length, 0)

  console.log(`[seed] 目标实例 ${BASE ?? '(dry-run 未指定)'}`)
  console.log(`[seed] 分类 ${cats.length} 个 / 站点 ${entries.length} 个 / URL ${totalUrls} 条`)
  console.log(`[seed] 环境 ${ENVIRONMENTS.map((e) => e.name).join('、')}`)
  if (dry) {
    console.log('[seed] dry-run，未写库')
    for (const c of cats) console.log(`   - ${c}: ${entries.filter((e) => e.cat === c).length}`)
    return
  }

  const cookie = await login()
  const opts = { cookie }

  const envIds = {}
  for (let i = 0; i < ENVIRONMENTS.length; i++) {
    const { json } = await api('POST', '/api/environments', {
      ...opts,
      body: { ...ENVIRONMENTS[i], sort_order: (i + 1) * 100 }
    })
    envIds[ENVIRONMENTS[i].name] = json.id
    console.log(`[seed] 环境 ${ENVIRONMENTS[i].name} -> ${json.id}`)
  }

  const catIds = {}
  for (let i = 0; i < cats.length; i++) {
    const { json } = await api('POST', '/api/categories', {
      ...opts,
      body: { name: cats[i], sort_order: (i + 1) * 100 }
    })
    catIds[cats[i]] = json.id
  }
  console.log(`[seed] 已创建 ${cats.length} 个分类`)

  let done = 0
  const failures = []
  // 串行创建：POST /api/sites 内部会查 max(sort_order)，并发会产生重复排序值
  for (const e of entries) {
    const urls = [
      { environment_id: envIds['生产'], url: e.mainUrl },
      ...(e.alts[0] ? [{ environment_id: envIds['测试'], url: e.alts[0] }] : []),
      ...(e.alts[1] ? [{ environment_id: envIds['开发'], url: e.alts[1] }] : [])
    ]
    try {
      await api('POST', '/api/sites', {
        ...opts,
        body: {
          name: e.name,
          categoryId: catIds[e.cat] || null,
          icon: '',
          remark: e.remark || '',
          urls
        }
      })
      done++
      if (done % 25 === 0) console.log(`[seed] 进度 ${done}/${entries.length}`)
    } catch (err) {
      failures.push({ name: e.name, error: err.message })
      console.log(`[seed] 失败 ${e.name}: ${err.message}`)
    }
  }

  console.log(`[seed] 完成：成功 ${done}，失败 ${failures.length}`)
  if (failures.length) console.log(JSON.stringify(failures, null, 2))
}

// ---------- main ----------

function requireTarget() {
  const missing = [
    ['--base / SEED_BASE', BASE],
    ['--user / SEED_USER', USERNAME],
    ['--pass / SEED_PASS', PASSWORD]
  ].filter(([, v]) => !v).map(([k]) => k)
  if (missing.length) {
    console.error(`[main] 缺少目标实例参数: ${missing.join(', ')}`)
    console.error('[main] 例: node scripts/seed-stress-data.mjs --base http://127.0.0.1:3000 --user admin --pass 123456 --seed')
    process.exit(1)
  }
}

/** 未经探活时的兜底：直接用手写 alt，最多取 2 条 */
function withHandAlts(entries) {
  return entries.map((e) => ({ ...e, mainUrl: e.url, alts: (e.alt ?? []).slice(0, 2) }))
}

/**
 * 用探活缓存补全 entries。缓存按「站点名 + 主站 URL」对齐，
 * 这样改 PER_CAT 或改数据集后不会误用旧结果；缓存里没有的站点退回手写 alt，不重新探活。
 */
function applyCache(entries) {
  if (!fs.existsSync(VERIFIED_FILE)) return withHandAlts(entries)

  const cached = JSON.parse(fs.readFileSync(VERIFIED_FILE, 'utf8'))
  const byKey = new Map(cached.map((c) => [`${c.name}|${c.mainUrl}`, c]))

  const resolved = entries.map((e) => byKey.get(`${e.name}|${e.url}`) ?? withHandAlts([e])[0])
  const hits = resolved.filter((r) => byKey.has(`${r.name}|${r.mainUrl}`)).length
  console.log(`[main] 探活缓存命中 ${hits}/${entries.length}，其余沿用手写备用地址`)
  return resolved
}

const entries = loadTrimmed()
console.log(`[main] 裁剪后站点数 ${entries.length}（每类最多 ${PER_CAT}）`)

try {
  if (cli.dry) {
    await seed(applyCache(entries), { dry: true })
  } else {
    requireTarget()
    // 没有缓存时才真正联网探活
    const verified = fs.existsSync(VERIFIED_FILE) && cli.seed ? applyCache(entries) : await verify(entries)
    if (cli.seed) await seed(verified)
  }
} catch (err) {
  console.error(`[main] 失败: ${err.message}`)
  process.exit(1)
}
