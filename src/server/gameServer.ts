import type { Server, Socket } from "socket.io";
import {
  DEFAULT_SETTINGS,
  MIN_PLAYERS,
  REACTION_FALSE_START_PENALTY,
  ROOM_CODE_LENGTH,
  type Ack,
  type ClientToServerEvents,
  type EventKind,
  type FreezeMovement,
  type GameEvent,
  type InterServerEvents,
  type PlayerView,
  type RoomSettings,
  type RoomView,
  type RoundResult,
  type ServerToClientEvents,
  type SocketData,
  type UpdateSettingsPayload
} from "../lib/gameTypes";

type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;
type GameServer = Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

type PlayerRecord = {
  sessionId: string;
  socketId?: string;
  nickname: string;
  connected: boolean;
  isHost: boolean;
  score: number;
  winStreak: number;
  bestStreak: number;
  stoppedAtMs?: number;
  reactionTimeMs?: number;
  falseStarted?: boolean;
  eliminated?: boolean;
  lateRelease?: boolean;
  lastSeenAt: number;
};

type RoomRecord = {
  code: string;
  hostSessionId: string;
  settings: RoomSettings;
  phase: RoomView["phase"];
  currentRound: number;
  matchOver: boolean;
  countdownEndsAt?: number;
  roundStartedAt?: number;
  roundEndsAt?: number;
  reactionSignalAt?: number;
  freezeMovement?: FreezeMovement;
  roundParticipantIds: string[];
  results: RoundResult[];
  players: Map<string, PlayerRecord>;
  eventLog: GameEvent[];
};

const rooms = new Map<string, RoomRecord>();
const roomTimers = new Map<string, NodeJS.Timeout[]>();
const roomCleanupTimers = new Map<string, NodeJS.Timeout>();
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const freezeMovements: FreezeMovement[] = ["bouncing-ball", "rotating-cursor", "moving-square", "shrinking-circle", "zig-zag"];

