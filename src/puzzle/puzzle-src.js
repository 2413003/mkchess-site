/*! MK Chess puzzle of the day.
 * Board: cm-chessboard (MIT License, Copyright (c) Stefan Haack, https://github.com/shaack/cm-chessboard)
 * Rules: chess.js (BSD 2-Clause License, Copyright (c) Jeff Hlywa, https://github.com/jhlywa/chess.js)
 * Pieces: Cburnett, via Wikimedia Commons (CC BY-SA 3.0). Puzzles: Lichess daily puzzle (lichess.org).
 */
import { Chessboard, COLOR, INPUT_EVENT_TYPE, BORDER_TYPE } from 'cm-chessboard/src/Chessboard.js'
import { Markers } from 'cm-chessboard/src/extensions/markers/Markers.js'
import { Accessibility } from 'cm-chessboard/src/extensions/accessibility/Accessibility.js'
import { Chess } from 'chess.js'
import { CLASSICS } from './classics.js'

const API = 'https://lichess.org/api/puzzle/daily'
const STORE = 'mkchess.puzzle.v1'          // streak, kept on this device: {streak, best, last, solved: {id: day}}
const CACHE = 'mkchess.puzzle.daily.v1'    // today's puzzle, so it loads instantly on the next visit
const MARK = {
  last: { class: 'mkz-last', slice: 'markerSquare' },
  sel: { class: 'mkz-sel', slice: 'markerSquare' },
  hint: { class: 'mkz-hint', slice: 'markerCircle' },
  wrong: { class: 'mkz-wrong', slice: 'markerSquare' }
}
const SIDE = { w: 'White', b: 'Black' }
const MISSES = ['That move doesn’t work here. Try again.', 'Close, but not the move. Try again.', 'Hmm, not that one. Have another look.']
const MILESTONES = [3, 7, 14, 30, 50, 100, 365]
const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M10 2c0-.88 1.06-1.33 1.69-.72 1.96 1.88 3.1 6 1.75 9.12l-.08.17.01.01c.63.13 1.2-.43 2.3-2.17l.14-.23a1 1 0 0 1 1.58-.15c1.34 1.44 2.6 4.38 2.6 6.27 0 4.27-3.59 7.7-8 7.7s-8-3.43-8-7.7c0-2.25 1.02-4.72 2.63-6.3l.6-.59c.25-.24.44-.43.62-.62C9.29 5.27 10 3.86 10 2"/></svg>'

const pad = n => (n < 10 ? '0' : '') + n
const dayKey = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d) }
const read = k => { try { return JSON.parse(localStorage.getItem(k)) } catch (e) { return null } }
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { /* private mode: no streak */ } }
const uci = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined })
const wait = ms => new Promise(r => setTimeout(r, ms))
const $ = id => document.getElementById(id)
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's')

// ---------- today's puzzle ----------
function playable(p) {               // the solution must play out legally from the start position
  const c = new Chess(p.fen)
  for (const u of p.solution) c.move(uci(u))
  return p
}
function fromLichess(j) {
  const pz = j.puzzle, sans = ((j.game && j.game.pgn) || '').trim().split(/\s+/).filter(Boolean)
  let fen = pz.fen, last = pz.lastMove || null
  if (!fen) {
    const c = new Chess()
    for (const s of sans) c.move(s)
    fen = c.fen()
    const h = c.history({ verbose: true }).pop()
    if (h) last = h.from + h.to
  }
  return playable({ source: 'lichess', id: pz.id, fen, solution: pz.solution, rating: pz.rating, themes: pz.themes || [], last, lastSan: sans[sans.length - 1] || null })
}
function classic(day) {               // a famous position when Lichess can't be reached
  const n = Math.round(new Date(day + 'T12:00:00').getTime() / 864e5), p = CLASSICS[((n % CLASSICS.length) + CLASSICS.length) % CLASSICS.length]
  return Object.assign({ source: 'classic', last: null, lastSan: null }, p, { id: 'classic-' + p.id + '-' + day })
}
async function todaysPuzzle() {
  const day = dayKey(), cached = read(CACHE)
  if (cached && cached.day === day && cached.p) return cached.p
  try {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null
    const timer = ctl && setTimeout(() => ctl.abort(), 7000)
    const r = await fetch(API, { headers: { Accept: 'application/json' }, signal: ctl ? ctl.signal : undefined })
    clearTimeout(timer)
    if (!r.ok) throw new Error('HTTP ' + r.status)
    const p = fromLichess(await r.json())
    write(CACHE, { day, p })
    return p
  } catch (e) {
    return classic(day)
  }
}

