#!/usr/bin/env node

const cookies = process.env.COOKIE.split('\n').map(s => s.trim())
const games = process.env.GAMES.split('\n').map(s => s.trim())
const discordWebhook = process.env.DISCORD_WEBHOOK
const discordUser = process.env.DISCORD_USER
const msgDelimiter = ':'
const messages = []
const endpoints = {
  zzz: 'https://sg-act-nap-api.hoyolab.com/event/luna/zzz/os/sign?act_id=e202406031448091',
  gi:  'https://sg-hk4e-api.hoyolab.com/event/sol/sign?act_id=e202102251931481',
  hsr: 'https://sg-public-api.hoyolab.com/event/luna/os/sign?act_id=e202303301540311',
  hi3: 'https://sg-public-api.hoyolab.com/event/mani/sign?act_id=e202110291205111',
  tot: 'https://sg-public-api.hoyolab.com/event/luna/os/sign?act_id=e202202281857121',
  // Petit Planet uses the hyg API game key; pp remains the local GAMES alias.
  pp:  'https://sg-act-public-api.hoyolab.com/event/luna/hyg/os/sign?lang=en-us',
}

// Metadata for rich Discord embeds
const gamesMeta = {
  gi: {
    fullName: 'Genshin Impact',
    gameId: 2,
    author: 'Paimon',
    icon: 'https://fastcdn.hoyoverse.com/static-resource-v2/2024/04/12/b700cce2ac4c68a520b15cafa86a03f0_2812765778371293568.png',
    color: 0xDCC07A, // Warm gold from Genshin's UI and logo
    infoUrl: 'https://sg-hk4e-api.hoyolab.com/event/sol/info',
    homeUrl: 'https://sg-hk4e-api.hoyolab.com/event/sol/home',
  },
  hsr: {
    fullName: 'Honkai: Star Rail',
    gameId: 6,
    author: 'PomPom',
    icon: 'https://fastcdn.hoyoverse.com/static-resource-v2/2024/04/12/74330de1ee71ada37bbba7b72775c9d3_1883015313866544428.png',
    color: 0x4B6ED9, // Blue-purple of the Astral Express logo
    infoUrl: 'https://sg-public-api.hoyolab.com/event/luna/os/info',
    homeUrl: 'https://sg-public-api.hoyolab.com/event/luna/os/home',
  },
  hi3: {
    fullName: 'Honkai Impact 3rd',
    gameId: 1,
    author: 'Kiana',
    icon: 'https://fastcdn.hoyoverse.com/static-resource-v2/2024/02/29/3d96534fd7a35a725f7884e6137346d1_3942255444511793944.png',
    color: 0xE8173D, // Signature red from the HI3 logo
    infoUrl: 'https://sg-public-api.hoyolab.com/event/mani/info',
    homeUrl: 'https://sg-public-api.hoyolab.com/event/mani/home',
  },
  zzz: {
    fullName: 'Zenless Zone Zero',
    gameId: 8,
    author: 'Eous',
    icon: 'https://hyl-static-res-prod.hoyolab.com/communityweb/business/nap.png',
    color: 0xF5C545, // Bright yellow-gold from ZZZ's UI and logo
    infoUrl: 'https://sg-public-api.hoyolab.com/event/luna/zzz/os/info',
    homeUrl: 'https://sg-public-api.hoyolab.com/event/luna/zzz/os/home',
  },
  tot: {
    fullName: 'Tears of Themis',
    gameId: 4,
    author: 'Rosa',
    icon: 'https://hyl-static-res-prod.hoyolab.com/communityweb/business/tot.png',
    color: 0x8B5BDE, // Purple from Tears of Themis branding
    infoUrl: 'https://sg-public-api.hoyolab.com/event/luna/os/info',
    homeUrl: 'https://sg-public-api.hoyolab.com/event/luna/os/home',
  },
  pp: {
    fullName: 'Petit Planet',
    author: 'Petit Planet',
    color: 0x7FD1C7, // Placeholder soft teal — not researched from official branding
    gameId: 10,
    simple: true,    // Keep the existing minimal check-in embed
    actId: 'e202611201450041',
    signGame: 'hyg', // HoYoLAB API identifier, distinct from the local pp alias
  },
}

// Stores successful check-in data for rich embeds
const checkInResults = []
// Stores error data for rich error embeds
const errorEmbeds = []

