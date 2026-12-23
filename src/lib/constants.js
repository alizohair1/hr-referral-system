export const STAGES = {
  inbox:            { label: 'Inbox',            color: '#6b7280' },
  inprocess:        { label: 'In process',       color: '#3b5bff' },
  background_check: { label: 'Background check', color: '#c98a16' },
  decision_pending: { label: 'Decision pending', color: '#7c3aed' },
  accepted:         { label: 'Accepted',         color: '#1f7a5a' },
  rejected:         { label: 'Rejected',         color: '#c8462e' },
  sent_to_bl:       { label: 'Sent to BL',       color: '#0891b2' }, // virtual stage for display only
}

export const PIPELINE = ['inprocess', 'background_check', 'decision_pending', 'accepted', 'rejected']

export const BRANCHES = ['Phase 6', 'CC', 'Bahria Town', 'Cloud Kitchen', 'Valencia', 'Johar Town', 'Emporium']

export const FIELD_TYPES = {
  short_text: { label: 'Short text' },
  long_text:  { label: 'Long text' },
  number:     { label: 'Number' },
  cnic:       { label: 'CNIC (adds dashes: 12345-1234567-1)' },
  dropdown:   { label: 'Dropdown (choose one)', hasOptions: true },
  checkboxes: { label: 'Multiple choice (checkboxes)', hasOptions: true },
  date:       { label: 'Date' },
  yesno:      { label: 'Yes / No' },
  rating:     { label: 'Rating (1–5, counts towards the score)' },
}

// 13 digits -> XXXXX-XXXXXXX-X, re-formatted from the digits on every keystroke
export function formatCnic(raw) {
  const d = String(raw ?? '').replace(/\D/g, '').slice(0, 13)
  return [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join('-')
}

// where the automatic score is stored for each form
export const SCORE_ID = { interview: 'iv_total_marks', oje: 'oje_overall' }

// ratings out of 5 -> percentage; blank until every rating is filled
export function scoreOf(fields, answers) {
  const vals = fields.filter((f) => f.type === 'rating').map((f) => Number(answers[f.id]) || 0)
  if (!vals.length || vals.some((v) => !v)) return ''
  return Math.round((vals.reduce((a, b) => a + b, 0) / (vals.length * 5)) * 100) + '%'
}