// ---------- streak (this device only, no sign-up) ----------
function streak() {
  const s = read(STORE) || {}
  s.solved = s.solved || {}
  const today = dayKey(), y = yesterday()
  const alive = s.last === today || s.last === y
  return { s, today, current: alive ? (s.streak || 0) : 0, atRisk: s.last === y, best: s.best || 0 }
}
function recordSolve(id) {
  const st = streak(), s = st.s
  if (s.solved[id]) return { fresh: false, streak: st.current }
  if (s.last !== st.today) s.streak = (s.last === yesterday() ? (s.streak || 0) : 0) + 1
  s.last = st.today
  s.best = Math.max(s.best || 0, s.streak)
  s.solved[id] = st.today
  const ids = Object.keys(s.solved)
  ids.slice(0, Math.max(0, ids.length - 60)).forEach(k => { delete s.solved[k] })
  write(STORE, s)
  return { fresh: true, streak: s.streak, best: s.best }
}
function isSolved(id) { return !!streak().s.solved[id] }
function showStreak() {
  const el = $('mkz-streak')
  if (!el) return
  const st = streak()
  el.hidden = !st.current
  if (st.current) el.innerHTML = FLAME + '<span>' + plural(st.current, 'day') + ' in a row</span>'
}

// ---------- the board ----------
class Puzzle {
  constructor(p, assets) {
    this.p = p
    this.assets = assets
    this.el = { board: $('mkz-board'), turn: $('mkz-turn'), status: $('mkz-status'), detail: $('mkz-detail'),
      hint: $('mkz-hint'), restart: $('mkz-restart'), answer: $('mkz-answer'), win: $('mkz-win'), credit: $('mkz-credit') }
    this.el.hint.addEventListener('click', () => this.hint())
    this.el.restart.addEventListener('click', () => this.start(true))
    this.el.answer.addEventListener('click', () => this.reveal())
    this.el.credit.innerHTML = this.p.source === 'lichess'
      ? 'Puzzle from <a href="https://lichess.org/training/' + esc(this.p.id) + '" target="_blank" rel="noopener">Lichess</a>' + (this.p.rating ? ', rated ' + esc(this.p.rating) : '') + '. '
      : 'A classic: ' + esc(this.p.note) + '. '
    this.el.credit.innerHTML += 'Pieces by Cburnett, <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA 3.0</a>.'
    showStreak()
    this.start(false)
  }