export function registerGameServer(io: GameServer) {
  io.on("connection", (socket) => {
    socket.on("room:create", (payload, callback) => {
      const nickname = cleanNickname(payload.nickname);
      const sessionId = cleanSessionId(payload.sessionId);

      if (!nickname) {
        callback({ ok: false, error: "Choose a nickname first." });
        return;
      }

      const code = createRoomCode();
      const room: RoomRecord = {
        code,
        hostSessionId: sessionId,
        settings: { ...DEFAULT_SETTINGS, mode: cleanMode(payload.mode) },
        phase: "lobby",
        currentRound: 0,
        matchOver: false,
        roundParticipantIds: [],
        results: [],
        players: new Map(),
        eventLog: []
      };

      const player = createPlayer(sessionId, nickname, true);
      room.players.set(sessionId, player);
      rooms.set(code, room);
      addEvent(room, "host", `${nickname} created the room.`);
      attachSocketToPlayer(socket, room, player);
      broadcastRoom(io, room);
      callback({ ok: true, room: toRoomView(room), sessionId });
    });

    socket.on("room:join", (payload, callback) => {
      const code = cleanRoomCode(payload.code);
      const nickname = cleanNickname(payload.nickname);
      const sessionId = cleanSessionId(payload.sessionId);
      const room = rooms.get(code);

      if (!room) {
        callback({ ok: false, error: "Room not found. Check the code and try again." });
        return;
      }

      if (!nickname) {
        callback({ ok: false, error: "Choose a nickname first." });
        return;
      }

      const existing = room.players.get(sessionId);
      if (existing) {
        existing.nickname = nickname;
        attachSocketToPlayer(socket, room, existing);
        addEvent(room, "join", `${nickname} rejoined.`);
        broadcastRoom(io, room);
        callback({ ok: true, room: toRoomView(room), sessionId });
        return;
      }

      if (room.phase !== "lobby") {
        callback({ ok: false, error: "That match is already in progress." });
        return;
      }

      if (room.players.size >= room.settings.maxPlayers) {
        callback({ ok: false, error: "That room is full." });
        return;
      }

      const player = createPlayer(sessionId, nickname, false);
      room.players.set(sessionId, player);
      attachSocketToPlayer(socket, room, player);
      addEvent(room, "join", `${nickname} joined the lobby.`);
      broadcastRoom(io, room);
      callback({ ok: true, room: toRoomView(room), sessionId });
    });

    socket.on("room:resume", (payload, callback) => {
      const code = cleanRoomCode(payload.code);
      const sessionId = cleanSessionId(payload.sessionId);
      const room = rooms.get(code);
      const player = room?.players.get(sessionId);

      if (!room || !player) {
        callback({ ok: false, error: "No active room session found." });
        return;
      }

      attachSocketToPlayer(socket, room, player);
      addEvent(room, "join", `${player.nickname} reconnected.`);
      broadcastRoom(io, room);
      callback({ ok: true, room: toRoomView(room), sessionId });
    });

    socket.on("player:rename", (nickname) => {
      const context = getSocketContext(socket);
      if (!context) return;
      const cleaned = cleanNickname(nickname);
      if (!cleaned) return;
      context.player.nickname = cleaned;
      addEvent(context.room, "system", `${cleaned} updated their nickname.`);
      broadcastRoom(io, context.room);
    });

    socket.on("host:updateSettings", (payload, callback) => {
      const context = getSocketContext(socket);
      if (!context) {
        callback?.({ ok: false, error: "Join a room first." });
        return;
      }

      if (!context.player.isHost) {
        callback?.({ ok: false, error: "Only the host can change settings." });
        return;
      }

      if (context.room.phase !== "lobby") {
        callback?.({ ok: false, error: "Settings can only change in the lobby." });
        return;
      }

      context.room.settings = sanitizeSettings({ ...context.room.settings, ...payload }, context.room.players.size);
      addEvent(context.room, "host", "Host updated round settings.");
      broadcastRoom(io, context.room);
      callback?.({ ok: true });
    });

    socket.on("host:startMatch", (callback) => {
      const context = getSocketContext(socket);
      const ready = validateHostAction(context);
      if (!ready.ok) {
        callback?.(ready);
        return;
      }

      const room = context!.room;
      if (room.phase !== "lobby") {
        callback?.({ ok: false, error: "Start from the lobby after the current round ends." });
        return;
      }

      const connectedPlayers = [...room.players.values()].filter((player) => player.connected);
      if (connectedPlayers.length < MIN_PLAYERS) {
        callback?.({ ok: false, error: "You need at least 2 connected players." });
        return;
      }

      room.players.forEach((player) => {
        player.score = 0;
        player.winStreak = 0;
        player.bestStreak = 0;
        resetRoundPlayerState(player);
      });
      room.currentRound = 1;
      room.matchOver = false;
      room.results = [];
      addEvent(room, "host", getRoundStartMessage(room));
      startCountdown(io, room);
      callback?.({ ok: true });
    });

    socket.on("host:nextRound", (callback) => {
      const context = getSocketContext(socket);
      const ready = validateHostAction(context);
      if (!ready.ok) {
        callback?.(ready);
        return;
      }

      const room = context!.room;
      if (room.phase !== "reveal") {
        callback?.({ ok: false, error: "Wait for the round results first." });
        return;
      }

      if (room.currentRound >= room.settings.totalRounds) {
        callback?.({ ok: false, error: "The match is already complete." });
        return;
      }

      room.currentRound += 1;
      room.matchOver = false;
      room.results = [];
      addEvent(room, "host", getRoundStartMessage(room));
      startCountdown(io, room);
      callback?.({ ok: true });
    });

    socket.on("host:returnLobby", (callback) => {
      const context = getSocketContext(socket);
      const ready = validateHostAction(context);
      if (!ready.ok) {
        callback?.(ready);
        return;
      }

      resetToLobby(io, context!.room);
      callback?.({ ok: true });
    });

    socket.on("player:stop", (callback) => {
      const context = getSocketContext(socket);
      if (!context) {
        callback?.({ ok: false, error: "Join a room first." });
        return;
      }

      const { room, player } = context;
      if (room.phase !== "running") {
        callback?.({ ok: false, error: "The timer is not running yet." });
        return;
      }

      if (!room.roundParticipantIds.includes(player.sessionId)) {
        callback?.({ ok: false, error: "You are not in this round." });
        return;
      }

      if (hasPlayerActed(player)) {
        callback?.({ ok: false, error: "You already locked in this round." });
        return;
      }

      if (room.settings.mode === "reaction-time") {
        handleReactionTap(io, room, player, callback);
        return;
      }

      if (room.settings.mode === "freeze-reaction") {
        handleFreezeRelease(io, room, player, callback);
        return;
      }

      if (!room.roundStartedAt) {
        callback?.({ ok: false, error: "The timer is not running yet." });
        return;
      }

      const stoppedAtMs = Math.max(0, Date.now() - room.roundStartedAt);
      player.stoppedAtMs = stoppedAtMs;
      addEvent(room, "stop", `${player.nickname} locked in.`);
      broadcastRoom(io, room);
      callback?.({ ok: true, stoppedAtMs });

      if (everyoneActed(room)) {
        endRound(io, room, "Everyone stopped.");
      }
    });

    socket.on("room:leave", () => {
      const context = getSocketContext(socket);
      if (!context) return;
      markPlayerDisconnected(io, socket, context.room, context.player, true);
    });

    socket.on("disconnect", () => {
      const context = getSocketContext(socket);
      if (!context) return;
      markPlayerDisconnected(io, socket, context.room, context.player, false);
    });
  });
}