// Code redemption endpoints. Existing games keep their known working exchange APIs.
const redeemableGames = {
  gi:  { param: 'genshin',  baseUrl: 'https://sg-hk4e-api.hoyoverse.com/common/apicdkey/api/webExchangeCdkey',         method: 'GET',  bizKey: 'hk4e_global',  regionMap: { SEA: 'os_asia', NA: 'os_usa', EU: 'os_euro', TW: 'os_cht' } },
  hsr: { param: 'starrail', baseUrl: 'https://sg-hkrpg-api.hoyoverse.com/common/apicdkey/api/webExchangeCdkeyRisk',    method: 'POST', bizKey: 'hkrpg_global', regionMap: { NA: 'prod_official_usa', EU: 'prod_official_eur', SEA: 'prod_official_asia', TW: 'prod_official_cht' } },
  zzz: { param: 'zenless',  baseUrl: 'https://public-operation-nap.hoyoverse.com/common/apicdkey/api/webExchangeCdkey', method: 'GET',  bizKey: 'nap_global',   regionMap: { TW: 'prod_gf_sg', SEA: 'prod_gf_jp', EU: 'prod_gf_eu', NA: 'prod_gf_us' } },
  pp: { baseUrl: 'https://hyg-sdk-os.hoyoverse.com/common/apicdkey/api/webExchangeCdkeyRisk', method: 'POST', bizKey: 'hyg_global', codeSource: 'https://www.pockettactics.com/petit-planet/codes' },
}



const USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

function fixRegion(region) {
  const map = {
    os_cht: 'TW', prod_gf_sg: 'TW', prod_official_cht: 'TW',
    os_asia: 'SEA', prod_gf_jp: 'SEA', prod_official_asia: 'SEA',
    eur01: 'EU', os_euro: 'EU', prod_gf_eu: 'EU', prod_official_eur: 'EU',
    usa01: 'NA', os_usa: 'NA', prod_gf_us: 'NA', prod_official_usa: 'NA',
  }
  return map[region] ?? 'Unknown'
}

async function getAccountDetails(cookie, game) {
  const meta = gamesMeta[game]
  if (!meta) return null

  try {
    const ltuid = cookie.match(/ltuid(?:|_v2)=([^;]+)/)?.[1]
    if (!ltuid) throw new Error('Could not extract ltuid from cookie')

    const res = await fetch(`https://bbs-api-os.hoyolab.com/game_record/card/wapi/getGameRecordCard?uid=${ltuid}`, {
      headers: { 'User-Agent': USER_AGENT, Cookie: cookie }
    })
    const data = await res.json()
    if (data.retcode !== 0) throw new Error(`getGameRecordCard failed: ${JSON.stringify(data)}`)

    const account = data.data.list.find(a => game === 'pp'
      ? (String(a.game_name ?? '').toLowerCase() === 'petit planet' || Number(a.game_id) === 10) && a.game_role_id && a.region
      : a.game_id === meta.gameId)
    if (!account) throw new Error(`No ${meta.fullName} account found for ltuid ${ltuid}`)

    return {
      uid: account.game_role_id,
      nickname: account.nickname,
      rank: account.level,
      region: fixRegion(account.region),
      rawRegion: account.region,
    }
  } catch (e) {
    log('debug', `getAccountDetails(${game}): ${e.message}`)
    return null
  }
}

async function getSignInfo(cookie, game) {
  const meta = gamesMeta[game]
  if (!meta) return null

  try {
    const actId = new URL(endpoints[game]).searchParams.get('act_id')
    const res = await fetch(`${meta.infoUrl}?act_id=${actId}`, {
      headers: { Cookie: cookie, 'x-rpc-signgame': game }
    })
    const data = await res.json()
    if (data.retcode !== 0) return null

    return {
      total: data.data.total_sign_day,
      today: data.data.today,
      isSigned: data.data.is_sign,
    }
  } catch (e) {
    log('debug', `getSignInfo(${game}): ${e.message}`)
    return null
  }
}

async function getAwards(cookie, game) {
  const meta = gamesMeta[game]
  if (!meta) return null

  try {
    const actId = new URL(endpoints[game]).searchParams.get('act_id')
    const res = await fetch(`${meta.homeUrl}?act_id=${actId}`, {
      headers: { Cookie: cookie, 'x-rpc-signgame': game }
    })
    const data = await res.json()
    if (data.retcode !== 0) return null

    return data.data.awards
  } catch (e) {
    log('debug', `getAwards(${game}): ${e.message}`)
    return null
  }
}