  start(again) {
    if (this.board) this.board.destroy()
    this.el.board.textContent = ''
    this.chess = new Chess(this.p.fen)
    this.color = this.chess.turn()
    this.step = 0; this.misses = 0; this.hints = 0; this.done = false; this.busy = false
    this.board = new Chessboard(this.el.board, {
      position: this.p.fen,
      orientation: this.color === 'w' ? COLOR.white : COLOR.black,
      assetsUrl: this.assets,
      style: { cssClass: 'mkchess', showCoordinates: true, borderType: BORDER_TYPE.none, aspectRatio: 1,
        pieces: { file: 'pieces/standard.svg' }, animationDuration: 240 },
      extensions: [
        { class: Markers, props: { autoMarkers: MARK.sel } },
        { class: Accessibility, props: { language: 'en', movePieceForm: false, boardAsTable: false, piecesAsList: true, brailleNotationInAlt: true, keyboardMoveInput: true } }
      ]
    })
    this.el.board.classList.add('is-ready')
    if (this.p.last) this.board.addMarker(MARK.last, this.p.last.slice(0, 2)), this.board.addMarker(MARK.last, this.p.last.slice(2, 4))
    this.el.turn.innerHTML = '<span class="mkz-dot mkz-dot-' + this.color + '" aria-hidden="true"></span>' + SIDE[this.color] + ' to play'
    this.el.win.hidden = true
    this.el.answer.hidden = true
    this.el.hint.disabled = false
    this.el.restart.disabled = !again
    this.el.restart.textContent = 'Start again'
    if (!again && isSolved(this.p.id)) return this.showSolved()
    const n = (this.p.themes.find(t => /^mateIn\d$/.test(t)) || '').slice(6)
    const goal = n ? 'Find checkmate in ' + (n === '1' ? 'one move.' : (n === '2' ? 'two moves.' : n + ' moves.')) : 'Find the best move.'
    const context = this.p.lastSan ? SIDE[this.color === 'w' ? 'b' : 'w'] + ' just played ' + this.p.lastSan + '. ' : ''
    const st = streak()
    const nudge = !again && st.atRisk ? ' Solve it to make it ' + (st.current + 1) + ' days in a row.' : ''
    this.say('Your move', context + goal + nudge)
    this.board.enableMoveInput(e => this.input(e), this.color === 'w' ? COLOR.white : COLOR.black)
  }

  say(status, detail) { this.el.status.textContent = status; this.el.detail.textContent = detail }

  input(e) {
    const T = INPUT_EVENT_TYPE
    if (e.type === T.moveInputStarted) {
      if (this.busy || this.done) return false
      const moves = this.chess.moves({ square: e.squareFrom, verbose: true })
      this.board.removeLegalMovesMarkers()
      this.board.addLegalMovesMarkers(moves)
      return moves.length > 0
    }
    if (e.type === T.validateMoveInput) {
      this.board.removeLegalMovesMarkers()
      if (this.busy || this.done) return false
      const want = this.p.solution[this.step] || ''
      const promotion = want.slice(0, 4) === e.squareFrom + e.squareTo && want[4] ? want[4] : 'q'
      let mv = null
      try { mv = this.chess.move({ from: e.squareFrom, to: e.squareTo, promotion }) } catch (err) { mv = null }
      if (!mv) return false                                   // not a legal move: the piece goes back
      if (mv.from + mv.to + (mv.promotion || '') === want || this.chess.isCheckmate()) {
        this.busy = true
        setTimeout(() => this.played(mv), 0)                  // after the board has made the move
        return true
      }
      this.chess.undo()
      this.miss(e.squareTo)
      return false
    }
    if (e.type === T.moveInputCanceled) this.board.removeLegalMovesMarkers()
    return undefined
  }

  lastMove(from, to) {
    this.board.removeMarkers(MARK.last)
    this.board.addMarker(MARK.last, from)
    this.board.addMarker(MARK.last, to)
  }

  async played(mv) {
    this.board.removeMarkers(MARK.hint)
    await this.board.setPosition(this.chess.fen(), true)     // also handles castling, en passant and promotion
    this.lastMove(mv.from, mv.to)
    this.step++
    this.hints = 0
    this.el.restart.disabled = false
    const mate = this.chess.isCheckmate()
    if (mate || this.step >= this.p.solution.length) return this.solved(mate)
    this.say('Good move!', 'Keep going…')
    await wait(500)
    const reply = this.chess.move(uci(this.p.solution[this.step]))
    await this.board.setPosition(this.chess.fen(), true)
    this.lastMove(reply.from, reply.to)
    this.step++
    this.busy = false
    this.say('Your move', SIDE[reply.color] + ' replied ' + reply.san + '. What’s next?')
  }

  miss(square) {
    this.misses++
    this.board.addMarker(MARK.wrong, square)
    setTimeout(() => this.board && this.board.removeMarkers(MARK.wrong), 700)
    this.say('Not quite', MISSES[(this.misses - 1) % MISSES.length])
    if (this.misses >= 2 && !this.done) this.el.answer.hidden = false
    this.el.restart.disabled = false
  }

