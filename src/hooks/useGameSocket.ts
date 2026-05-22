"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type {
  Ack,
  ClientToServerEvents,
  GameMode,
  RoomAck,
  RoomSettings,
  RoomView,
  ServerToClientEvents,
  UpdateSettingsPayload
} from "../lib/gameTypes";

type GameClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SESSION_KEY = "guess-time-session-id";
const ROOM_KEY = "guess-time-room-code";
const NICKNAME_KEY = "guess-time-nickname";

export function useGameSocket() {
  const socketRef = useRef<GameClientSocket | null>(null);
  const attemptedResumeRef = useRef(false);
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomView | null>(null);
  const [sessionId, setSessionId] = useState("");
  const [nickname, setNickname] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setSessionId(getOrCreateSessionId());
    setNickname(window.localStorage.getItem(NICKNAME_KEY) ?? "");

    const socket: GameClientSocket = io({
      autoConnect: false,
      transports: ["websocket", "polling"]
    });

    socketRef.current = socket;

    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.on("room:update", (nextRoom) => {
      setRoom(nextRoom);
      window.localStorage.setItem(ROOM_KEY, nextRoom.code);
    });
    socket.on("room:error", setError);
    socket.connect();

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  const rememberRoom = useCallback((response: RoomAck, nextNickname?: string) => {
    if (!response.ok) return;
    window.localStorage.setItem(SESSION_KEY, response.sessionId);
    window.localStorage.setItem(ROOM_KEY, response.room.code);
    if (nextNickname) window.localStorage.setItem(NICKNAME_KEY, nextNickname);
    setSessionId(response.sessionId);
    setRoom(response.room);
    if (nextNickname) setNickname(nextNickname);
    const url = new URL(window.location.href);
    url.searchParams.set("room", response.room.code);
    window.history.replaceState(null, "", url.toString());
  }, []);

  const createRoom = useCallback(
    async (nextNickname: string, mode: GameMode) => {
      const socket = socketRef.current;
      if (!socket) return;
      setPending(true);
      setError("");
      const activeSessionId = getOrCreateSessionId();
      socket.emit("room:create", { nickname: nextNickname, sessionId: activeSessionId, mode }, (response) => {
        setPending(false);
        if (!response.ok) {
          setError(response.error);
          return;
        }
        rememberRoom(response, nextNickname);
      });
    },
    [rememberRoom]
  );

  const joinRoom = useCallback(
    async (code: string, nextNickname: string) => {
      const socket = socketRef.current;
      if (!socket) return;
      setPending(true);
      setError("");
      const activeSessionId = getOrCreateSessionId();
      socket.emit("room:join", { code, nickname: nextNickname, sessionId: activeSessionId }, (response) => {
        setPending(false);
        if (!response.ok) {
          setError(response.error);
          return;
        }
        rememberRoom(response, nextNickname);
      });
    },
    [rememberRoom]
  );

  const resumeRoom = useCallback(
    (code: string) => {
      const socket = socketRef.current;
      if (!socket) return;
      setError("");
      const activeSessionId = getOrCreateSessionId();
      socket.emit("room:resume", { code, sessionId: activeSessionId }, (response) => {
        if (!response.ok) {
          window.localStorage.removeItem(ROOM_KEY);
          return;
        }
        rememberRoom(response);
      });
    },
    [rememberRoom]
  );

  useEffect(() => {
    if (!connected || attemptedResumeRef.current) return;
    attemptedResumeRef.current = true;
    const savedCode = window.localStorage.getItem(ROOM_KEY);
    const queryCode = new URL(window.location.href).searchParams.get("room");
    if (savedCode && (!queryCode || savedCode.toUpperCase() === queryCode.toUpperCase())) {
      resumeRoom(savedCode);
    }
  }, [connected, resumeRoom]);

  const updateSettings = useCallback((settings: UpdateSettingsPayload) => {
    const socket = socketRef.current;
    if (!socket) return;
    socket.emit("host:updateSettings", settings, (response) => {
      if (!response.ok) setError(response.error);
    });
  }, []);

  const startMatch = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    setError("");
    socket.emit("host:startMatch", (response) => {
      if (!response.ok) setError(response.error);
    });
  }, []);

  const nextRound = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    setError("");
    socket.emit("host:nextRound", (response) => {
      if (!response.ok) setError(response.error);
    });
  }, []);

  const returnLobby = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    setError("");
    socket.emit("host:returnLobby", (response) => {
      if (!response.ok) setError(response.error);
    });
  }, []);

  const stopTimer = useCallback((onSuccess?: () => void) => {
    const socket = socketRef.current;
    if (!socket) return;
    setError("");
    socket.emit("player:stop", (response?: Ack<{ stoppedAtMs?: number; reactionTimeMs?: number; falseStart?: boolean }>) => {
      if (!response) return;
      if (!response.ok) {
        setError(response.error);
        return;
      }
      onSuccess?.();
    });
  }, []);

  const leaveRoom = useCallback(() => {
    socketRef.current?.emit("room:leave");
    window.localStorage.removeItem(ROOM_KEY);
    setRoom(null);
    setError("");
    const url = new URL(window.location.href);
    url.searchParams.delete("room");
    window.history.replaceState(null, "", url.toString());
  }, []);

  return {
    connected,
    room,
    sessionId,
    nickname,
    pending,
    error,
    setError,
    createRoom,
    joinRoom,
    resumeRoom,
    updateSettings: (settings: Partial<RoomSettings>) => updateSettings(settings),
    startMatch,
    nextRound,
    returnLobby,
    stopTimer,
    leaveRoom
  };
}

function getOrCreateSessionId() {
  const existing = window.localStorage.getItem(SESSION_KEY);
  if (existing) return existing;
  const created =
    typeof window.crypto?.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  window.localStorage.setItem(SESSION_KEY, created);
  return created;
}