// Petit Planet: discover actual role and region, never guess from the UID.
// Role discovery follows HoYoLAB's binding API; some accounts may not expose hyg_global yet.
async function getRedemptionAccount(cookie, game) {
  if (game !== 'pp') return getAccountDetails(cookie, game)
  const valid = role => /^\d+$/.test(String(role?.game_uid ?? '')) &&
    /^[a-zA-Z0-9_]{2,64}$/.test(String(role?.region ?? ''))
  const toAccount = role => ({ uid: String(role.game_uid), nickname: role.nickname ?? 'Petit Planet',
    rank: role.level ?? '-', region: role.region_name ?? role.region, rawRegion: role.region })
  const urls = [
    ['https://api-account-os.hoyolab.com/binding/api/getUserGameRolesByLtoken', cookie],
    ['https://api-account-os.hoyoverse.com/binding/api/getUserGameRolesByCookie?game_biz=hyg_global', extractRedemptionCookie(cookie)],
  ]
  for (const [url, auth] of urls) {
    if (!auth) continue
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Cookie: auth }, redirect: 'error', signal: AbortSignal.timeout(15000) })
      const json = await res.json()
      if (!res.ok || json.retcode !== 0 || !Array.isArray(json.data?.list)) continue
      const roles = json.data.list.filter(r => valid(r) && (r.game_biz === 'hyg_global' ||
        (url.includes('game_biz=hyg_global') && !r.game_biz)))
      if (roles.length) return toAccount(roles.find(r => r.is_chosen === true) ?? roles[0])
    } catch (e) { log('debug', 'Petit Planet role lookup:', e.message) }
  }
  const card = await getAccountDetails(cookie, game)
  if (card && valid({ game_uid: card.uid, region: card.rawRegion })) return card
  // Optional per-account override, only if the user supplies an exact API region.
  try {
    const id = cookie.match(/(?:^|;\s*)ltuid(?:_v2)?=([^;]+)/)?.[1]
    const manual = JSON.parse(process.env.PP_ROLES || '{}')[id]
    if (valid({ game_uid: manual?.uid, region: manual?.region })) {
      return toAccount({ game_uid: manual.uid, region: manual.region, nickname: manual.nickname })
    }
  } catch (e) { log('debug', 'Invalid PP_ROLES configuration') }
  log('info', game, 'Redemption skipped: Petit Planet role/region unavailable. Configure PP_ROLES if needed.')
  return null
}

// --- Persistent redeemed codes via local cache file ---
// The workflow caches this file between runs using actions/cache

import { readFileSync, writeFileSync, existsSync } from 'fs'
import { createHash } from 'node:crypto'

const CACHE_FILE = '.redeemed-codes.json'

// Returns { gi: Set(['CODE1', 'CODE2']), hsr: Set([...]), ... }
function loadRedeemedCodes() {
  try {
    if (!existsSync(CACHE_FILE)) {
      console.log('[redeemed-codes] No cache file found, starting fresh')
      return {}
    }
    const parsed = JSON.parse(readFileSync(CACHE_FILE, 'utf8'))
    const result = Object.fromEntries(Object.entries(parsed).filter(([k, v]) => k.startsWith('v2:') && Array.isArray(v)).map(([k, v]) => [k, new Set(v)]))
    console.log('[redeemed-codes] Loaded confirmed role-specific cache')
    return result
  } catch (e) {
    console.log(`[redeemed-codes] load error: ${e.message}`)
    return {}
  }
}

function saveRedeemedCodes(codesMap) {
  try {
    const serialized = JSON.stringify(
      Object.fromEntries(Object.entries(codesMap).map(([k, v]) => [k, [...v]])),
      null, 2
    )
    writeFileSync(CACHE_FILE, serialized, 'utf8')
    console.log('[redeemed-codes] Saved confirmed role-specific cache')
  } catch (e) {
    console.log(`[redeemed-codes] save error: ${e.message}`)
  }
}

