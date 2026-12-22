import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import './App.css'

type Category = { id: string; name: string }
const avatarOptions = [
  { id: 'woman-long', label: 'Kvinne med langt hår', skin: '#e8b99a', hair: '#50352d', background: '#e9d8c3', shirt: '#66816b', style: 'long' },
  { id: 'woman-curly', label: 'Kvinne med krøllete hår', skin: '#bc805c', hair: '#30231f', background: '#e7c9b6', shirt: '#a65b48', style: 'curly' },
  { id: 'woman-bob', label: 'Kvinne med kort hår', skin: '#f0c7a6', hair: '#b94a28', background: '#eadcc6', shirt: '#6f7794', style: 'bob' },
  { id: 'woman-blonde', label: 'Kvinne med blondt hår', skin: '#f0c7a6', hair: '#d8ad55', background: '#f0dfba', shirt: '#6f7794', style: 'long' },
  { id: 'man-bald-moustache', label: 'Skallet mann med bart', skin: '#d49b76', hair: '#49332b', background: '#e7d7c6', shirt: '#55736a', style: 'bald', moustache: true },
  { id: 'man-short', label: 'Mann med kort hår', skin: '#edc49f', hair: '#3b302b', background: '#dce4d9', shirt: '#6d7f9a', style: 'short' },
  { id: 'man-beard', label: 'Mann med skjegg', skin: '#a96f51', hair: '#342722', background: '#e6d7c9', shirt: '#a65e42', style: 'short', beard: true },
  { id: 'person-glasses', label: 'Person med briller', skin: '#e1ae8d', hair: '#493a31', background: '#d9e3df', shirt: '#8a6c8d', style: 'short', glasses: true },
  { id: 'person-gray', label: 'Person med grått hår', skin: '#c88e6b', hair: '#9b9b91', background: '#e6dfce', shirt: '#527b82', style: 'bob' },
] as const
type AvatarId = (typeof avatarOptions)[number]['id']
type ClueTextSize = 'small' | 'medium' | 'large'
type Player = { id: string; name: string; score: number; avatar: AvatarId; doublePointsUsed: boolean }
type Clue = {
  id: string
  categoryId: string
  value: number
  points: number
  question: string
  answer: string
  image: string
  answerImage: string
  used: boolean
}
type GameState = { categories: Category[]; players: Player[]; clues: Clue[] }

const values = [100, 200, 300, 400, 500]
type ThemeId = 'none' | 'christmas' | 'chinese-new-year' | 'easter'
const themeKey = 'jeopardy-theme'
const legacyChristmasThemeKey = 'jeopardy-christmas-theme'

function christmasMotif(id: string): string {
  let hash = 0
  for (const char of id) hash = Math.imul(hash, 31) + char.charCodeAt(0) | 0
  return `christmas-motif-${(hash >>> 0) % 4}`
}

function readTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(themeKey)
    if (saved === 'none' || saved === 'christmas' || saved === 'chinese-new-year' || saved === 'easter') return saved
    if (localStorage.getItem(legacyChristmasThemeKey) === 'off') return 'none'
  } catch (reason) {
    console.warn('Kunne ikke lese temavalget fra nettleseren.', reason)
  }
  return 'christmas'
}

async function requestGame(): Promise<GameState> {
  let response: Response
  try {
    response = await fetch('/api/game')
  } catch {
    throw new Error('Kan ikke koble til serveren. Kontroller at både API-et og utviklingsserveren kjører.')
  }
  if (!response.ok) throw new Error('Kunne ikke hente spillet fra serveren.')
  return response.json() as Promise<GameState>
}

