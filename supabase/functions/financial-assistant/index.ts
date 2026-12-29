import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const categories = ['Food', 'Shopping', 'Education', 'Transportation', 'Entertainment', 'Healthcare', 'Bills', 'Rent', 'Salary', 'Other']
const supportedActions = ['categorize', 'analyze', 'monthly-report', 'alerts']
type Transaction = { amount: number; type: 'income' | 'expense'; category: string; transaction_date: string }

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

function aggregate(transactions: Transaction[]) {
  const grouped = new Map<string, { income: number; expenses: number; categories: Record<string, number> }>()
  for (const transaction of transactions) {
    const key = transaction.transaction_date.slice(0, 7)
    const totals = grouped.get(key) ?? { income: 0, expenses: 0, categories: {} }
    const amount = Number(transaction.amount)
    if (transaction.type === 'income') totals.income += amount
    else {
      totals.expenses += amount
      totals.categories[transaction.category] = (totals.categories[transaction.category] ?? 0) + amount
    }
    grouped.set(key, totals)
  }
  return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, values]) => ({ month, ...values }))
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return respond({ error: 'Method not allowed.' }, 405)
  const authorization = request.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return respond({ error: 'Authentication required.' }, 401)

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const openAiKey = Deno.env.get('OPENAI_API_KEY')
  if (!url || !anonKey || !openAiKey) return respond({ error: 'The financial assistant is not configured on the server.' }, 503)

  const client = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: { user }, error: authError } = await client.auth.getUser(authorization.slice(7))
  if (authError || !user) return respond({ error: 'Your session is invalid or expired.' }, 401)

  let payload: { action?: string; description?: string }
  try { payload = await request.json() } catch { return respond({ error: 'Request body must be valid JSON.' }, 400) }
  const action = payload.action
  if (!action || !supportedActions.includes(action)) return respond({ error: 'Unsupported assistant action.' }, 400)

  if (action === 'categorize') {
    const description = payload.description?.trim()
    if (!description || description.length > 500) return respond({ error: 'Enter a description between 1 and 500 characters.' }, 400)
    const result = await askModel(openAiKey, [
      { role: 'system', content: `Choose the best category for this personal finance transaction. Return JSON with one "category" field. Allowed values: ${categories.join(', ')}. Do not invent categories.` },
      { role: 'user', content: description },
    ])
    if (result.error) return respond({ error: result.error }, 502)
    const category = result.value?.category
    return typeof category === 'string' && categories.includes(category)
      ? respond({ category })
      : respond({ error: 'The AI returned an invalid category. Please choose one manually.' }, 502)
  }

  const since = new Date()
  since.setMonth(since.getMonth() - 6)
  const { data, error: queryError } = await client.from('transactions')
    .select('amount,type,category,transaction_date')
    .gte('transaction_date', since.toISOString().slice(0, 10))
    .order('transaction_date', { ascending: false }).limit(2000)
  if (queryError) return respond({ error: 'Could not load your transactions for analysis.' }, 500)
  if (!data?.length) return respond({ error: 'Add a few transactions before requesting an analysis.' }, 422)

  const totals = aggregate(data as Transaction[])
  const recent = totals.at(-1)
  const previous = totals.slice(0, -1)
  const categoryAverage: Record<string, number> = {}
  for (const month of previous) {
    for (const [category, amount] of Object.entries(month.categories)) {
      categoryAverage[category] = (categoryAverage[category] ?? 0) + amount / Math.max(previous.length, 1)
    }
  }
  const unusualChanges = recent ? Object.entries(recent.categories)
    .filter(([category, amount]) => (categoryAverage[category] ?? 0) > 0 && amount > (categoryAverage[category] ?? 0) * 1.5 && amount > 50)
    .map(([category, amount]) => ({ category, current: amount, previousMonthlyAverage: categoryAverage[category] })) : []

  const insightType = action === 'monthly-report' ? 'monthly-report' : action === 'alerts' ? 'spending-alert' : 'spending-analysis'
  const instruction = action === 'alerts'
    ? 'Write a concise supportive spending alert using only the supplied changes. If none are present, state that no unusual increases were detected in available history.'
    : action === 'monthly-report'
      ? 'Write a short report for the latest month shown, including recorded income, expenses, and leading expense categories. Do not invent missing information.'
      : 'Write a concise spending analysis and one or two practical budgeting suggestions based only on the supplied data. Avoid judgment and certainty.'
  const result = await askModel(openAiKey, [
    { role: 'system', content: `${instruction} Use 2–4 plain-language sentences. State that this is general information, not financial advice. Return JSON with a "text" string.` },
    { role: 'user', content: JSON.stringify({ monthlyTotals: totals, unusualChanges }) },
  ])
  if (result.error) return respond({ error: result.error }, 502)
  const message = result.value?.text
  if (typeof message !== 'string' || !message.trim() || message.length > 3000) return respond({ error: 'The AI returned an invalid summary. Please try again.' }, 502)

  const { error: insertError } = await client.from('ai_insights').insert({
    user_id: user.id, insight_text: message.trim(), insight_type: insightType,
  })
  if (insertError) return respond({ error: 'The insight was generated but could not be saved to your account.' }, 500)
  return respond({ message: message.trim(), insight_type: insightType })
})

async function askModel(apiKey: string, messages: Array<{ role: string; content: string }>) {
  let response: Response
  try {
    response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('OPENAI_MODEL') || 'gpt-4o-mini',
        messages, response_format: { type: 'json_object' }, temperature: 0.3,
      }),
    })
  } catch {
    return { error: 'Could not connect to the configured AI provider.' }
  }
  if (!response.ok) return { error: `AI provider request failed (${response.status}).` }
  const completion = await response.json()
  const content = completion.choices?.[0]?.message?.content
  if (typeof content !== 'string') return { error: 'The AI provider returned an empty response.' }
  try {
    const value = JSON.parse(content)
    return value && typeof value === 'object' ? { value } : { error: 'The AI provider returned an invalid response.' }
  } catch {
    return { error: 'The AI provider returned an invalid response.' }
  }
}