function startCountdown(io: GameServer, room: RoomRecord) {
  clearRoomTimers(room.code);
  room.phase = "countdown";
  room.countdownEndsAt = Date.now() + 3500;
  room.roundStartedAt = undefined;
  room.roundEndsAt = undefined;
  room.reactionSignalAt = undefined;
  room.freezeMovement = undefined;
  room.results = [];
  room.roundParticipantIds = [...room.players.values()]
    .filter((player) => player.connected)
    .map((player) => player.sessionId);
  room.players.forEach((player) => {
    resetRoundPlayerState(player);
  });

  broadcastRoom(io, room);
  addTimer(room.code, () => startRunning(io, room), 3500);
}

function startRunning(io: GameServer, room: RoomRecord) {
  if (room.phase !== "countdown") return;

  if (room.settings.mode === "reaction-time") {
    startReactionWait(io, room);
    return;
  }

  if (room.settings.mode === "freeze-reaction") {
    startFreezeRound(io, room);
    return;
  }

  const now = Date.now();
  const targetMs = room.settings.targetSeconds * 1000;
  const overrunMs = Math.max(5000, Math.min(15000, Math.round(targetMs * 0.5)));

  room.phase = "running";
  room.countdownEndsAt = undefined;
  room.roundStartedAt = now;
  room.roundEndsAt = now + targetMs + overrunMs;
  room.reactionSignalAt = undefined;
  room.freezeMovement = undefined;
  addEvent(room, "system", "Timer is running hidden.");
  broadcastRoom(io, room);
  addTimer(room.code, () => endRound(io, room, "Max time reached."), targetMs + overrunMs);
}

function startReactionWait(io: GameServer, room: RoomRecord) {
  const now = Date.now();
  const waitMs = randomInteger(2000, 8000);
  const reactionWindowMs = 3000;

  room.phase = "running";
  room.countdownEndsAt = undefined;
  room.roundStartedAt = now;
  room.reactionSignalAt = now + waitMs;
  room.roundEndsAt = room.reactionSignalAt + reactionWindowMs;
  addEvent(room, "system", "WAIT... reaction signal is armed.");
  broadcastRoom(io, room);

  addTimer(
    room.code,
    () => {
      if (room.phase !== "running" || room.settings.mode !== "reaction-time") return;
      addEvent(room, "system", "TAP NOW!");
      broadcastRoom(io, room);
    },
    waitMs
  );
  addTimer(room.code, () => endRound(io, room, "Reaction window closed."), waitMs + reactionWindowMs);
}

function startFreezeRound(io: GameServer, room: RoomRecord) {
  const now = Date.now();
  const waitMs = randomInteger(2000, 10000);
  const releaseWindowMs = 2200;

  room.phase = "running";
  room.countdownEndsAt = undefined;
  room.roundStartedAt = now;
  room.reactionSignalAt = now + waitMs;
  room.roundEndsAt = room.reactionSignalAt + releaseWindowMs;
  room.freezeMovement = freezeMovements[randomInteger(0, freezeMovements.length - 1)];
  addEvent(room, "system", "Freeze object is live. Hold until STOP.");
  broadcastRoom(io, room);

  addTimer(
    room.code,
    () => {
      if (room.phase !== "running" || room.settings.mode !== "freeze-reaction") return;
      addEvent(room, "system", "STOP! Release now.");
      broadcastRoom(io, room);
    },
    waitMs
  );
  addTimer(room.code, () => endRound(io, room, "Freeze window closed."), waitMs + releaseWindowMs);
}

function handleReactionTap(
  io: GameServer,
  room: RoomRecord,
  player: PlayerRecord,
  callback?: (response: Ack<{ stoppedAtMs?: number; reactionTimeMs?: number; falseStart?: boolean }>) => void
) {
  if (!room.reactionSignalAt) {
    callback?.({ ok: false, error: "Reaction signal is not armed." });
    return;
  }

  const now = Date.now();
  if (now < room.reactionSignalAt) {
    player.falseStarted = true;
    addEvent(room, "stop", `${player.nickname} false started.`);
    broadcastRoom(io, room);
    callback?.({ ok: true, falseStart: true });
    if (everyoneActed(room)) {
      endRound(io, room, "Everyone responded.");
    }
    return;
  }

  const reactionTimeMs = Math.max(0, now - room.reactionSignalAt);
  player.reactionTimeMs = reactionTimeMs;
  addEvent(room, "stop", `${player.nickname} reacted in ${reactionTimeMs}ms.`);
  broadcastRoom(io, room);
  callback?.({ ok: true, reactionTimeMs });

  if (everyoneActed(room)) {
    endRound(io, room, "Everyone reacted.");
  }
}