function App() {
  const [game, setGame] = useState<GameState | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [clueOrigin, setClueOrigin] = useState<DOMRect | null>(null)
  const clueDialogRef = useRef<HTMLElement | null>(null)
  const clueModalRef = useRef<HTMLDivElement | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [editing, setEditing] = useState(false)
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [points, setPoints] = useState('')
  const [image, setImage] = useState('')
  const [imageError, setImageError] = useState('')
  const [answerImage, setAnswerImage] = useState('')
  const [answerImageError, setAnswerImageError] = useState('')
  const [selectedPlayer, setSelectedPlayer] = useState('')
  const [doublePointsPlayerId, setDoublePointsPlayerId] = useState('')
  const [newPlayerAvatar, setNewPlayerAvatar] = useState<AvatarId>('woman-long')
  const [showAnswer, setShowAnswer] = useState(false)
  const [clueTextSize, setClueTextSize] = useState<ClueTextSize>('small')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [theme, setTheme] = useState<ThemeId>(readTheme)

  const changeTheme = (next: ThemeId) => {
    setTheme(next)
    try {
      localStorage.setItem(themeKey, next)
      localStorage.setItem(legacyChristmasThemeKey, next === 'christmas' ? 'on' : 'off')
    } catch (reason) {
      console.warn('Kunne ikke lagre temavalget i nettleseren.', reason)
    }
  }

  useEffect(() => {
    let active = true
    requestGame()
      .then((data) => {
        if (active) setGame(data)
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Kunne ikke hente spillet.')
      })
    return () => { active = false }
  }, [])

  useLayoutEffect(() => {
    const dialog = clueDialogRef.current
    if (!selectedId || !clueOrigin || !dialog || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const dialogRect = dialog.getBoundingClientRect()
    const offsetX = clueOrigin.left + clueOrigin.width / 2 - (dialogRect.left + dialogRect.width / 2)
    const offsetY = clueOrigin.top + clueOrigin.height / 2 - (dialogRect.top + dialogRect.height / 2)
    const dialogAnimation = dialog.animate([
      {
        transform: `translate(${offsetX}px, ${offsetY}px) scale(${clueOrigin.width / dialogRect.width}, ${clueOrigin.height / dialogRect.height})`,
      },
      { transform: 'translate(0, 0) scale(1, 1)' },
    ], { duration: 420, easing: 'cubic-bezier(.2, .75, .25, 1)' })
    const modalAnimation = clueModalRef.current?.animate([
      { opacity: 0 },
      { opacity: 1 },
    ], { duration: 300, easing: 'ease-out' })

    return () => {
      dialogAnimation.cancel()
      modalAnimation?.cancel()
    }
  }, [selectedId, clueOrigin])

  const persist = async (next: GameState) => {
    if (!game) return false
    const previous = game
    setGame(next)
    setSaving(true)
    setError('')
    try {
      let response: Response
      try {
        response = await fetch('/api/game', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(next),
        })
      } catch {
        throw new Error('Kan ikke koble til serveren. Kontroller at både API-et og utviklingsserveren kjører.')
      }
      if (!response.ok) {
        const detail = await response.json().catch(() => null) as { title?: string } | null
        throw new Error(detail?.title || `Kunne ikke lagre endringene (HTTP ${response.status}). Kontroller at API-et kjører.`)
      }
      setGame(await response.json() as GameState)
      return true
    } catch (reason) {
      setGame(previous)
      setError(reason instanceof Error ? reason.message : 'Kunne ikke lagre endringene.')
      return false
    } finally {
      setSaving(false)
    }
  }

  if (!game) {
    return (
      <main className="app">
        <header className="topbar"><Brand /></header>
        <div className={`notice ${error ? 'notice-error' : ''}`}>
          {error || 'Kobler til spillserveren…'}
          {error && <button className="button small" onClick={() => window.location.reload()}>Prøv igjen</button>}
        </div>
      </main>
    )
  }

  const selectedClue = game.clues.find((clue) => clue.id === selectedId) ?? null
  const dismissClue = () => {
    setSelectedId(null)
    setEditing(false)
    setShowAnswer(false)
    setClueTextSize('small')
    setDoublePointsPlayerId('')
    setImageError('')
    setAnswerImageError('')
  }

  const openClue = (clue: Clue, source: HTMLButtonElement) => {
    setClueOrigin(source.getBoundingClientRect())
    setSelectedId(clue.id)
    setEditing(false)
    setShowAnswer(false)
    setClueTextSize('small')
    setSelectedPlayer(game.players[0]?.id ?? '')
    setDoublePointsPlayerId('')
  }

  const startEditing = () => {
    if (!selectedClue) return
    setQuestion(selectedClue.question)
    setAnswer(selectedClue.answer)
    setPoints(String(selectedClue.points ?? selectedClue.value))
    setImage(selectedClue.image)
    setAnswerImage(selectedClue.answerImage || '')
    setImageError('')
    setAnswerImageError('')
    setEditing(true)
  }

  const saveClue = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedClue) return
    const pointValue = Number(points)
    if (!Number.isInteger(pointValue) || pointValue < 1 || pointValue > 1_000_000) {
      setError('Poengverdien må være et heltall mellom 1 og 1 000 000.')
      return
    }
    const saved = await persist({
      ...game,
      clues: game.clues.map((clue) => clue.id === selectedClue.id
        ? { ...clue, points: pointValue, question: question.trim(), answer: answer.trim(), image, answerImage }
        : clue),
    })
    if (saved) setEditing(false)
  }

  const addPlayer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const input = new FormData(form).get('playerName')
    if (typeof input !== 'string' || !input.trim()) return
    const player: Player = { id: crypto.randomUUID(), name: input.trim(), score: 0, avatar: newPlayerAvatar, doublePointsUsed: false }
    const saved = await persist({ ...game, players: [...game.players, player] })
    if (saved) form.reset()
  }

  const updatePlayerName = (playerId: string, name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    void persist({
      ...game,
      players: game.players.map((player) => player.id === playerId ? { ...player, name: trimmed } : player),
    })
  }

  const updatePlayerAvatar = (playerId: string, avatar: AvatarId) => {
    void persist({
      ...game,
      players: game.players.map((player) => player.id === playerId ? { ...player, avatar } : player),
    })
  }

  const removePlayer = (playerId: string) => {
    void persist({ ...game, players: game.players.filter((player) => player.id !== playerId) })
  }

  const addCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (game.categories.length >= 8) return
    const form = event.currentTarget
    const input = new FormData(form).get('categoryName')
    if (typeof input !== 'string' || !input.trim()) return
    const category: Category = { id: crypto.randomUUID(), name: input.trim() }
    const clues = values.map((value): Clue => ({
      id: crypto.randomUUID(),
      categoryId: category.id,
      value,
      points: value,
      question: `Skriv inn spørsmål for ${value} poeng`,
      answer: '',
      image: '',
      answerImage: '',
      used: false,
    }))
    const saved = await persist({ ...game, categories: [...game.categories, category], clues: [...game.clues, ...clues] })
    if (saved) form.reset()
  }

  const renameCategory = (categoryId: string, name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    void persist({
      ...game,
      categories: game.categories.map((category) => category.id === categoryId ? { ...category, name: trimmed } : category),
    })
  }

  const removeCategory = (categoryId: string) => {
    if (game.categories.length <= 1) return
    void persist({
      ...game,
      categories: game.categories.filter((category) => category.id !== categoryId),
      clues: game.clues.filter((clue) => clue.categoryId !== categoryId),
    })
  }

  const changeScore = async (direction: 1 | -1) => {
    if (!selectedClue || !selectedPlayer) {
      setError('Legg til en spiller og velg spilleren før du fører poeng.')
      return
    }
    const saved = await persist({
      ...game,
      players: game.players.map((player) => player.id === selectedPlayer
        ? {
            ...player,
            score: player.score + direction * selectedClue.points * (direction === 1 && doublePointsPlayerId === player.id ? 2 : 1),
            doublePointsUsed: player.doublePointsUsed || doublePointsPlayerId === player.id,
          }
        : player),
      clues: game.clues.map((clue) => clue.id === selectedClue.id ? { ...clue, used: true } : clue),
    })
    if (saved) dismissClue()
  }

  const resetClue = async () => {
    if (!selectedClue) return
    const saved = await persist({
      ...game,
      clues: game.clues.map((clue) => clue.id === selectedClue.id ? { ...clue, used: false } : clue),
    })
    if (saved) dismissClue()
  }

  const resetGame = async () => {
    if (!window.confirm('Tilbakestille hele spillet? Alle poeng, brukte luker og dobbelpoeng blir nullstilt.')) return

    await persist({
      ...game,
      players: game.players.map((player) => ({
        ...player,
        score: 0,
        doublePointsUsed: false,
      })),
      clues: game.clues.map((clue) => ({ ...clue, used: false })),
    })
  }

  const readImage = (setImageValue: (value: string) => void, setErrorValue: (value: string) => void, file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setErrorValue('Velg en gyldig bildefil.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrorValue('Bildet må være mindre enn 2 MB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setImageValue(String(reader.result))
      setErrorValue('')
    }
    reader.onerror = () => setErrorValue('Kunne ikke lese bildefilen.')
    reader.readAsDataURL(file)
  }

  return (
    <main className={`app theme-${theme}`}>
      <header className="topbar">
        <Brand />
        <div className="top-actions">
          <label className="theme-picker">
            <span aria-hidden="true">
              {theme === 'christmas' ? '✳' : theme === 'chinese-new-year' ? '灯' : theme === 'easter' ? '卵' : '○'}
            </span>
            <select aria-label="Velg tema" value={theme} onChange={(event) => changeTheme(event.target.value as ThemeId)}>
              <option value="none">Ingen tema</option>
              <option value="christmas">Jul</option>
              <option value="chinese-new-year" hidden disabled>Kinesisk nyttår</option>
              <option value="easter">Påske</option>
            </select>
          </label>
          <button className="button danger" disabled={saving} onClick={() => void resetGame()}>
            ↻ Tilbakestill spill
          </button>
          <button className="button" onClick={() => setShowSettings(true)}>＋ Spillere</button>
          <button className="button primary" onClick={() => setShowSettings(true)}>⚙ Oppsett</button>
        </div>
      </header>

      {error && !selectedClue && !showSettings && <div className="notice notice-error" role="alert">{error}<button onClick={() => setError('')} aria-label="Lukk">×</button></div>}
      {saving && <div className="save-status">Lagrer endringer…</div>}

      <section className="intro" aria-label="Velkommen til quizkveld">
        {theme === 'christmas' && <ChristmasDecor />}
        {theme === 'chinese-new-year' && <ChineseNewYearDecor />}
        {theme === 'easter' && <EasterDecor />}
        <div className="intro-copy">
          <span className="intro-kicker">finn frem konkurranseinstinktet</span>
          <h2>Quiz</h2>
          <p>Velg en kategori, åpne en luke og se hvem som kan mest.</p>
        </div>
        <div className="intro-index" aria-hidden="true"><span>GODE SPØRSMÅL.</span><span>GOD STEMNING.</span><strong>01 — 05</strong></div>
      </section>

      <div className="game-layout">
        <aside className="score-panel" aria-label="Spillernes poeng">
          <div className="section-label">01 / POENGTAVLE</div>
          <h2>Poeng</h2>
          <section className="scoreboard">
            {game.players.length === 0
              ? <div className="empty-players">Ingen spillere ennå — legg til spillere for å begynne.</div>
              : game.players.map((player) => (
                <article className={`player-card ${christmasMotif(player.id)}`} key={player.id}>
                  <AvatarPortrait avatar={player.avatar} className="player-avatar" />
                  <div className="player-info">
                    <div className="player-name">{player.name}</div>
                    <div className="player-score">{player.score} poeng</div>
                    <div className="player-bonus">{player.doublePointsUsed ? 'Dobbelpoeng brukt' : 'Dobbelpoeng tilgjengelig'}</div>
                  </div>
                  <button className="remove-player" onClick={() => removePlayer(player.id)} aria-label={`Fjern ${player.name}`}>×</button>
                </article>
              ))}
          </section>
        </aside>

        <div className="board-content">
          <div className="board-heading"><span className="section-label">02 / SPILLEBRETTET</span><span>VELG EN LUKE ↓</span></div>
          <section className="board-wrap" aria-label="Spillebrett">
            <div className="board" style={{ '--columns': game.categories.length } as CSSProperties}>
              {game.categories.map((category) => <div className={`category ${christmasMotif(category.id)}`} key={category.id}>{category.name}</div>)}
              {values.flatMap((value) => game.categories.map((category) => {
                const clue = game.clues.find((item) => item.categoryId === category.id && item.value === value)
                const pointsValue = clue ? clue.points ?? clue.value : value
                return (
                  <button
                    className={`clue ${christmasMotif(clue?.id ?? `${category.id}-${value}`)}${clue?.used ? ' is-used' : ''}`}
                    key={`${category.id}-${value}`}
                    disabled={!clue}
                    aria-label={`${category.name}, ${pointsValue} poeng${clue?.used ? '. Besvart. Klikk for å se eller tilbakestille.' : ''}`}
                    title={clue?.used ? 'Klikk for å se eller tilbakestille' : undefined}
                    onClick={(event) => clue && openClue(clue, event.currentTarget)}
                    onContextMenu={(event) => {
                      if (!clue?.used) return
                      event.preventDefault()
                      openClue(clue, event.currentTarget)
                    }}
                  >
                    {pointsValue}
                  </button>
                )
              }))}
            </div>
          </section>
          <div className="board-hint"><span>Velg en luke for å vise spørsmålet.</span><span>Spilldata lagres automatisk på serveren.</span></div>
          <p className="admin-note">Åpne <strong>Oppsett</strong> for å endre kategorier, spørsmål, svar, bilder og spillere.</p>
        </div>
      </div>

      {selectedClue && (
        <div className="modal open" ref={clueModalRef} role="dialog" aria-modal="true" aria-labelledby={showAnswer ? 'answerTitle' : 'clueTitle'} onMouseDown={(event) => {
          if (event.target === event.currentTarget) dismissClue()
        }}>
          <article className="dialog clue-dialog" ref={clueDialogRef}>
            <button className="close" onClick={dismissClue} aria-label="Lukk">×</button>
            {error && <p className="field-error" role="alert">{error}</p>}
            <div className="eyebrow">
              {game.categories.find((category) => category.id === selectedClue.categoryId)?.name} · {selectedClue.points ?? selectedClue.value} poeng
            </div>
            {editing ? (
              <form onSubmit={saveClue}>
                <h2 id="clueTitle">Rediger luke</h2>
                <label className="field"><span>Spørsmål / tekst på luka</span><textarea value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={500} required /></label>
                <label className="field"><span>Fasit (valgfritt)</span><textarea value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={500} /></label>
                <label className="field">
                  <span>Poeng ved riktig svar</span>
                  <input type="number" value={points} onChange={(event) => setPoints(event.target.value)} min={1} max={1_000_000} step={1} required />
                  <span className="help">Velg et heltall mellom 1 og 1 000 000.</span>
                </label>
                <div className="field">
                  <label htmlFor="clue-image">Bilde til spørsmål (valgfritt)</label>
                  <input id="clue-image" type="file" accept="image/*" onChange={(event) => readImage(setImage, setImageError, event.target.files?.[0])} />
                  <span className="help">Velg et bilde fra enheten. Maksimal størrelse er 2 MB.</span>
                  {image && <img className="preview" src={image} alt="Forhåndsvisning av bilde" />}
                  {image && <button type="button" className="button small" onClick={() => setImage('')}>Fjern bilde</button>}
                  {imageError && <span className="field-error">{imageError}</span>}
                </div>
                <div className="field">
                  <label htmlFor="answer-image">Bilde til fasit (valgfritt)</label>
                  <input id="answer-image" type="file" accept="image/*" onChange={(event) => readImage(setAnswerImage, setAnswerImageError, event.target.files?.[0])} />
                  <span className="help">Vises først når fasiten åpnes. Maksimal størrelse er 2 MB.</span>
                  {answerImage && <img className="preview" src={answerImage} alt="Forhåndsvisning av fasitbilde" />}
                  {answerImage && <button type="button" className="button small" onClick={() => setAnswerImage('')}>Fjern fasitbilde</button>}
                  {answerImageError && <span className="field-error">{answerImageError}</span>}
                </div>
                <div className="editor-actions">
                  <button type="button" className="button" onClick={() => setEditing(false)}>Avbryt</button>
                  <button type="submit" className="button primary" disabled={saving || Boolean(imageError) || Boolean(answerImageError)}>Lagre luke</button>
                </div>
              </form>
            ) : (
              <>
                <div className={`clue-flip-card${showAnswer ? ' is-flipped' : ''}`}>
                  <div className="clue-flip-inner">
                    <section className="clue-flip-face clue-front" aria-hidden={showAnswer}>
                      <h2 className={`clue-question is-${clueTextSize}`} id="clueTitle">{selectedClue.question}</h2>
                      {selectedClue.image && <img className="clue-image" src={selectedClue.image} alt="Bilde til spørsmålet" />}
                    </section>
                    <section className="clue-flip-face clue-back" aria-hidden={!showAnswer}>
                      <div className="eyebrow clue-answer-label" id="answerTitle">Fasit</div>
                      <p className={`clue-question is-${clueTextSize}`}>
                        {selectedClue.answer || (!selectedClue.answerImage ? 'Ingen fasit lagt inn.' : '')}
                      </p>
                      {selectedClue.answerImage && <img className="answer-image" src={selectedClue.answerImage} alt="Bilde til fasiten" />}
                    </section>
                  </div>
                </div>
                <div className="modal-actions">
                  <label className="clue-text-size">
                    <span>Tekststørrelse</span>
                    <select value={clueTextSize} onChange={(event) => {
                      const size = event.target.value
                      if (size === 'small' || size === 'medium' || size === 'large') setClueTextSize(size)
                    }}>
                      <option value="small">Liten</option>
                      <option value="medium">Medium</option>
                      <option value="large">Stor</option>
                    </select>
                  </label>
                  <div className="clue-modal-actions">
                    <button className="button" onClick={() => setShowAnswer(!showAnswer)}>{showAnswer ? 'Skjul fasit' : 'Vis fasit'}</button>
                    <button className="button" onClick={startEditing}>Rediger luke</button>
                    {selectedClue.used && (
                      <button className="button danger" disabled={saving} onClick={() => void resetClue()} title="Luken blir tilgjengelig igjen. Poengsummene beholdes.">
                        Tilbakestill luke
                      </button>
                    )}
                  </div>
                </div>
                <div className="score-actions">
                  <select value={selectedPlayer} onChange={(event) => {
                    setSelectedPlayer(event.target.value)
                    setDoublePointsPlayerId('')
                  }} aria-label="Velg spiller">
                    {game.players.length === 0 && <option value="">Ingen spillere</option>}
                    {game.players.map((player) => <option value={player.id} key={player.id}>{player.name}</option>)}
                  </select>
                  {game.players.find((player) => player.id === selectedPlayer)?.doublePointsUsed
                    ? <span className="bonus-status">Dobbelpoeng brukt</span>
                    : <button
                        type="button"
                        className={`button${doublePointsPlayerId === selectedPlayer ? ' primary' : ''}`}
                        aria-pressed={doublePointsPlayerId === selectedPlayer}
                        disabled={!selectedPlayer || saving}
                        onClick={() => setDoublePointsPlayerId(doublePointsPlayerId === selectedPlayer ? '' : selectedPlayer)}
                      >
                        {doublePointsPlayerId === selectedPlayer ? 'Dobbelpoeng aktivert' : 'Bruk dobbelpoeng (2×)'}
                      </button>}
                  <button className="button primary" disabled={!game.players.length || saving} onClick={() => void changeScore(1)}>＋ Gi poeng</button>
                  <button className="button danger" disabled={!game.players.length || saving} onClick={() => void changeScore(-1)}>− Trekk poeng</button>
                </div>
                {doublePointsPlayerId === selectedPlayer && <p className="help bonus-help">Riktig svar gir dobbelt poeng. Feil svar trekker vanlig poengsum. Muligheten brukes når du fører poeng.</p>}
                {!game.players.length && <p className="status">Legg til spillere for å føre poeng.</p>}
              </>
            )}
          </article>
        </div>
      )}

      {showSettings && (
        <div className="modal open" role="dialog" aria-modal="true" aria-labelledby="settingsTitle" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowSettings(false)
        }}>
          <article className="dialog">
            <button className="close" onClick={() => setShowSettings(false)} aria-label="Lukk">×</button>
            {error && <p className="field-error" role="alert">{error}</p>}
            <div className="eyebrow">Admin</div>
            <h2 id="settingsTitle">Spilloppsett</h2>
            <p className="subtitle">Tilpass kategorier og administrer spillerne.</p>
            <section className="settings-section">
              <h3>Kategorier</h3>
              <div className="settings-list">
                {game.categories.map((category) => (
                  <div className="setting-row" key={category.id}>
                    <input
                      defaultValue={category.name}
                      maxLength={32}
                      aria-label="Kategorinavn"
                      onBlur={(event) => updateIfChanged(event.currentTarget, category.name, (name) => renameCategory(category.id, name))}
                    />
                    <button className="button small danger" disabled={game.categories.length <= 1 || saving} onClick={() => removeCategory(category.id)}>Fjern</button>
                  </div>
                ))}
              </div>
              <form className="settings-add" onSubmit={addCategory}>
                <input name="categoryName" placeholder="Ny kategori" maxLength={32} required aria-label="Ny kategori" />
                <button className="button small" disabled={game.categories.length >= 8 || saving}>＋ Legg til</button>
              </form>
              {game.categories.length >= 8 && <span className="help">Maksimalt åtte kategorier.</span>}
            </section>
            <section className="settings-section">
              <h3>Spillere</h3>
              <div className="settings-list">
                {game.players.map((player) => (
                  <div className="setting-player" key={player.id}>
                    <div className="setting-row">
                      <input
                        defaultValue={player.name}
                        maxLength={24}
                        aria-label={`Navn på ${player.name}`}
                        onBlur={(event) => updateIfChanged(event.currentTarget, player.name, (name) => updatePlayerName(player.id, name))}
                      />
                      <span className="setting-score">{player.score} poeng</span>
                      <button className="button small danger" disabled={saving} onClick={() => removePlayer(player.id)}>Fjern</button>
                    </div>
                    <AvatarPicker
                      value={player.avatar}
                      disabled={saving}
                      onChange={(avatar) => updatePlayerAvatar(player.id, avatar)}
                      label={`Avatar for ${player.name}`}
                    />
                  </div>
                ))}
              </div>
              <AvatarPicker
                value={newPlayerAvatar}
                disabled={saving}
                onChange={setNewPlayerAvatar}
                label="Velg avatar for ny spiller"
              />
              <form className="settings-add" onSubmit={addPlayer}>
                <input name="playerName" placeholder="Spillernavn" maxLength={24} required aria-label="Spillernavn" />
                <button className="button small" disabled={saving}>＋ Legg til</button>
              </form>
            </section>
            <div className="editor-actions"><button className="button primary" onClick={() => setShowSettings(false)}>Ferdig</button></div>
          </article>
        </div>
      )}
    </main>
  )
}

