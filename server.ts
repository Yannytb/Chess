import { randomUUID } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'
import { Chess } from 'chess.js'

type Client = {
  id: string
  name: string
  socket: WebSocket
  roomId?: string
  color?: 'w' | 'b'
  teamId?: string
  teamName?: string
  teamColor?: 'light' | 'dark'
}

type Message = { type: string; [key: string]: unknown }

interface Team {
  id: string
  name: string
  color: 'light' | 'dark'
  creatorId: string
  memberIds: string[]
  isPrivate: boolean
}

interface GameState {
  chess: Chess
  whitePlayerId?: string
  blackPlayerId?: string
  whiteTime: number
  blackTime: number
  lastMoveTime: number
  timerInterval?: NodeJS.Timeout
  drawOfferedBy?: string
  status: 'waiting' | 'playing' | 'finished'
  result?: { winner?: 'w' | 'b'; reason: string }
}

const port = Number(process.env.PORT ?? 8787)
const clients = new Map<string, Client>()
const rooms = new Map<string, Set<string>>()
const games = new Map<string, GameState>()
const teams = new Map<string, Team>()

const INITIAL_TIME = 10 * 60 * 1000 // 10 minutes en ms

function send(socket: WebSocket, message: Message) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message))
  }
}

function broadcast(roomId: string, message: Message, exceptId?: string) {
  for (const clientId of rooms.get(roomId) ?? []) {
    if (clientId !== exceptId) {
      const client = clients.get(clientId)
      if (client) send(client.socket, message)
    }
  }
}

function broadcastToRoom(roomId: string, message: Message) {
  for (const clientId of rooms.get(roomId) ?? []) {
    const client = clients.get(clientId)
    if (client) send(client.socket, message)
  }
}

function broadcastAll(message: Message) {
  for (const client of clients.values()) {
    send(client.socket, message)
  }
}

function leaveRoom(client: Client) {
  if (!client.roomId) return
  const room = rooms.get(client.roomId)
  room?.delete(client.id)
  if (room && room.size === 0) {
    rooms.delete(client.roomId)
    const game = games.get(client.roomId)
    if (game?.timerInterval) clearInterval(game.timerInterval)
    games.delete(client.roomId)
  }
  client.roomId = undefined
  client.color = undefined
}

function createGame(roomId: string): GameState {
  const game: GameState = {
    chess: new Chess(),
    whiteTime: INITIAL_TIME,
    blackTime: INITIAL_TIME,
    lastMoveTime: Date.now(),
    status: 'waiting',
  }
  games.set(roomId, game)
  return game
}

function getGame(roomId: string): GameState | undefined {
  return games.get(roomId)
}

function assignColor(roomId: string, clientId: string): 'w' | 'b' | undefined {
  const game = getGame(roomId)
  if (!game) return undefined

  if (!game.whitePlayerId) {
    game.whitePlayerId = clientId
    return 'w'
  }
  if (!game.blackPlayerId && game.whitePlayerId !== clientId) {
    game.blackPlayerId = clientId
    return 'b'
  }
  return undefined
}

function stopGameTimer(roomId: string) {
  const game = getGame(roomId)
  if (game?.timerInterval) {
    clearInterval(game.timerInterval)
    game.timerInterval = undefined
  }
}

function endGame(roomId: string, winner: 'w' | 'b' | undefined, reason: string) {
  const game = getGame(roomId)
  if (!game || game.status === 'finished') return

  game.status = 'finished'
  game.result = { winner, reason }
  stopGameTimer(roomId)

  broadcastToRoom(roomId, {
    type: 'game-end',
    winner,
    reason,
    fen: game.chess.fen(),
  })
}

function startGameTimer(roomId: string) {
  const game = getGame(roomId)
  if (!game || game.timerInterval) return

  game.status = 'playing'
  game.lastMoveTime = Date.now()

  game.timerInterval = setInterval(() => {
    const now = Date.now()
    const elapsed = now - game.lastMoveTime

    if (game.chess.turn() === 'w') {
      game.whiteTime = Math.max(0, game.whiteTime - elapsed)
      if (game.whiteTime <= 0) {
        endGame(roomId, 'b', 'Temps écoulé')
        return
      }
    } else {
      game.blackTime = Math.max(0, game.blackTime - elapsed)
      if (game.blackTime <= 0) {
        endGame(roomId, 'w', 'Temps écoulé')
        return
      }
    }

    game.lastMoveTime = now
    broadcastToRoom(roomId, {
      type: 'time-update',
      whiteTime: game.whiteTime,
      blackTime: game.blackTime,
    })
  }, 1000)
}