function handleFreezeRelease(
  io: GameServer,
  room: RoomRecord,
  player: PlayerRecord,
  callback?: (response: Ack<{ stoppedAtMs?: number; reactionTimeMs?: number; falseStart?: boolean }>) => void
) {
  if (!room.reactionSignalAt) {
    callback?.({ ok: false, error: "Freeze signal is not armed." });
    return;
  }

  const now = Date.now();
  if (now < room.reactionSignalAt) {
    player.falseStarted = true;
    player.eliminated = true;
    addEvent(room, "stop", `${player.nickname} released before STOP.`);
    broadcastRoom(io, room);
    callback?.({ ok: true, falseStart: true });
    if (everyoneActed(room)) {
      endRound(io, room, "Everyone released.");
    }
    return;
  }

  const reactionTimeMs = Math.max(0, now - room.reactionSignalAt);
  player.reactionTimeMs = reactionTimeMs;
  addEvent(room, "stop", `${player.nickname} froze in ${reactionTimeMs}ms.`);
  broadcastRoom(io, room);
  callback?.({ ok: true, reactionTimeMs });

  if (everyoneActed(room)) {
    endRound(io, room, "Everyone released.");
  }
}

function endRound(io: GameServer, room: RoomRecord, reason: string) {
  if (room.settings.mode === "reaction-time") {
    endReactionRound(io, room, reason);
    return;
  }

  if (room.settings.mode === "freeze-reaction") {
    endFreezeRound(io, room, reason);
    return;
  }

  if (room.phase !== "running" || !room.roundStartedAt) return;

  clearRoomTimers(room.code);
  const targetMs = room.settings.targetSeconds * 1000;
  const participants = room.roundParticipantIds
    .map((sessionId) => room.players.get(sessionId))
    .filter((player): player is PlayerRecord => Boolean(player));

  const ranked = participants
    .filter((player) => typeof player.stoppedAtMs === "number")
    .sort((a, b) => {
      const aDiff = Math.abs((a.stoppedAtMs ?? 0) - targetMs);
      const bDiff = Math.abs((b.stoppedAtMs ?? 0) - targetMs);
      if (aDiff !== bDiff) return aDiff - bDiff;
      return (a.stoppedAtMs ?? 0) - (b.stoppedAtMs ?? 0);
    });

  const pointsByRank = [5, 3, 1];
  const resultMap = new Map<string, RoundResult>();

  ranked.forEach((player, index) => {
    const rank = index + 1;
    const points = pointsByRank[index] ?? 0;
    player.score += points;
    resultMap.set(player.sessionId, {
      sessionId: player.sessionId,
      nickname: player.nickname,
      stoppedAtMs: player.stoppedAtMs ?? null,
      differenceMs: Math.abs((player.stoppedAtMs ?? 0) - targetMs),
      reactionTimeMs: null,
      falseStart: false,
      eliminated: false,
      lateRelease: false,
      rank,
      points,
      penalty: 0,
      isWinner: rank === 1
    });
  });

  participants.forEach((player) => {
    if (resultMap.has(player.sessionId)) return;
    resultMap.set(player.sessionId, {
      sessionId: player.sessionId,
      nickname: player.nickname,
      stoppedAtMs: null,
      differenceMs: null,
      reactionTimeMs: null,
      falseStart: false,
      eliminated: false,
      lateRelease: false,
      rank: null,
      points: 0,
      penalty: 0,
      isWinner: false
    });
  });

  room.results = participants
    .map((player) => resultMap.get(player.sessionId))
    .filter((result): result is RoundResult => Boolean(result))
    .sort((a, b) => {
      if (a.rank === null && b.rank === null) return a.nickname.localeCompare(b.nickname);
      if (a.rank === null) return 1;
      if (b.rank === null) return -1;
      return a.rank - b.rank;
    });

  room.phase = "reveal";
  room.roundStartedAt = undefined;
  room.roundEndsAt = undefined;
  room.matchOver = room.currentRound >= room.settings.totalRounds;

  const winner = room.results.find((result) => result.isWinner);
  if (winner) {
    applyWinStreaks(room, winner.sessionId);
    addEvent(room, "score", `${winner.nickname} wins round ${room.currentRound} by ${formatMs(winner.differenceMs ?? 0)}. ${reason}`);
  } else {
    applyWinStreaks(room);
    addEvent(room, "score", `Round ${room.currentRound} ended with no stops. ${reason}`);
  }

  if (room.matchOver) {
    const leader = [...room.players.values()].sort((a, b) => b.score - a.score)[0];
    addEvent(room, "score", `${leader?.nickname ?? "Nobody"} tops the final scoreboard.`);
  }

  broadcastRoom(io, room);
}

