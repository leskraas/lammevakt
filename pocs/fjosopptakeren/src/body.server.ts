const LONGEST = 1_000

/** The JSON object in the question, or null for anything else, or for far more: a stranger must not be able to fill the memory. */
export async function bodyOf(request: Request): Promise<Record<string, unknown> | null> {
  const decoder = new TextDecoder()
  let text = ''
  for await (const part of request.body ?? []) {
    text += decoder.decode(part, { stream: true })
    if (text.length > LONGEST) return null
  }
  try {
    const body = JSON.parse(text)
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null
  } catch {
    return null
  }
}
