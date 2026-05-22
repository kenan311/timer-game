export type RoomPhase = "lobby" | "countdown" | "running" | "reveal";

export type GameMode = "guess-time" | "reaction-time" | "freeze-reaction";

export type FreezeMovement = "bouncing-ball" | "rotating-cursor" | "moving-square" | "shrinking-circle" | "zig-zag";

export type TimerVisibility = "hidden" | "visible-after-round";

export type EventKind = "system" | "join" | "leave" | "host" | "stop" | "score";

export type RoomSettings = {
  mode: GameMode;
  targetSeconds: number;
  totalRounds: number;
  maxPlayers: number;
  timerVisibility: TimerVisibility;
};

export type PlayerView = {
  sessionId: string;
  nickname: string;
  connected: boolean;
  isHost: boolean;
  score: number;
  winStreak: number;
  bestStreak: number;
  stoppedThisRound: boolean;
  reactionTimeMs: number | null;
  falseStart: boolean;
  eliminated: boolean;
  lateRelease: boolean;
};

export type RoundResult = {
  sessionId: string;
  nickname: string;
  stoppedAtMs: number | null;
  differenceMs: number | null;
  reactionTimeMs: number | null;
  falseStart: boolean;
  eliminated: boolean;
  lateRelease: boolean;
  rank: number | null;
  points: number;
  penalty: number;
  isWinner: boolean;
};

export type GameEvent = {
  id: string;
  kind: EventKind;
  message: string;
  createdAt: number;
};

export type RoomView = {
  code: string;
  phase: RoomPhase;
  serverNow: number;
  hostSessionId: string;
  settings: RoomSettings;
  currentRound: number;
  matchOver: boolean;
  countdownEndsAt?: number;
  reactionSignalAt?: number;
  freezeMovement?: FreezeMovement;
  stoppedCount: number;
  roundParticipantCount: number;
  players: PlayerView[];
  results: RoundResult[];
  eventLog: GameEvent[];
};

export type CreateRoomPayload = {
  nickname: string;
  sessionId: string;
  mode?: GameMode;
};

export type JoinRoomPayload = {
  code: string;
  nickname: string;
  sessionId: string;
};

export type ResumeRoomPayload = {
  code: string;
  sessionId: string;
};

export type UpdateSettingsPayload = Partial<RoomSettings>;

export type Ack<T extends object = object> =
  | ({
      ok: true;
    } & T)
  | {
      ok: false;
      error: string;
    };

export type RoomAck = Ack<{
  room: RoomView;
  sessionId: string;
}>;

export interface ServerToClientEvents {
  "room:update": (room: RoomView) => void;
  "room:error": (message: string) => void;
}

export interface ClientToServerEvents {
  "room:create": (payload: CreateRoomPayload, callback: (response: RoomAck) => void) => void;
  "room:join": (payload: JoinRoomPayload, callback: (response: RoomAck) => void) => void;
  "room:resume": (payload: ResumeRoomPayload, callback: (response: RoomAck) => void) => void;
  "room:leave": () => void;
  "player:rename": (nickname: string) => void;
  "player:stop": (callback?: (response: Ack<{ stoppedAtMs?: number; reactionTimeMs?: number; falseStart?: boolean }>) => void) => void;
  "host:updateSettings": (payload: UpdateSettingsPayload, callback?: (response: Ack) => void) => void;
  "host:startMatch": (callback?: (response: Ack) => void) => void;
  "host:nextRound": (callback?: (response: Ack) => void) => void;
  "host:returnLobby": (callback?: (response: Ack) => void) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export type SocketData = {
  code?: string;
  sessionId?: string;
};

export const DEFAULT_SETTINGS: RoomSettings = {
  mode: "guess-time",
  targetSeconds: 10,
  totalRounds: 5,
  maxPlayers: 4,
  timerVisibility: "visible-after-round"
};

export const MIN_PLAYERS = 2;
export const ROOM_CODE_LENGTH = 6;
export const REACTION_FALSE_START_PENALTY = -1;