function endReactionRound(io: GameServer, room: RoomRecord, reason: string) {
  if (room.phase !== "running") return;

  clearRoomTimers(room.code);
  const participants = room.roundParticipantIds
    .map((sessionId) => room.players.get(sessionId))
    .filter((player): player is PlayerRecord => Boolean(player));

  const ranked = participants
    .filter((player) => typeof player.reactionTimeMs === "number" && !player.falseStarted)
    .sort((a, b) => {
      const aReaction = a.reactionTimeMs ?? Number.POSITIVE_INFINITY;
      const bReaction = b.reactionTimeMs ?? Number.POSITIVE_INFINITY;
      if (aReaction !== bReaction) return aReaction - bReaction;
      return a.nickname.localeCompare(b.nickname);
    });

  const pointsByRank = [5, 3, 1];
  const resultMap = new Map<string, RoundResult>();

  ranked.forEach((player, index) => {
    const rank = index + 1;
    const points = pointsByRank[index] ?? 0;
    player.score += points;
    resultMap.set(player.sessionId, {
      sessionId: player.sessionId,
      nickname: player.nickname,
      stoppedAtMs: null,
      differenceMs: null,
      reactionTimeMs: player.reactionTimeMs ?? null,
      falseStart: false,
      eliminated: false,
      lateRelease: false,
      rank,
      points,
      penalty: 0,
      isWinner: rank === 1
    });
  });

  participants.forEach((player) => {
    if (resultMap.has(player.sessionId)) return;
    const penalty = player.falseStarted ? REACTION_FALSE_START_PENALTY : 0;
    player.score += penalty;
    resultMap.set(player.sessionId, {
      sessionId: player.sessionId,
      nickname: player.nickname,
      stoppedAtMs: null,
      differenceMs: null,
      reactionTimeMs: player.reactionTimeMs ?? null,
      falseStart: Boolean(player.falseStarted),
      eliminated: Boolean(player.falseStarted),
      lateRelease: false,
      rank: null,
      points: 0,
      penalty,
      isWinner: false
    });
  });

  room.results = participants
    .map((player) => resultMap.get(player.sessionId))
    .filter((result): result is RoundResult => Boolean(result))
    .sort((a, b) => {
      if (a.rank === null && b.rank === null) {
        if (a.falseStart !== b.falseStart) return a.falseStart ? -1 : 1;
        return a.nickname.localeCompare(b.nickname);
      }
      if (a.rank === null) return 1;
      if (b.rank === null) return -1;
      return a.rank - b.rank;
    });

  room.phase = "reveal";
  room.roundStartedAt = undefined;
  room.roundEndsAt = undefined;
  room.reactionSignalAt = undefined;
  room.matchOver = room.currentRound >= room.settings.totalRounds;

  const winner = room.results.find((result) => result.isWinner);
  if (winner?.reactionTimeMs !== null && typeof winner?.reactionTimeMs === "number") {
    applyWinStreaks(room, winner.sessionId);
    addEvent(room, "score", `${winner.nickname} wins round ${room.currentRound} in ${winner.reactionTimeMs}ms. ${reason}`);
  } else {
    applyWinStreaks(room);
    addEvent(room, "score", `Round ${room.currentRound} ended with no clean taps. ${reason}`);
  }

  if (room.matchOver) {
    const leader = [...room.players.values()].sort((a, b) => b.score - a.score)[0];
    addEvent(room, "score", `${leader?.nickname ?? "Nobody"} tops the final scoreboard.`);
  }

  broadcastRoom(io, room);
}

