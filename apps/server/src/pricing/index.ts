import { db } from '../db/client'
import { appConfig } from '../db/schema'
import { eq } from 'drizzle-orm'

export type SubscriptionPlan = 'none' | 'pro' | 'max5' | 'max20'

export interface PricingRule {
  match: string // substring match against model name, '' = default/fallback
  inputPer1M: number
  outputPer1M: number
  cacheWritePer1M: number
  cacheReadPer1M: number
}

export interface CostResult {
  costUsd: number
  isSubscription: boolean
  plan: SubscriptionPlan
}

export const DEFAULT_PRICING_RULES: PricingRule[] = [
  { match: 'opus', inputPer1M: 15, outputPer1M: 75, cacheWritePer1M: 18.75, cacheReadPer1M: 1.5 },
  { match: 'haiku', inputPer1M: 0.8, outputPer1M: 4, cacheWritePer1M: 1, cacheReadPer1M: 0.08 },
  // Sonnet / default — matches everything else
  { match: '', inputPer1M: 3, outputPer1M: 15, cacheWritePer1M: 3.75, cacheReadPer1M: 0.3 },
]

// 30-second in-memory cache — avoids a DB read on every session:end
let _cache: { rules: PricingRule[]; plan: SubscriptionPlan; expires: number } | null = null

export function invalidatePricingCache() {
  _cache = null
}

function load(): { rules: PricingRule[]; plan: SubscriptionPlan } {
  if (_cache && _cache.expires > Date.now()) return _cache

  const planRow = db.select().from(appConfig).where(eq(appConfig.key, 'pricing_subscription_plan')).get()
  const rulesRow = db.select().from(appConfig).where(eq(appConfig.key, 'pricing_model_rules')).get()

  const plan = (planRow?.value ?? 'none') as SubscriptionPlan
  let rules = DEFAULT_PRICING_RULES
  if (rulesRow?.value) {
    try {
      rules = JSON.parse(rulesRow.value) as PricingRule[]
    } catch {
      // fall back to defaults
    }
  }

  _cache = { rules, plan, expires: Date.now() + 30_000 }
  return { rules, plan }
}

export function computeCost(
  model: string | null,
  inputTokens: number,
  outputTokens: number,
  cacheWriteTokens: number,
  cacheReadTokens: number,
): CostResult {
  const { rules, plan } = load()
  const m = (model ?? '').toLowerCase()

  // First rule whose non-empty match substring appears in the model name wins.
  // The empty-match rule acts as the fallback/default.
  const rule =
    rules.find(r => r.match !== '' && m.includes(r.match)) ??
    rules.find(r => r.match === '') ??
    DEFAULT_PRICING_RULES[DEFAULT_PRICING_RULES.length - 1]

  const costUsd =
    (inputTokens * rule.inputPer1M +
      outputTokens * rule.outputPer1M +
      cacheWriteTokens * rule.cacheWritePer1M +
      cacheReadTokens * rule.cacheReadPer1M) /
    1_000_000

  return { costUsd, isSubscription: plan !== 'none', plan }
}
