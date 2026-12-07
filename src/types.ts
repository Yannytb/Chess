export type GameStatus = 'waiting' | 'playing' | 'finished';
export type PlayerColor = 'white' | 'black';

export interface PersistedPlayer {
  id: string;
  name: string;
  rating?: number;
  wins?: number;
  losses?: number;
  draws?: number;
  teamId?: string | null;
}

export interface AuthResponse {
  ok: boolean;
  message?: string;
  player?: PersistedPlayer;
  token?: string;
}

export interface ClientInfo {
  id: string;
  name: string;
  roomId?: string | null;
  color?: PlayerColor | null;
  teamId?: string | null;
  teamName?: string | null;
  teamColor?: string | null;
}

export interface TeamInfo {
  id: string;
  name: string;
  color: string;
  creatorId: string;
  memberIds: string[];
  isPrivate: boolean;
}

export interface ClientGameState {
  fen: string;
  turn: PlayerColor;
  whitePlayerId: string | null;
  blackPlayerId: string | null;
  whiteTime: number;
  blackTime: number;
  status: GameStatus;
  result?: string | null;
  history?: string[];
}