function endFreezeRound(io: GameServer, room: RoomRecord, reason: string) {
  if (room.phase !== "running") return;

  clearRoomTimers(room.code);
  const participants = room.roundParticipantIds
    .map((sessionId) => room.players.get(sessionId))
    .filter((player): player is PlayerRecord => Boolean(player));

  participants.forEach((player) => {
    if (!hasPlayerActed(player)) {
      player.lateRelease = true;
      player.eliminated = true;
    }
  });

  const ranked = participants
    .filter((player) => typeof player.reactionTimeMs === "number" && !player.falseStarted && !player.lateRelease)
    .sort((a, b) => {
      const aReaction = a.reactionTimeMs ?? Number.POSITIVE_INFINITY;
      const bReaction = b.reactionTimeMs ?? Number.POSITIVE_INFINITY;
      if (aReaction !== bReaction) return aReaction - bReaction;
      return a.nickname.localeCompare(b.nickname);
    });

  const slowestClean = ranked.length > 1 ? ranked[ranked.length - 1] : undefined;
  const pointsByRank = [5, 3, 1];
  const resultMap = new Map<string, RoundResult>();

  ranked.forEach((player, index) => {
    const rank = index + 1;
    const eliminated = player.sessionId === slowestClean?.sessionId;
    player.eliminated = eliminated;
    const points = eliminated ? 0 : pointsByRank[index] ?? 0;
    player.score += points;
    resultMap.set(player.sessionId, {
      sessionId: player.sessionId,
      nickname: player.nickname,
      stoppedAtMs: null,
      differenceMs: null,
      reactionTimeMs: player.reactionTimeMs ?? null,
      falseStart: false,
      eliminated,
      lateRelease: false,
      rank,
      points,
      penalty: 0,
      isWinner: rank === 1 && !eliminated
    });
  });

  participants.forEach((player) => {
    if (resultMap.has(player.sessionId)) return;
    const eliminated = Boolean(player.falseStarted || player.lateRelease || player.eliminated);
    const penalty = eliminated ? REACTION_FALSE_START_PENALTY : 0;
    player.score += penalty;
    resultMap.set(player.sessionId, {
      sessionId: player.sessionId,
      nickname: player.nickname,
      stoppedAtMs: null,
      differenceMs: null,
      reactionTimeMs: player.reactionTimeMs ?? null,
      falseStart: Boolean(player.falseStarted),
      eliminated,
      lateRelease: Boolean(player.lateRelease),
      rank: null,
      points: 0,
      penalty,
      isWinner: false
    });
  });

  room.results = participants
    .map((player) => resultMap.get(player.sessionId))
    .filter((result): result is RoundResult => Boolean(result))
    .sort((a, b) => {
      if (a.rank === null && b.rank === null) {
        if (a.falseStart !== b.falseStart) return a.falseStart ? -1 : 1;
        if (a.lateRelease !== b.lateRelease) return a.lateRelease ? -1 : 1;
        return a.nickname.localeCompare(b.nickname);
      }
      if (a.rank === null) return 1;
      if (b.rank === null) return -1;
      return a.rank - b.rank;
    });

  room.phase = "reveal";
  room.roundStartedAt = undefined;
  room.roundEndsAt = undefined;
  room.reactionSignalAt = undefined;
  room.matchOver = room.currentRound >= room.settings.totalRounds;

  const winner = room.results.find((result) => result.isWinner);
  if (winner?.reactionTimeMs !== null && typeof winner?.reactionTimeMs === "number") {
    applyWinStreaks(room, winner.sessionId);
    addEvent(room, "score", `${winner.nickname} survives round ${room.currentRound} in ${winner.reactionTimeMs}ms. ${reason}`);
  } else {
    applyWinStreaks(room);
    addEvent(room, "score", `Round ${room.currentRound} ended with no clean releases. ${reason}`);
  }

  if (room.matchOver) {
    const leader = [...room.players.values()].sort((a, b) => b.score - a.score)[0];
    addEvent(room, "score", `${leader?.nickname ?? "Nobody"} tops the final scoreboard.`);
  }

  broadcastRoom(io, room);
}

function resetToLobby(io: GameServer, room: RoomRecord) {
  clearRoomTimers(room.code);
  room.phase = "lobby";
  room.currentRound = 0;
  room.matchOver = false;
  room.countdownEndsAt = undefined;
  room.roundStartedAt = undefined;
  room.roundEndsAt = undefined;
  room.reactionSignalAt = undefined;
  room.freezeMovement = undefined;
  room.roundParticipantIds = [];
  room.results = [];
  room.players.forEach((player) => {
    player.score = 0;
    player.winStreak = 0;
    player.bestStreak = 0;
    resetRoundPlayerState(player);
  });
  addEvent(room, "host", "Host returned everyone to the lobby.");
  broadcastRoom(io, room);
}

function validateHostAction(context: ReturnType<typeof getSocketContext>): Ack {
  if (!context) {
    return { ok: false, error: "Join a room first." };
  }
  if (!context.player.isHost) {
    return { ok: false, error: "Only the host can do that." };
  }
  return { ok: true };
}