function AvatarPortrait({ avatar, className }: { avatar: AvatarId; className: string }) {
  const option = avatarOptions.find((item) => item.id === avatar) ?? avatarOptions[0]
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <circle cx="24" cy="24" r="24" fill={option.background} />
      <path d="M5 48c1-10 8-15 19-15s18 5 19 15" fill={option.shirt} />
      {option.style === 'long' && <path d="M10 25C8 10 14 4 24 4s16 7 14 21l-2 14h-7V16H17v23h-7z" fill={option.hair} />}
      {option.style === 'bob' && <path d="M10 24C8 10 14 4 24 4s16 7 14 20v11h-7V16H17v19h-7z" fill={option.hair} />}
      {option.style === 'curly' && (
        <path d="M10 23C7 17 10 9 15 8c1-5 8-6 11-3 5-3 11 1 11 6 5 4 3 10 1 13l-4-4H14z" fill={option.hair} />
      )}
      {option.style === 'short' && <path d="M12 19c0-10 5-15 12-15s12 5 12 15l-4 3-1-8c-5 3-11 3-16 0l-1 8z" fill={option.hair} />}
      <path d="M11 23a3 3 0 1 1 0 6m26-6a3 3 0 1 0 0 6" fill={option.skin} />
      <ellipse cx="24" cy="23" rx="11" ry="14" fill={option.skin} />
      {option.style !== 'bald' && <path d="M13 20c0-9 5-14 11-14s11 5 11 14c-3-1-5-4-6-7-4 3-10 4-16 3z" fill={option.hair} />}
      <circle cx="20" cy="24" r="1" fill="#332722" />
      <circle cx="28" cy="24" r="1" fill="#332722" />
      {'glasses' in option && option.glasses && (
        <g fill="none" stroke="#382f2a" strokeWidth="1.5">
          <circle cx="20" cy="24" r="4" />
          <circle cx="28" cy="24" r="4" />
          <path d="M24 24h1" />
        </g>
      )}
      {'moustache' in option && option.moustache
        ? <path d="M17 29c2-3 5-3 7 0 2-3 5-3 7 0-1 4-5 4-7 1-2 3-6 3-7-1z" fill={option.hair} />
        : 'beard' in option && option.beard
          ? <path d="M14 29c2 2 4 2 5 1 3 3 7 3 10 0 2 1 4 1 5-1-1 7-5 11-10 11s-9-4-10-11z" fill={option.hair} />
          : <path d="M21 31c2 2 4 2 6 0" fill="none" stroke="#774f40" strokeWidth="1" strokeLinecap="round" />
      }
    </svg>
  )
}