function handleMove(
  roomId: string,
  clientId: string,
  moveData: { from: string; to: string; promotion?: string },
) {
  const game = getGame(roomId)
  const client = clients.get(clientId)
  if (!game || !client || game.status !== 'playing') return false

  const isWhiteTurn = game.chess.turn() === 'w'
  const isPlayerWhite = game.whitePlayerId === clientId
  if (isWhiteTurn !== isPlayerWhite) return false

  try {
    const move = game.chess.move(moveData)
    if (!move) return false

    const now = Date.now()
    const elapsed = now - game.lastMoveTime
    if (isWhiteTurn) {
      game.whiteTime = Math.max(0, game.whiteTime - elapsed)
    } else {
      game.blackTime = Math.max(0, game.blackTime - elapsed)
    }
    game.lastMoveTime = now

    if (game.chess.isCheckmate()) {
      endGame(roomId, game.chess.turn() === 'w' ? 'b' : 'w', 'Échec et mat')
    } else if (game.chess.isStalemate()) {
      endGame(roomId, undefined, 'Pat')
    } else if (game.chess.isDraw()) {
      endGame(roomId, undefined, 'Nulle')
    }

    broadcastToRoom(roomId, {
      type: 'game-move',
      move: moveData,
      san: move.san,
      fen: game.chess.fen(),
      turn: game.chess.turn(),
      whiteTime: game.whiteTime,
      blackTime: game.blackTime,
      check: game.chess.isCheck(),
      checkmate: game.chess.isCheckmate(),
    })

    return true
  } catch {
    return false
  }
}

// Gestion des équipes
function leaveTeam(client: Client) {
  if (!client.teamId) return
  const team = teams.get(client.teamId)
  if (team) {
    team.memberIds = team.memberIds.filter((id) => id !== client.id)
    if (team.memberIds.length === 0) {
      teams.delete(client.teamId)
    }
  }
  client.teamId = undefined
  client.teamName = undefined
  client.teamColor = undefined
}

function createTeam(clientId: string, teamName: string, isPrivate: boolean): Team | null {
  const client = clients.get(clientId)
  if (!client) return null

  leaveTeam(client)

  const teamId = randomUUID().substring(0, 8)
  const team: Team = {
    id: teamId,
    name: teamName.trim(),
    color: Math.random() < 0.5 ? 'light' : 'dark',
    creatorId: clientId,
    memberIds: [clientId],
    isPrivate,
  }

  teams.set(teamId, team)
  client.teamId = teamId
  client.teamName = team.name
  client.teamColor = team.color

  return team
}

function joinTeam(clientId: string, teamId: string): { ok: boolean; error?: string; team?: Team } {
  const client = clients.get(clientId)
  if (!client) return { ok: false, error: 'Client introuvable.' }

  const team = teams.get(teamId)
  if (!team) return { ok: false, error: 'Équipe introuvable.' }
  if (team.isPrivate) return { ok: false, error: 'Cette équipe est privée.' }
  if (team.memberIds.length >= 8) {
    return { ok: false, error: "L'équipe est pleine (8 membres maximum)." }
  }

  leaveTeam(client)

  team.memberIds.push(client.id)
  client.teamId = team.id
  client.teamName = team.name
  client.teamColor = team.color

  return { ok: true, team }
}

const server = new WebSocketServer({ port })

