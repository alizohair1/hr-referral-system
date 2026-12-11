// The app's character: a bubbling cauldron. Motion lives in index.css.
const DARK = '#22211f', RIM = '#161513', FACE = '#a5a09c'

function Face({ mood }) {
  if (mood === 'sleepy')
    return (
      <g fill="none" stroke={FACE} strokeWidth="18" strokeLinecap="round">
        <path d="M485 470h50M710 450h50M580 590q40 18 80-4" />
        <g fill={FACE} stroke="none" fontFamily="sans-serif" fontWeight="700">
          <text className="zz" x="790" y="400" fontSize="70">z</text><text className="zz" x="840" y="340" fontSize="95" style={{ animationDelay: '.9s' }}>z</text>
        </g>
      </g>
    )
  return (
    <g className="face">
      <g className="eye" fill="none" stroke={FACE} strokeWidth="20" strokeLinecap="round">
        <path d="M488 480c10-28 36-28 46-2M710 460c10-28 36-28 46-2" />
        <path strokeWidth="9" d="M468 472l-24-8M466 480l-24 1M468 488l-20 8M772 456l18-8M776 462l16 1M774 468l16 6" />
      </g>
      <path d="M474 570C520 610 560 632 605 632c70 2 130-40 162-98 0 62-70 124-145 124-65 0-120-35-148-88z" fill={FACE} />
      <path className="tongue" d="M510 566c40-18 78 4 94 66-40 0-86-26-94-66z" fill="#f59de0" />
    </g>
  )
}

export function Pot({ size = 96, mood = 'happy', className = '' }) {
  return (
    <svg className={`mascot ${mood} ${className}`} width={size} height={size} viewBox="0 0 1000 920" aria-hidden="true">
      {mood !== 'sleepy' && (
        <g>
          {[[332, 190, 28, '#fca445', 0], [522, 150, 20, '#f7901e', 0.7], [627, 160, 37, '#f0914c', 1.4], [430, 175, 16, '#fca445', 2]].map(([x, y, r, c, d]) => (
            <circle key={x} className="bubble" cx={x} cy={y} r={r} fill={c} style={{ animationDelay: `${d}s` }} />
          ))}
        </g>
      )}
      <g className="body">
        <path d="M250 830q-30 20-14 66 40-8 58-36zM800 800q12 40-4 64-36-6-52-30z" fill={RIM} />
        {/* the light edge keeps the pot visible on the dark sidebar */}
        <path d="M205 262C130 340 66 450 66 580c0 110 70 195 170 256 150 78 380 78 510 2 100-80 174-150 174-262 0-120-60-240-148-320z" fill={DARK} stroke="#6b625c" strokeWidth="8" />
        <path d="M208 285C150 360 97 470 97 575c0 120 90 215 208 281-60-110-94-205-94-297 0-120 70-200 219-248-70-2-150-8-222-26z" fill="#3d3b38" />
        {[['#6b625c', 50], [RIM, 34]].map(([c, w]) => (
          <g key={w} fill="none" stroke={c} strokeWidth={w}>
            <ellipse cx="143" cy="357" rx="36" ry="54" transform="rotate(42 143 357)" />
            <ellipse cx="822" cy="313" rx="36" ry="54" transform="rotate(-42 822 313)" />
          </g>
        ))}
        <path d="M191 248c0-40 150-81 360-81 150 0 224 26 224 52 0 36-120 83-400 83-120 0-184-22-184-54z" fill={RIM} />
        <ellipse cx="480" cy="234" rx="244" ry="38" fill="#ff6f03" />
        {[[333, 230, 27], [370, 258, 12], [425, 212, 24], [463, 254, 18], [492, 209, 21], [560, 222, 20], [567, 250, 15], [620, 236, 15]].map(([x, y, r], i) => (
          <path key={x} className="blip" d={`M${x - r} ${y}a${r} ${r * 0.8} 0 0 1 ${r * 2} 0z`} fill={i % 3 ? '#fca65a' : '#fbd6a8'} style={{ animationDelay: `${i * 0.23}s` }} />
        ))}
        <Face mood={mood} />
      </g>
    </svg>
  )
}

const CONFETTI = ['#d9420b', '#ffc83d', '#177a52', '#3b5bff', '#be1e3c']

export function Confetti() {
  return (
    <div className="confetti fixed inset-0 !m-0 pointer-events-none overflow-hidden z-50" aria-hidden="true">
      {Array.from({ length: 60 }, (_, i) => (
        <span key={i} className="absolute top-0 w-2 h-3 rounded-sm"
          style={{ left: `${(i * 37) % 100}%`, background: CONFETTI[i % 5], animation: `fall ${1.4 + (i % 7) * 0.2}s ${(i % 11) * 0.07}s ease-in both` }} />
      ))}
    </div>
  )
}

// "sent!" screen shared by the forms
export function Celebrate({ title, text }) {
  return (
    <div className="grid place-items-center py-20 text-center pop">
      <Confetti />
      <Pot size={190} mood="party" />
      <h2 className="font-display text-3xl font-800 mt-6">{title}</h2>
      <p className="text-gray-500 mt-1">{text}</p>
    </div>
  )
}
