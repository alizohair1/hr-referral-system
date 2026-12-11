import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { SCORE_ID } from '../lib/constants'

// the score isn't a question: it's slotted in after the last rating
function withScore(list, form) {
  const last = list.map((f) => f.type).lastIndexOf('rating')
  if (last < 0) return list
  const label = form === 'oje' ? 'Overall Score (%)' : 'Total Score (%)'
  const auto = { id: SCORE_ID[form], label, type: 'auto_score', field_type: 'auto_score' }
  return [...list.slice(0, last + 1), auto, ...list.slice(last + 1)]
}

// Loads the form questions (OJE, interview and extra), ordered.
export function useFormFields({ activeOnly = false } = {}) {
  const [fields, setFields] = useState([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    let q = supabase.from('form_fields').select('*').order('sort_order')
    if (activeOnly) q = q.eq('active', true)
    const { data, error } = await q
    if (error) return console.error('Could not load form fields:', error.message) // stays "loading", so nothing can be submitted blank
    setFields(data.map((f) => ({ ...f, rowId: f.id, id: f.key || f.id, type: f.field_type })))
    setLoading(false)
  }, [activeOnly])

  useEffect(() => { load() }, [load])

  const of = (form) => fields.filter((f) => f.form === form)
  return {
    fields, loading, reload: load,
    interview: withScore(of('interview'), 'interview'),
    oje: withScore(of('oje'), 'oje'),
    extra: of('extra'),
  }
}