function AvatarPicker({
  value,
  onChange,
  disabled,
  label,
}: {
  value: AvatarId
  onChange: (avatar: AvatarId) => void
  disabled: boolean
  label: string
}) {
  return (
    <div className="avatar-picker" role="group" aria-label={label}>
      {avatarOptions.map((option) => (
        <button
          key={option.id}
          type="button"
          className="avatar-option"
          aria-label={option.label}
          aria-pressed={value === option.id}
          title={option.label}
          disabled={disabled}
          onClick={() => onChange(option.id)}
        >
          <AvatarPortrait avatar={option.id} className="avatar-option-image" />
        </button>
      ))}
    </div>
  )
}

function updateIfChanged(input: HTMLInputElement, original: string, update: (name: string) => void) {
  if (input.value.trim() && input.value.trim() !== original) update(input.value)
  else input.value = original
}

function ChristmasDecor() {
  return (
    <div className="christmas-decor" aria-hidden="true">
      <div className="light-string">
        {Array.from({ length: 16 }, (_, index) => <span key={index} />)}
      </div>
      <div className="snowflakes">
        {Array.from({ length: 12 }, (_, index) => <span key={index}>✦</span>)}
      </div>
      <svg className="christmas-santa" viewBox="0 0 150 170">
        <ellipse cx="75" cy="145" rx="53" ry="20" fill="#e9e4d8" />
        <path d="M35 132c5-31 18-48 40-48s35 17 40 48Z" fill="#b94a28" />
        <path d="M47 120c17 8 39 8 56 0v15H47Z" fill="#f4efe3" />
        <circle cx="75" cy="67" r="38" fill="#f0c7a6" />
        <path d="M39 62c4-31 21-48 40-48 18 0 34 15 38 43-12-9-26-13-40-13-14 0-27 6-38 18Z" fill="#a43624" />
        <path d="M48 64c13-10 43-16 60 2l-4 12c-17-11-36-9-54 3Z" fill="#f7f2e8" />
        <circle cx="74" cy="78" r="12" fill="#f7f2e8" />
        <path d="M48 82c2 22 12 35 27 35 16 0 27-13 29-35-8 11-17 15-29 15-11 0-20-4-27-15Z" fill="#f7f2e8" />
        <circle cx="62" cy="70" r="3" fill="#49352d" /><circle cx="88" cy="70" r="3" fill="#49352d" />
        <circle cx="75" cy="82" r="6" fill="#df9b83" />
        <path d="M57 82c7 5 29 5 36 0" fill="none" stroke="#a99b88" strokeWidth="2" />
        <circle cx="125" cy="18" r="11" fill="#f7f2e8" />
        <path d="M38 133c14 8 60 8 74 0l7 25H31Z" fill="#9f3023" />
        <path d="M31 133h88v12H31z" fill="#f7f2e8" />
        <rect x="69" y="133" width="12" height="12" rx="2" fill="#2f302a" />
      </svg>
      <svg className="wreath" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="37" fill="none" stroke="#355c45" strokeWidth="13" strokeDasharray="5 3" />
        <circle cx="60" cy="60" r="30" fill="none" stroke="#577a57" strokeWidth="5" strokeDasharray="2 7" />
        <g fill="#b94a28">
          <circle cx="31" cy="40" r="3" /><circle cx="89" cy="40" r="3" />
          <circle cx="26" cy="70" r="3" /><circle cx="91" cy="73" r="3" />
          <circle cx="46" cy="91" r="3" /><circle cx="77" cy="91" r="3" />
        </g>
        <path d="M60 26c-13-15-23-8-17 1 4 5 11 4 17 1 6 3 13 4 17-1 6-9-4-16-17-1Z" fill="#bc4c2b" />
        <path d="M58 29 49 42M62 29l9 13" fill="none" stroke="#bc4c2b" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <svg className="christmas-tree" viewBox="0 0 150 180">
        <path d="M75 5 78 14 87 14 80 20 83 29 75 24 67 29 70 20 63 14 72 14Z" fill="#c69a50" />
        <path d="M75 25 43 75h14l-25 34h17L20 148h110l-29-39h17L93 75h14Z" fill="#365b45" />
        <path d="M75 25v123h55l-29-39h17L93 75h14Z" fill="#284c3b" />
        <path d="M46 81c15 8 40 14 59 0M36 116c22 12 57 16 78 0" fill="none" stroke="#d4b16f" strokeWidth="2" />
        <g fill="#f3e5c4"><circle cx="65" cy="60" r="3" /><circle cx="91" cy="93" r="3" /><circle cx="54" cy="108" r="3" /><circle cx="103" cy="132" r="3" /></g>
        <g fill="#c55a37"><circle cx="82" cy="72" r="4" /><circle cx="49" cy="131" r="4" /><circle cx="79" cy="122" r="4" /></g>
        <path d="M66 148h18v19H66z" fill="#94684c" /><path d="M49 168h52" stroke="#bcae97" strokeWidth="2" />
      </svg>
    </div>
  )
}