function resetRoundPlayerState(player: PlayerRecord) {
  player.stoppedAtMs = undefined;
  player.reactionTimeMs = undefined;
  player.falseStarted = false;
  player.eliminated = false;
  player.lateRelease = false;
}

function hasPlayerActed(player?: PlayerRecord) {
  return Boolean(
    player &&
      (typeof player.stoppedAtMs === "number" ||
        typeof player.reactionTimeMs === "number" ||
        player.falseStarted ||
        player.lateRelease ||
        player.eliminated)
  );
}

function everyoneActed(room: RoomRecord) {
  return room.roundParticipantIds.every((sessionId) => hasPlayerActed(room.players.get(sessionId)));
}

function applyWinStreaks(room: RoomRecord, winnerSessionId?: string) {
  room.roundParticipantIds.forEach((sessionId) => {
    const player = room.players.get(sessionId);
    if (!player) return;
    if (sessionId === winnerSessionId) {
      player.winStreak += 1;
      player.bestStreak = Math.max(player.bestStreak, player.winStreak);
      return;
    }
    player.winStreak = 0;
  });
}

function getRoundStartMessage(room: RoomRecord) {
  if (room.settings.mode === "reaction-time") {
    return `Round ${room.currentRound} is starting. Watch for green.`;
  }
  if (room.settings.mode === "freeze-reaction") {
    return `Round ${room.currentRound} is starting. Hold until STOP.`;
  }
  return `Round ${room.currentRound} is starting. Target: ${room.settings.targetSeconds}s.`;
}

function createPlayer(sessionId: string, nickname: string, isHost: boolean): PlayerRecord {
  return {
    sessionId,
    nickname,
    isHost,
    connected: true,
    score: 0,
    winStreak: 0,
    bestStreak: 0,
    lastSeenAt: Date.now()
  };
}

function attachSocketToPlayer(socket: GameSocket, room: RoomRecord, player: PlayerRecord) {
  leaveCurrentSocketRoom(socket);
  clearCleanup(room.code);
  socket.join(room.code);
  socket.data.code = room.code;
  socket.data.sessionId = player.sessionId;
  player.socketId = socket.id;
  player.connected = true;
  player.lastSeenAt = Date.now();
}

function leaveCurrentSocketRoom(socket: GameSocket) {
  if (!socket.data.code) return;
  socket.leave(socket.data.code);
}

function markPlayerDisconnected(
  io: GameServer,
  socket: GameSocket,
  room: RoomRecord,
  player: PlayerRecord,
  explicitLeave: boolean
) {
  if (player.socketId !== socket.id) return;

  socket.leave(room.code);
  socket.data.code = undefined;
  socket.data.sessionId = undefined;

  if (explicitLeave && room.phase === "lobby") {
    const wasHost = player.isHost;
    room.players.delete(player.sessionId);
    if (wasHost) {
      assignHost(room);
    }
    addEvent(room, "leave", `${player.nickname} left.`);

    if (room.players.size === 0) {
      clearRoomTimers(room.code);
      rooms.delete(room.code);
      return;
    }

    broadcastRoom(io, room);
    return;
  }

  player.socketId = undefined;
  player.connected = false;
  player.lastSeenAt = Date.now();

  if (explicitLeave && player.isHost) {
    player.isHost = false;
    assignHost(room);
  }

  addEvent(room, explicitLeave ? "leave" : "system", `${player.nickname} ${explicitLeave ? "left" : "disconnected"}.`);
  broadcastRoom(io, room);

  const anyConnected = [...room.players.values()].some((candidate) => candidate.connected);
  if (!anyConnected) {
    scheduleRoomCleanup(room.code);
  }
}

function assignHost(room: RoomRecord) {
  const nextHost = [...room.players.values()].find((candidate) => candidate.connected) ?? [...room.players.values()][0];
  room.players.forEach((candidate) => {
    candidate.isHost = false;
  });
  if (nextHost) {
    nextHost.isHost = true;
    room.hostSessionId = nextHost.sessionId;
    addEvent(room, "host", `${nextHost.nickname} is now host.`);
  }
}

function scheduleRoomCleanup(code: string) {
  clearCleanup(code);
  const timer = setTimeout(() => {
    const room = rooms.get(code);
    const anyConnected = room && [...room.players.values()].some((player) => player.connected);
    if (!anyConnected) {
      clearRoomTimers(code);
      rooms.delete(code);
    }
  }, 10 * 60 * 1000);
  roomCleanupTimers.set(code, timer);
}