server.on('connection', (socket) => {
  const client: Client = { id: randomUUID(), name: 'Joueur invité', socket }
  clients.set(client.id, client)
  send(socket, { type: 'connected', clientId: client.id })

  socket.on('message', (raw) => {
    let message: Message
    try {
      message = JSON.parse(raw.toString()) as Message
    } catch {
      return send(socket, { type: 'error', message: 'Message JSON invalide.' })
    }

    if (message.type === 'identify') {
      client.name =
        typeof message.name === 'string' && message.name.trim()
          ? message.name.trim()
          : client.name
      return send(socket, { type: 'identified', name: client.name })
    }

    if (message.type === 'login' && typeof message.name === 'string') {
      const cleanName = message.name.trim()
      if (!cleanName) {
        return send(socket, { type: 'error', message: 'Nom invalide.' })
      }
      const existingClient = Array.from(clients.values()).find(
        (c) => c.name === cleanName && c.id !== client.id,
      )
      if (existingClient) {
        return send(socket, {
          type: 'error',
          message: 'Ce nom est déjà utilisé par un autre client.',
        })
      }

      client.name = cleanName
      return send(socket, { type: 'logged-in', name: client.name })
    }

    if (message.type === 'join-room' && typeof message.roomId === 'string') {
      leaveRoom(client)
      client.roomId = message.roomId
      let room = rooms.get(message.roomId)
      if (!room) {
        room = new Set<string>()
        rooms.set(message.roomId, room)
      }
      room.add(client.id)
      return send(socket, { type: 'room-joined', roomId: message.roomId })
    }

    if (message.type === 'create-game' && typeof message.roomId === 'string') {
      leaveRoom(client)
      client.roomId = message.roomId
      const room = new Set<string>()
      room.add(client.id)
      rooms.set(message.roomId, room)

      const game = createGame(message.roomId)
      const color = assignColor(message.roomId, client.id)
      client.color = color

      return send(socket, {
        type: 'game-created',
        roomId: message.roomId,
        color,
        fen: game.chess.fen(),
        whiteTime: game.whiteTime,
        blackTime: game.blackTime,
      })
    }

    if (message.type === 'join-game' && typeof message.roomId === 'string') {
      const room = rooms.get(message.roomId)
      if (!room || room.size >= 2) {
        return send(socket, { type: 'error', message: 'Partie complète ou inexistante.' })
      }

      leaveRoom(client)
      client.roomId = message.roomId
      room.add(client.id)

      const game = getGame(message.roomId)
      const color = assignColor(message.roomId, client.id)
      client.color = color

      send(socket, {
        type: 'game-joined',
        roomId: message.roomId,
        color,
        fen: game?.chess.fen(),
        whiteTime: game?.whiteTime,
        blackTime: game?.blackTime,
        status: game?.status,
      })

      if (game && game.whitePlayerId && game.blackPlayerId && game.status === 'waiting') {
        startGameTimer(message.roomId)
        broadcastToRoom(message.roomId, { type: 'game-start', fen: game.chess.fen() })
      }
      return
    }

    if (message.type === 'chat' && client.roomId && typeof message.text === 'string') {
      return broadcast(client.roomId, {
        type: 'chat',
        from: client.name,
        text: message.text,
        sentAt: Date.now(),
      })
    }

    if (message.type === 'game-move' && client.roomId && message.move) {
      const success = handleMove(
        client.roomId,
        client.id,
        message.move as { from: string; to: string; promotion?: string },
      )
      if (!success) {
        send(socket, { type: 'error', message: 'Coup invalide.' })
      }
      return
    }

    if (message.type === 'offer-draw' && client.roomId) {
      const game = getGame(client.roomId)
      if (game && game.status === 'playing') {
        game.drawOfferedBy = client.id
        broadcastToRoom(client.roomId, { type: 'draw-offered', from: client.name })
      }
      return
    }

    if (message.type === 'accept-draw' && client.roomId) {
      const game = getGame(client.roomId)
      if (
        game &&
        game.status === 'playing' &&
        game.drawOfferedBy &&
        game.drawOfferedBy !== client.id
      ) {
        endGame(client.roomId, undefined, 'Nulle par consentement mutuel')
      }
      return
    }

    if (message.type === 'resign' && client.roomId) {
      const game = getGame(client.roomId)
      if (game && game.status === 'playing') {
        const winner = game.whitePlayerId === client.id ? 'b' : 'w'
        endGame(client.roomId, winner, 'Abandon')
      }
      return
    }

    if (message.type === 'create-team' && typeof message.teamName === 'string') {
      const isPrivate = message.isPrivate === true
      const team = createTeam(client.id, message.teamName, isPrivate)
      if (!team) {
        return send(socket, { type: 'error', message: "Impossible de créer l'équipe." })
      }
      return send(socket, {
        type: 'team-created',
        teamId: team.id,
        teamName: team.name,
        isPrivate: team.isPrivate,
        teamColor: team.color,
      })
    }

    if (message.type === 'join-team' && typeof message.teamId === 'string') {
      const result = joinTeam(client.id, message.teamId)
      if (!result.ok || !result.team) {
        return send(socket, {
          type: 'error',
          message: result.error ?? "Impossible de rejoindre l'équipe.",
        })
      }
      return send(socket, {
        type: 'team-joined',
        teamId: result.team.id,
        teamName: result.team.name,
        isPrivate: result.team.isPrivate,
        teamColor: result.team.color,
      })
    }

    if (message.type === 'leave-team') {
      leaveTeam(client)
      return send(socket, { type: 'team-left' })
    }

    if (message.type === 'list-teams') {
      const publicTeams = Array.from(teams.values()).filter((t) => !t.isPrivate)
      return send(socket, { type: 'teams-list', teams: publicTeams })
    }

    if (message.type === 'save-player' && typeof message.stats === 'object' && message.stats !== null) {
      broadcastAll({
        type: 'leaderboard-update',
        player: { name: client.name, ...(message.stats as Record<string, unknown>) },
      })
      return send(socket, { type: 'player-saved', success: true })
    }

    if (message.type === 'get-leaderboard') {
      return send(socket, { type: 'leaderboard-data', players: [] })
    }

    return send(socket, { type: 'error', message: 'Type de message inconnu.' })
  })

  socket.on('close', () => {
    if (client.roomId) {
      const game = getGame(client.roomId)
      if (game && game.status === 'playing') {
        const winner = game.whitePlayerId === client.id ? 'b' : 'w'
        endGame(client.roomId, winner, "Déconnexion de l'adversaire")
      }
    }
    leaveRoom(client)
    leaveTeam(client)
    clients.delete(client.id)
  })
})

console.log(`Checkmate Studio realtime server listening on ws://localhost:${port}`)