function ChineseNewYearDecor() {
  return (
    <div className="chinese-new-year-decor" aria-hidden="true">
      <div className="lantern-string">
        {Array.from({ length: 6 }, (_, index) => <span key={index}>福</span>)}
      </div>
      <svg className="chinese-dragon" viewBox="0 0 210 150">
        <path d="M48 128c-29-7-31-34-10-46 18-10 41 2 44 24 3 18-10 31-24 34" fill="none" stroke="#d8ad39" strokeWidth="24" strokeLinecap="round" />
        <path d="M46 128c-18-5-23-20-12-29 13-11 35 1 34 18" fill="none" stroke="#e6c96c" strokeWidth="8" strokeLinecap="round" />
        <g fill="#c82c32" stroke="#7f171c" strokeWidth="2">
          <circle cx="55" cy="85" r="13" /><circle cx="72" cy="74" r="13" />
          <circle cx="89" cy="66" r="14" /><circle cx="108" cy="64" r="14" />
          <circle cx="126" cy="69" r="13" /><circle cx="141" cy="79" r="12" />
        </g>
        <path d="M134 76c13-10 27-13 38-8 11 6 11 20-1 27-12 7-27 3-38-7Z" fill="#c82c32" stroke="#7f171c" strokeWidth="3" />
        <path d="m168 69 8-12 7 15 13-10-3 17" fill="#d8ad39" stroke="#7f171c" strokeWidth="2" />
        <circle cx="158" cy="79" r="3" fill="#f4d675" />
        <path d="m172 91 13 12-17-4" fill="#f4d675" stroke="#7f171c" strokeWidth="2" />
        <path d="M105 55c-7-13-18-17-27-11 12-1 16 8 17 19M121 58c1-13 9-20 20-17-9 5-10 14-8 21M142 67c7-10 17-12 24-5-10 0-16 7-16 16" fill="#d8ad39" stroke="#7f171c" strokeWidth="2" />
        <g fill="#d8ad39">
          <path d="m61 69-14-10 1 20Z" /><path d="m79 58-12-14 18 7Z" />
          <path d="m98 51-7-17 15 12Z" /><path d="m117 53-2-17 12 15Z" />
        </g>
        <path d="M44 137c-12 5-19 1-23-7" fill="none" stroke="#d8ad39" strokeWidth="5" strokeLinecap="round" />
      </svg>
    </div>
  )
}