function clearCleanup(code: string) {
  const timer = roomCleanupTimers.get(code);
  if (timer) {
    clearTimeout(timer);
    roomCleanupTimers.delete(code);
  }
}

function getSocketContext(socket: GameSocket) {
  const code = socket.data.code;
  const sessionId = socket.data.sessionId;
  if (!code || !sessionId) return null;
  const room = rooms.get(code);
  const player = room?.players.get(sessionId);
  if (!room || !player) return null;
  return { room, player };
}

function broadcastRoom(io: GameServer, room: RoomRecord) {
  io.to(room.code).emit("room:update", toRoomView(room));
}

function toRoomView(room: RoomRecord): RoomView {
  const serverNow = Date.now();
  const players: PlayerView[] = [...room.players.values()]
    .sort((a, b) => {
      if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
      return b.score - a.score || a.nickname.localeCompare(b.nickname);
    })
    .map((player) => ({
      sessionId: player.sessionId,
      nickname: player.nickname,
      connected: player.connected,
      isHost: player.isHost,
      score: player.score,
      winStreak: player.winStreak,
      bestStreak: player.bestStreak,
      stoppedThisRound: hasPlayerActed(player),
      reactionTimeMs: player.reactionTimeMs ?? null,
      falseStart: Boolean(player.falseStarted),
      eliminated: Boolean(player.eliminated),
      lateRelease: Boolean(player.lateRelease)
    }));

  const stoppedCount = room.roundParticipantIds.reduce((count, sessionId) => {
    const player = room.players.get(sessionId);
    return count + (hasPlayerActed(player) ? 1 : 0);
  }, 0);

  return {
    code: room.code,
    phase: room.phase,
    serverNow,
    hostSessionId: room.hostSessionId,
    settings: room.settings,
    currentRound: room.currentRound,
    matchOver: room.matchOver,
    countdownEndsAt: room.countdownEndsAt,
    reactionSignalAt:
      (room.settings.mode === "reaction-time" || room.settings.mode === "freeze-reaction") &&
      room.reactionSignalAt &&
      serverNow >= room.reactionSignalAt
        ? room.reactionSignalAt
        : undefined,
    freezeMovement: room.freezeMovement,
    stoppedCount,
    roundParticipantCount: room.roundParticipantIds.length,
    players,
    results: room.results,
    eventLog: [...room.eventLog].slice(-28).reverse()
  };
}

function addEvent(room: RoomRecord, kind: EventKind, message: string) {
  room.eventLog.push({
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    kind,
    message,
    createdAt: Date.now()
  });
  room.eventLog = room.eventLog.slice(-60);
}

function sanitizeSettings(settings: RoomSettings, currentPlayerCount: number): RoomSettings {
  return {
    mode: cleanMode(settings.mode),
    targetSeconds: clampInteger(settings.targetSeconds, 3, 600),
    totalRounds: clampInteger(settings.totalRounds, 1, 20),
    maxPlayers: clampInteger(settings.maxPlayers, Math.max(MIN_PLAYERS, currentPlayerCount), 20),
    timerVisibility: settings.timerVisibility === "visible-after-round" ? "visible-after-round" : "hidden"
  };
}

function cleanMode(mode: unknown): RoomSettings["mode"] {
  if (mode === "reaction-time" || mode === "freeze-reaction") return mode;
  return "guess-time";
}

function cleanNickname(input: string) {
  return String(input ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 20);
}

function cleanSessionId(input: string) {
  const cleaned = String(input ?? "").trim();
  if (cleaned.length >= 8 && cleaned.length <= 80) return cleaned;
  return crypto.randomUUID();
}

function cleanRoomCode(input: string) {
  return String(input ?? "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, ROOM_CODE_LENGTH);
}

function createRoomCode() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const code = Array.from({ length: ROOM_CODE_LENGTH }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
    if (!rooms.has(code)) return code;
  }
  throw new Error("Unable to allocate room code.");
}

function clampInteger(value: number, min: number, max: number) {
  const parsed = Number.parseInt(String(value), 10);
  if (Number.isNaN(parsed)) return min;
  return Math.max(min, Math.min(max, parsed));
}

function randomInteger(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function addTimer(code: string, callback: () => void, delay: number) {
  const timer = setTimeout(callback, delay);
  const timers = roomTimers.get(code) ?? [];
  timers.push(timer);
  roomTimers.set(code, timers);
}

function clearRoomTimers(code: string) {
  const timers = roomTimers.get(code) ?? [];
  timers.forEach((timer) => clearTimeout(timer));
  roomTimers.delete(code);
}

function formatMs(ms: number) {
  return `${(ms / 1000).toFixed(3)}s`;
}
