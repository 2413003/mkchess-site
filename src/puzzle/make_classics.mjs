// Build and verify the built-in "classic" puzzles used when Lichess can't be reached.
import { Chess } from 'chess.js'
const uci = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
function fromMoves(sans) { const c = new Chess(); for (const s of sans) c.move(s); return c.fen() }
const P = [
  { id: 'opera', note: "Morphy's Opera Game, Paris 1858", fen: fromMoves('e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7'.split(' ')), solution: ['b3b8', 'd7b8', 'd1d8'], themes: ['mateIn2'] },
  { id: 'legal', note: "Légal's mate, a trap from the 1750s", fen: fromMoves('e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1'.split(' ')), solution: ['c4f7', 'e8e7', 'c3d5'], themes: ['mateIn2'] },
  { id: 'scholar', note: "Scholar's mate", fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', solution: ['h5f7'], themes: ['mateIn1'] },
  { id: 'fool', note: "Fool's mate, the fastest checkmate there is", fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2', solution: ['d8h4'], themes: ['mateIn1'] },
  { id: 'backrank', note: 'A back-rank mate', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'], themes: ['mateIn1'] },
  { id: 'smothered', note: 'A smothered mate', fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', solution: ['g5f7'], themes: ['mateIn1'] },
  { id: 'arabian', note: 'The Arabian mate, over 1,000 years old', fen: '7k/1R6/5N2/8/8/8/8/6K1 w - - 0 1', solution: ['b7h7'], themes: ['mateIn1'] },
  { id: 'queen', note: 'Queen and king working together', fen: 'k7/8/1K6/8/8/8/8/7Q w - - 0 1', solution: ['h1h8'], themes: ['mateIn1'] },
  { id: 'rook', note: 'Rook and king working together', fen: '7k/8/6K1/8/8/8/8/R7 w - - 0 1', solution: ['a1a8'], themes: ['mateIn1'] },
  { id: 'anastasia', note: "Anastasia's mate", fen: '5r1k/4Nppp/8/8/8/8/8/4R1K1 w - - 0 1', solution: ['e1e5'], themes: [] },
]
const out = []
for (const p of P) {
  const c = new Chess(p.fen)
  let ok = true
  for (const u of p.solution) { try { c.move(uci(u)) } catch (e) { ok = false; console.log('ILLEGAL', p.id, u); break } }
  const mate = ok && c.isCheckmate()
  console.log(p.id.padEnd(10), ok ? 'legal' : 'BAD', mate ? 'checkmate' : 'not mate', p.fen)
  if (ok && mate) out.push(p)
}
console.log('kept', out.length)
import { writeFileSync } from 'fs'
writeFileSync(new URL('classics.js', import.meta.url), '// Built-in classic puzzles (verified with chess.js), used when the Lichess daily puzzle cannot be loaded.\nexport const CLASSICS = ' + JSON.stringify(out.map(({ id, note, fen, solution, themes }) => ({ id, note, fen, solution, themes })), null, 1) + '\n')