function EasterDecor() {
  return (
    <div className="easter-decor" aria-hidden="true">
      <div className="egg-string">
        {Array.from({ length: 12 }, (_, index) => <span key={index} />)}
      </div>
      <svg className="easter-eggs" viewBox="0 0 170 145">
        <ellipse cx="50" cy="91" rx="24" ry="34" fill="#e9aeb3" transform="rotate(-12 50 91)" />
        <ellipse cx="50" cy="91" rx="12" ry="18" fill="none" stroke="#fff4c9" strokeWidth="7" transform="rotate(-12 50 91)" />
        <ellipse cx="88" cy="82" rx="27" ry="38" fill="#80a68b" transform="rotate(7 88 82)" />
        <path d="m70 69 36 26M67 91l39-23" fill="none" stroke="#f5e3a4" strokeWidth="7" />
        <ellipse cx="128" cy="98" rx="22" ry="31" fill="#78a8c4" transform="rotate(14 128 98)" />
        <circle cx="128" cy="98" r="10" fill="#fff4c9" />
        <path d="M30 124c34-10 75-9 118 2" fill="none" stroke="#8ba47a" strokeWidth="8" strokeLinecap="round" />
      </svg>
    </div>
  )
}

function Brand() {
  return (
    <div className="brand">
      <div className="brand-mark" aria-hidden="true">Q!</div>
      <div>
        <h1>Quizparody</h1>
        <p className="subtitle">Quizkveld · velg en luke og spill om poengene</p>
      </div>
    </div>
  )
}

export default App