  hint() {
    const want = this.p.solution[this.step]
    if (!want || this.done || this.busy) return
    this.hints++
    this.board.removeMarkers(MARK.hint)
    this.board.addMarker(MARK.hint, want.slice(0, 2))
    if (this.hints > 1) this.board.addMarker(MARK.hint, want.slice(2, 4))
    this.say('Hint', this.hints > 1 ? 'Move the circled piece to the other circled square.' : 'Try moving the circled piece.')
  }

  async reveal() {                       // shows the answer; doesn't count towards the streak
    this.busy = true
    this.el.answer.hidden = true
    this.el.hint.disabled = true
    this.board.disableMoveInput()
    this.board.removeMarkers(MARK.hint)
    this.say('Here’s the answer', 'Watch the moves…')
    while (this.step < this.p.solution.length) {
      const mv = this.chess.move(uci(this.p.solution[this.step]))
      await this.board.setPosition(this.chess.fen(), true)
      this.lastMove(mv.from, mv.to)
      this.step++
      await wait(600)
    }
    this.done = true
    this.el.restart.disabled = false
    this.say('That’s the answer', 'Puzzles get easier with practice. A new one arrives tomorrow.')
  }

  solved(mate) {
    this.done = true
    this.board.disableMoveInput()
    this.el.hint.disabled = true
    this.el.answer.hidden = true
    this.el.restart.disabled = false
    this.el.restart.textContent = 'Play again'
    const r = recordSolve(this.p.id)
    showStreak()
    const first = this.misses === 0 && this.hints === 0 ? 'First try. ' : ''
    let detail
    if (!r.fresh) detail = 'Solved again. A new puzzle arrives tomorrow.'
    else if (r.streak > 1) detail = first + 'That’s ' + r.streak + ' days in a row. See you tomorrow!'
    else detail = first + 'Come back tomorrow for a new one and start a streak.'
    this.say(mate ? 'Checkmate!' : 'Solved!', detail)
    this.el.win.hidden = false
    const big = r.fresh && MILESTONES.indexOf(r.streak) >= 0
    const box = this.el.board.getBoundingClientRect()
    if (window.MKCelebrate) {
      window.MKCelebrate({
        title: big ? r.streak + ' days in a row!' : (mate ? 'Checkmate! Puzzle solved.' : 'Puzzle solved!'),
        text: big ? 'You’re on fire. Keep it going tomorrow.' : (r.fresh && r.streak > 1 ? 'That’s ' + r.streak + ' days in a row.' : 'A new puzzle arrives tomorrow.'),
        big, x: box.left + box.width / 2, y: box.top + box.height / 2
      })
    }
  }

  showSolved() {
    for (const u of this.p.solution) this.chess.move(uci(u))
    this.board.setPosition(this.chess.fen(), false)
    const last = this.p.solution[this.p.solution.length - 1]
    this.lastMove(last.slice(0, 2), last.slice(2, 4))
    this.done = true
    this.el.hint.disabled = true
    this.el.restart.disabled = false
    this.el.restart.textContent = 'Play again'
    this.el.win.hidden = false
    this.say('Solved today ✓', 'A new puzzle arrives tomorrow. Fancy another look? Press Play again.')
  }
}

// ---------- start ----------
const script = document.currentScript
async function init() {
  const root = $('mkz')
  if (!root || root.getAttribute('data-ready')) return
  root.setAttribute('data-ready', '1')
  const assets = new URL('../vendor/cm-chessboard/', script && script.src ? script.src : location.href).href
  try {
    new Puzzle(await todaysPuzzle(), assets)
  } catch (e) {
    const s = $('mkz-status'), d = $('mkz-detail')
    if (s) s.textContent = 'The board is resting'
    if (d) d.textContent = 'Today’s puzzle didn’t load. Try refreshing the page.'
    if (window.console) console.warn('MK Chess puzzle:', e)
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init()