// Official feed first, plus existing third-party feed for broader coverage.
// Only official HoYoLAB requests receive cookies; public sources never do.
async function fetchActiveCodes(game, cookie) {
  const config = redeemableGames[game]
  if (!config) return []
  const found = new Set()
  const add = code => {
    if (typeof code === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(code.trim())) found.add(code.trim())
  }
  const request = (url, headers = {}) => fetch(url, {
    headers, redirect: 'error', signal: AbortSignal.timeout(20000)
  })
  const gameId = gamesMeta[game]?.gameId
  if (gameId) {
    try {
      const res = await request(`https://bbs-api-os.hoyolab.com/community/painter/wapi/circle/channel/guide/material?game_id=${gameId}`,
        { 'User-Agent': USER_AGENT, Cookie: cookie })
      const data = await res.json()
      if (!res.ok || data.retcode !== 0 || !Array.isArray(data.data?.modules)) throw new Error('Official feed unavailable')
      for (const module of data.data.modules) {
        for (const bonus of (Array.isArray(module?.exchange_group?.bonuses) ? module.exchange_group.bonuses : [])) add(bonus?.exchange_code)
      }
    } catch (e) { log('debug', `Official code feed (${game}): ${e.message}`) }
  }
  try {
    if (config.param) {
      const res = await request(`https://api.ennead.cc/mihoyo/${config.param}/codes`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      if (Array.isArray(data.active)) for (const item of data.active) add(typeof item === 'string' ? item : item?.code)
    } else if (config.codeSource) {
      const res = await request(config.codeSource, { 'User-Agent': USER_AGENT })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const html = await res.text()
      if (html.length > 3 * 1024 * 1024) throw new Error('Code page too large')
      // Restrict parsing to the active-code list, excluding the expired list and unrelated articles.
      const start = html.search(/(?:all the active|active|new)\s+Petit Planet codes\s*:/i)
      if (start < 0) throw new Error('Active code section not found')
      const section = html.slice(start)
      const ul = section.match(/<ul\b[^>]*>([\s\S]*?)<\/ul>/i)?.[1] ?? ''
      for (const match of ul.matchAll(/<li\b[^>]*>\s*(?:<[^>]+>\s*)*([A-Za-z0-9_-]{4,64})(?=\s*(?:<|&nbsp;|[-–:]))/gi)) add(match[1])
    }
  } catch (e) { log('debug', `Public code feed (${game}): ${e.message}`) }
  if (!found.size) log('debug', `No active codes found for ${game}`)
  return [...found].slice(0, 60).map(code => ({ code }))
}

function extractRedemptionCookie(rawCookie) {
  // The redemption API only accepts cookie_token(_v2) + account_id(_v2)
  const fields = {}
  for (const part of rawCookie.split(';')) {
    const [k, ...rest] = part.trim().split('=')
    if (k && rest.length) fields[k.trim()] = rest.join('=').trim()
  }

  log('debug', 'Cookie fields found:', Object.keys(fields).join(', '))

  const cookieToken = fields['cookie_token_v2'] ?? fields['cookie_token']
  const accountId   = fields['account_id_v2']   ?? fields['account_id']

  if (!cookieToken || !accountId) return null

  const tokenKey = fields['cookie_token_v2'] ? 'cookie_token_v2' : 'cookie_token'
  const idKey    = fields['account_id_v2']   ? 'account_id_v2'   : 'account_id'

  return `${idKey}=${accountId}; ${tokenKey}=${cookieToken}`
}

async function redeemCode(game, account, code) {
  const config = redeemableGames[game]
  const internalRegion = game === 'pp' ? account.rawRegion : config.regionMap[account.region]
  if (!internalRegion) {
    log('debug', `redeemCode: unknown region ${account.region} for ${game}`)
    return { success: false, message: `Unknown region: ${account.region}` }
  }

  const redemptionCookie = extractRedemptionCookie(account.cookie)
  if (!redemptionCookie) {
    return { success: false, message: 'Missing cookie_token or account_id in cookie' }
  }

  const params = new URLSearchParams({
    t: Date.now(),
    lang: 'en',
    uid: account.uid,
    region: internalRegion,
    cdkey: code,
    game_biz: config.bizKey,
  })
  if (game === 'gi') params.set('sLangKey', 'en-us')

  const isPetit = game === 'pp'
  const url = isPetit ? config.baseUrl : `${config.baseUrl}?${params}`
  const headers = { 'User-Agent': USER_AGENT, Cookie: redemptionCookie }
  const options = { method: config.method, headers }
  if (isPetit) {
    headers['Content-Type'] = 'application/json'
    headers['x-rpc-game_biz'] = config.bizKey
    options.body = JSON.stringify({
      cdkey: code, game_biz: config.bizKey, region: internalRegion,
      uid: String(account.uid), lang: 'en-us',
    })
    log('debug', 'Petit Planet redemption request:', options.method, config.bizKey, internalRegion)
  }
  try {
    const res = await fetch(url, {
      ...options,
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    })
    if (res.status === 429 || res.headers.has('retry-after')) {
      const raw = res.headers.get('retry-after')
      const seconds = raw == null ? 15 : (/^\d+$/.test(raw) ? Number(raw) : (Date.parse(raw) - Date.now()) / 1000)
      return { success: false, cooldown: true, retryAfter: Number.isFinite(seconds) ? Math.max(15, seconds) : 15, message: `Rate limited (HTTP ${res.status})` }
    }
    if (!res.ok) return { success: false, message: `HTTP ${res.status}; outcome unconfirmed` }
    const data = await res.json()
    log('debug', `redeemCode(${game}, ${code}):`, data)

    const retcode = Number(data.retcode)
    if (data.retcode == null || !Number.isFinite(retcode)) return { success: false, message: 'Invalid redemption response' }
    if (data.data?.is_risk || Number(data.data?.risk_code ?? 0) !== 0) return { success: false, stop: true, message: 'Verification required; redeem manually' }
    // Existing provider codes: do not treat generic failures as globally expired.
    const alreadyRedeemed = retcode === -2017 || retcode === -2018
    const invalidCode     = retcode === -2003
    const onCooldown      = retcode === -2016

    if (game === 'pp' && retcode === -1048) {
      return { success: false, stop: true, retcode, message: 'System busy (-1048); redemption not confirmed. Try the official redemption page before running again.' }
    }

    if (onCooldown) {
      return { success: false, cooldown: true, retryAfter: 15, message: data.message ?? 'Redemption cooldown' }
    }

    return {
      success: retcode === 0,
      alreadyRedeemed,
      invalidCode,
      stop: retcode === -100 || retcode === -1071,
      retcode,
      message: data.message ?? JSON.stringify(data),
    }
  } catch (e) {
    return { success: false, alreadyRedeemed: false, invalidCode: false, message: e.message }
  }
}

// Load once globally at startup
const allRedeemedCodes = loadRedeemedCodes()

async function redeemCodesForAccount(game, account) {
  if (!extractRedemptionCookie(account.cookie)) {
    log('error', game, 'Code redemption skipped: missing cookie_token or account_id in cookie')
    return []
  }
  const codes = await fetchActiveCodes(game, account.cookie)
  if (!codes.length) return []
  // Legacy game-only cache contains unconfirmed attempts. Do not trust it.
  // Scope confirmed redemptions to the exact game role and region.
  const roleKey = createHash('sha256').update(`${account.rawRegion ?? account.region}:${account.uid}`).digest('hex')
  const cacheKey = `v2:${game}:${roleKey}`
  const cache = allRedeemedCodes[cacheKey] ??= new Set()
  const results = []
  for (const { code } of codes) {
    if (cache.has(code)) continue
    const result = await redeemCode(game, account, code)
    if (result.success || result.alreadyRedeemed) cache.add(code)
    if (!result.alreadyRedeemed && !result.invalidCode) {
      results.push({ code, ...result })
      log('info', game, `Code ${code}: ${result.message}`)
    } else if (result.invalidCode) {
      log('debug', game, `Code ${code}: ${result.message}; not cached as redeemed`)
    }
    if (result.stop) break
    // Do not replay throttled requests immediately or send further requests during a long cooldown.
    if (result.cooldown) {
      if (result.retryAfter > 60) break
      await sleep(result.retryAfter * 1000)
    } else await sleep(15000)
  }
  return results
}

let hasErrors = false
let latestGames = []

async function run(cookie, games, accountNumber = 1) {
  if (!games) {
    games = latestGames
  } else {
    games = games.split(' ')
    latestGames = games
  }

  for (let game of games) {
    game = game.toLowerCase()

    log('debug', `\n----- CHECKING IN FOR ${game} -----`)

    if (!(game in endpoints)) {
      log('error', `Game ${game} is invalid. Available games are: zzz, gi, hsr, hi3, tot, and pp`)
      continue
    }

    // begin check in
    const endpoint = endpoints[game]
    const url = new URL(endpoint)
    const actId = url.searchParams.get('act_id') ?? gamesMeta[game]?.actId

    url.searchParams.set('lang', 'en-us')

    const body = JSON.stringify(game === 'pp'
      ? { act_id: actId }
      : { lang: 'en-us', act_id: actId })

    // headers from valid browser request
    const headers = new Headers()

    headers.set('accept', 'application/json, text/plain, */*')
    headers.set('accept-encoding', 'gzip, deflate, br, zstd')
    headers.set('accept-language', 'en-US,en;q=0.6')
    headers.set('connection', 'keep-alive')

    headers.set('origin', 'https://act.hoyolab.com')
    headers.set('referrer', 'https://act.hoyolab.com')
    headers.set('content-type', 'application.json;charset=UTF-8')
    headers.set('cookie', cookie)

    headers.set('sec-ch-ua', '"Not/A)Brand";v="8", "Chromium";v="126", "Brave";v="126"')
    headers.set('sec-ch-ua-mobile', '?0')
    headers.set('sec-ch-ua-platform', '"Linux"')
    headers.set('sec-fetch-dest', 'empty')
    headers.set('sec-fech-mode', 'cors')
    headers.set('sec-fetch-site', 'same-site')
    headers.set('sec-gpc', '1')

    headers.set('x-rpc-signgame', gamesMeta[game]?.signGame ?? game)

    if (game === 'pp') {
      headers.set('content-type', 'application/json;charset=UTF-8')
      headers.set('referer', 'https://act.hoyolab.com/planet/mx-community/signin/index.html')
    }

    headers.set('user-agent', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36')

    const res = await fetch(url, { method: 'POST', headers, body, ...(game === 'pp' ? { redirect: 'error', signal: AbortSignal.timeout(20000) } : {}) })
    const json = await res.json()
    const code = String(json.retcode)
    const successCodes = {
      '0': 'Successfully checked in!',
      '-5003': 'Already checked in for today',
    }

    // A risk challenge is not a successful check-in, even if retcode is 0.
    if (game === 'pp' && code === '0' && (json.data?.is_risk || Number(json.data?.risk_code ?? 0) !== 0)) {
      const errorMessage = 'Verification required. Please check in manually on HoYoLAB.'
      log('error', game, errorMessage)
      if (discordWebhook) errorEmbeds.push({ game, meta: gamesMeta[game], message: errorMessage })
      continue
    }

    // success responses
    if (code in successCodes) {
      const alreadySigned = code === '-5003'
      log('info', game, `${successCodes[code]}`)

      // Games without game record support (e.g. Petit Planet) get a minimal embed
      if (gamesMeta[game]?.simple) {
        const entry = { game, meta: gamesMeta[game], account: null, alreadySigned, result: successCodes[code] }
        if (discordWebhook) checkInResults.push(entry)
        if (!alreadySigned && redeemableGames[game]) {
          const account = await getRedemptionAccount(cookie, game)
          if (account) {
            const codeResults = await redeemCodesForAccount(game, { ...account, cookie })
            if (codeResults.length && discordWebhook) {
              entry.codeResults = codeResults
              entry.redemptionAccount = account
            }
          }
        }
        continue
      }

      // Fetch rich data for Discord embed
      if (gamesMeta[game] && discordWebhook) {
        const [account, signInfo, awards] = await Promise.all([
          getAccountDetails(cookie, game),
          getSignInfo(cookie, game),
          getAwards(cookie, game),
        ])

        if (account && signInfo && awards) {
          const totalToday = signInfo.total
          const awardIndex = Math.max(0, totalToday - 1)
          const award = awards[awardIndex]

          checkInResults.push({
            game,
            meta: gamesMeta[game],
            account,
            total: totalToday,
            alreadySigned,
            result: successCodes[code],
            award: award ? { name: award.name, count: award.cnt, icon: award.icon } : null,
          })

          // Attempt code redemption for supported games (skip if already signed today)
          if (!alreadySigned && redeemableGames[game]) {
            const codeResults = await redeemCodesForAccount(game, { ...account, cookie })
            if (codeResults.length > 0) {
              checkInResults[checkInResults.length - 1].codeResults = codeResults
            }
          }
        }
      }

      continue
    }

    // error responses
    const errorCodes = {
      '-100': 'Your cookie has expired or is invalid. Please update your COOKIE secret',
      '-10002': "You haven't played this game",
      '-500012': 'HoYoLAB reports the event has ended (-500012). Verify the activity ID and API game identifier.',
    }

    log('debug', game, `HTTP status`, res.status, 'Trace ID', res.headers.get('x-trace-id'))
    log('debug', game, `Response`, json)

    const errorMessage = errorCodes[code] ?? 'Undocumented error — report to Issues page if this persists'
    log('error', game, errorMessage)

    // Expired cookie affects every game on this account: send a single alert and stop
    if (code === '-100') {
      if (discordWebhook) {
        errorEmbeds.push({ cookieExpired: true, accountNumber, message: errorMessage })
      }
      break
    }

    if (gamesMeta[game] && discordWebhook) {
      errorEmbeds.push({ game, meta: gamesMeta[game], message: errorMessage })
    }
  }
}

// custom log function to store messages
function log(type, ...data) {

  // log to real console
  console[type](...data)

  // ignore debug and toggle hasErrors
  switch (type) {
    case 'debug': return
    case 'error': hasErrors = true
  }

  // check if it's a game specific message, and set it as uppercase for clarity, and add delimiter
  if(data[0] in endpoints) {
    data[0] = data[0].toUpperCase() + msgDelimiter
  }

  // serialize data and add to messages
  const string = data
    .map(value => {
      if (typeof value === 'object') {
        return JSON.stringify(value, null, 2).replace(/^"|"$/, '')
      }

      return value
    })
    .join(' ')

  messages.push({ type, string })
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// Posts a single webhook request, respecting Discord rate limits via retry-after
async function webhookPost(payload) {
  while (true) {
    const res = await fetch(discordWebhook, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })

    if (res.status === 429) {
      const retryData = await res.json().catch(() => ({}))
      const retryAfter = (retryData.retry_after ?? 1) * 1000
      log('debug', `Discord rate limited, retrying after ${retryAfter}ms`)
      await sleep(retryAfter)
      continue
    }

    return res
  }
}

async function sendDiscordEmbed(entry) {
  // Use a muted grey for already-signed embeds, game color for fresh check-ins
  const embedColor = entry.alreadySigned ? 0x9B9B9B : entry.meta.color

  const fields = entry.account
    ? [
        { name: 'Nickname',        value: String(entry.account.nickname), inline: true },
        { name: 'UID',             value: String(entry.account.uid),      inline: true },
        { name: 'Rank',            value: String(entry.account.rank),     inline: true },
        { name: 'Region',          value: String(entry.account.region),   inline: true },
        ...(entry.award ? [{ name: "Today's Reward", value: `${entry.award.name} x${entry.award.count}`, inline: true }] : []),
        { name: 'Total Check-Ins', value: String(entry.total),            inline: true },
        { name: 'Result',          value: entry.result,                   inline: false },
      ]
    : [{ name: 'Result', value: entry.result, inline: false }]

  const embed = {
    color: embedColor,
    title: `${entry.meta.fullName} Daily Check-In`,
    author: {
      name: entry.account ? `${entry.account.uid} - ${entry.account.nickname}` : entry.meta.fullName,
      icon_url: entry.meta.icon,
    },
    fields,
    ...(entry.award ? { thumbnail: { url: entry.award.icon } } : {}),
    timestamp: new Date().toISOString(),
    footer: { text: `${entry.meta.fullName} Daily Check-In` },
  }

  const res = await webhookPost({
    username: entry.meta.author,
    avatar_url: entry.meta.icon,
    embeds: [embed],
  })

  if (res.status !== 204) {
    log('error', `Error sending Discord embed for ${entry.meta.fullName}`)
  }
}

async function sendCodeEmbed(entry) {
  if (!entry.codeResults?.length) return

  const codeLines = entry.codeResults.map(r =>
    `\`${r.code}\` — ${r.success ? '✅' : '❌'} ${r.message}`
  )

  const embed = {
    color: entry.meta.color,
    title: `${entry.meta.fullName} Code Redemption`,
    author: {
      name: entry.redemptionAccount || entry.account ? `${(entry.redemptionAccount ?? entry.account).uid} - ${(entry.redemptionAccount ?? entry.account).nickname}` : entry.meta.fullName,
      icon_url: entry.meta.icon,
    },
    fields: codeLines.reduce((fields, line) => {
      const last = fields.at(-1)
      const safeLine = line.slice(0, 1000)
      if (last && last.value.length + safeLine.length + 1 <= 1024) last.value += '\n' + safeLine
      else if (fields.length < 5) fields.push({ name: 'Codes', value: safeLine, inline: false })
      return fields
    }, []),
    timestamp: new Date().toISOString(),
    footer: { text: `${entry.meta.fullName} Code Redemption` },
  }

  const res = await webhookPost({
    username: entry.meta.author,
    avatar_url: entry.meta.icon,
    embeds: [embed],
  })

  if (res.status !== 204) {
    log('error', `Error sending code embed for ${entry.meta.fullName}`)
  }
}

async function sendCookieExpiredEmbed(entry) {
  const embed = {
    color: 0xFF0000,
    title: '⚠️ HoYoLAB Cookie Expired',
    description:
      `The cookie for **account ${entry.accountNumber}** has expired or is invalid, so daily check-ins are failing.\n\n` +
      'Log in to HoYoLAB again, copy a fresh cookie, and update the `COOKIE` secret in your GitHub repo ' +
      '(Settings → Secrets and variables → Actions).',
    timestamp: new Date().toISOString(),
    footer: { text: 'HoYoLAB Daily Check-In' },
  }

  const res = await webhookPost({
    username: 'HoYoLAB Check-In',
    ...(discordUser ? { content: `<@${discordUser}>` } : {}),
    embeds: [embed],
  })

  if (res.status !== 204) {
    log('error', `Error sending cookie expired alert for account ${entry.accountNumber}`)
  }
}

async function sendErrorEmbed(entry) {
  if (entry.cookieExpired) return sendCookieExpiredEmbed(entry)

  const embed = {
    color: 0xFF0000,
    title: `${entry.meta.fullName} Daily Check-In — Error`,
    description: `❌ ${entry.message}`,
    author: {
      name: entry.meta.fullName,
      icon_url: entry.meta.icon,
    },
    timestamp: new Date().toISOString(),
    footer: { text: `${entry.meta.fullName} Daily Check-In` },
  }

  const res = await webhookPost({
    username: entry.meta.author,
    avatar_url: entry.meta.icon,
    embeds: [embed],
  })

  if (res.status !== 204) {
    log('error', `Error sending Discord error embed for ${entry.meta.fullName}`)
  }
}

// must be function to return early
async function discordWebhookSend() {
  log('debug', '\n----- DISCORD WEBHOOK -----')

  if (!discordWebhook.toLowerCase().trim().startsWith('https://discord.com/api/webhooks/')) {
    log('error', 'DISCORD_WEBHOOK is not a Discord webhook URL. Must start with `https://discord.com/api/webhooks/`')
    return
  }

  // Send check-in embed followed immediately by code embed (if any) per game
  for (const entry of checkInResults) {
    await sendDiscordEmbed(entry)
    await sleep(500)

    if (entry.codeResults?.length > 0) {
      await sendCodeEmbed(entry)
      await sleep(500)
    }
  }

  // Send one error embed per failed check-in
  for (const entry of errorEmbeds) {
    await sendErrorEmbed(entry)
    await sleep(500)
  }

  log('info', 'Successfully sent message(s) to Discord webhook!')
}

const redeemOnly = process.env.REDEEM_ONLY === 'true'

if (!cookies || !cookies.length) {
  throw new Error('COOKIE environment variable not set!')
}

if (!games || !games.length) {
  throw new Error('GAMES environment variable not set!')
}

if (redeemOnly) {
  // Skip check-in, go straight to code redemption for each account
  for (const index in cookies) {
    log('info', `-- REDEEMING CODES FOR ACCOUNT ${Number(index) + 1} --`)
    const cookie = cookies[index]
    const accountGames = games[index] ? games[index].split(' ') : []

    for (const game of accountGames) {
      const g = game.toLowerCase()
      if (!redeemableGames[g]) continue

      log('debug', `\n----- REDEEMING CODES FOR ${g} -----`)
      const account = await getRedemptionAccount(cookie, g)
      if (!account) continue

      const codeResults = await redeemCodesForAccount(g, { ...account, cookie })
      if (codeResults.length > 0) {
        checkInResults.push({
          game: g,
          meta: gamesMeta[g],
          account: g === 'pp' ? null : account,
          redemptionAccount: account,
          total: 0,
          alreadySigned: false,
          result: 'Code redemption only',
          award: null,
          codeResults,
        })
      }
    }
  }
} else {
  for (const index in cookies) {
    log('info', `-- CHECKING IN FOR ACCOUNT ${Number(index) + 1} --`)
    await run(cookies[index], games[index], Number(index) + 1)
  }
}

if (discordWebhook && URL.canParse(discordWebhook)) {
  await discordWebhookSend()
}

// Save all redeemed codes to cache file once at the end
saveRedeemedCodes(allRedeemedCodes)

if (hasErrors) {
  console.log('')
  throw new Error('Error(s) occured.')
}
