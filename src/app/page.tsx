"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import {
  Clipboard,
  Crown,
  LogOut,
  Play,
  QrCode,
  Radio,
  RotateCcw,
  Settings,
  Share2,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Zap
} from "lucide-react";
import { useGameSocket } from "../hooks/useGameSocket";
import type { FreezeMovement, GameEvent, GameMode, PlayerView, RoomSettings, RoomView, RoundResult } from "../lib/gameTypes";

export default function Home() {
  const game = useGameSocket();
  const sound = useSoundEngine();
  const [prefilledCode, setPrefilledCode] = useState("");

  useEffect(() => {
    const code = new URL(window.location.href).searchParams.get("room") ?? "";
    setPrefilledCode(code.toUpperCase());
  }, []);

  return (
    <main className="min-h-screen overflow-hidden px-4 py-4 text-slate-50 sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] w-full max-w-7xl flex-col">
        {!game.room ? (
          <HomeScreen
            connected={game.connected}
            error={game.error}
            pending={game.pending}
            prefilledCode={prefilledCode}
            savedNickname={game.nickname}
            onCreate={game.createRoom}
            onJoin={game.joinRoom}
          />
        ) : (
          <GameRoom
            connected={game.connected}
            error={game.error}
            room={game.room}
            sessionId={game.sessionId}
            sound={sound}
            onLeave={game.leaveRoom}
            onNextRound={game.nextRound}
            onReturnLobby={game.returnLobby}
            onStart={game.startMatch}
            onStop={game.stopTimer}
            onUpdateSettings={game.updateSettings}
          />
        )}
      </div>
    </main>
  );
}

function HomeScreen({
  connected,
  error,
  pending,
  prefilledCode,
  savedNickname,
  onCreate,
  onJoin
}: {
  connected: boolean;
  error: string;
  pending: boolean;
  prefilledCode: string;
  savedNickname: string;
  onCreate: (nickname: string, mode: GameMode) => void;
  onJoin: (code: string, nickname: string) => void;
}) {
  const [nickname, setNickname] = useState(savedNickname);
  const [code, setCode] = useState(prefilledCode);
  const [mode, setMode] = useState<GameMode>("guess-time");

  useEffect(() => {
    setNickname(savedNickname);
  }, [savedNickname]);

  useEffect(() => {
    setCode(prefilledCode);
  }, [prefilledCode]);

  const canAct = connected && nickname.trim().length > 0 && !pending;

  return (
    <section className="grid flex-1 items-center gap-6 py-8 lg:grid-cols-[1.05fr_0.95fr] lg:py-12">
      <div className="space-y-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-2 text-sm font-semibold text-cyan-100 shadow-cyan-glow">
          <Radio className="h-4 w-4" />
          Private real-time party challenge
        </div>
        <div className="space-y-5">
          <h1 className="max-w-3xl text-5xl font-black leading-[0.95] tracking-normal text-white sm:text-7xl lg:text-8xl">
            Guess The Time
          </h1>
          <p className="max-w-xl text-lg leading-8 text-slate-300 sm:text-xl">
            A three-mode party showdown for friends. Guess hidden timers, tap on green, or freeze on a brutal red STOP signal.
          </p>
        </div>
        <div className="grid max-w-2xl grid-cols-3 gap-3">
          <StatPill label="Modes" value="3" />
          <StatPill label="Players" value="2+" />
          <StatPill label="Timer" value="Hidden" />
        </div>
      </div>

      <div className="glass-panel rounded-[2rem] p-5 sm:p-7">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.22em] text-rose-200">Room Access</p>
            <h2 className="mt-1 text-2xl font-black text-white">Create or join</h2>
          </div>
          <ConnectionBadge connected={connected} />
        </div>

        <div className="space-y-4">
          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-slate-300">Nickname</span>
            <input
              className="w-full rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-4 text-lg font-bold text-white outline-none transition focus:border-cyan-300/60 focus:bg-white/[0.09]"
              maxLength={20}
              placeholder="Your party name"
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
            />
          </label>

          <ModePicker disabled={pending} label="New room mode" mode={mode} onChange={setMode} />

          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-slate-300">Room code</span>
            <input
              className="digital-readout w-full rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-4 text-center text-3xl font-black uppercase text-cyan-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-300/60 focus:bg-white/[0.09]"
              inputMode="text"
              maxLength={6}
              placeholder="ABC123"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase())}
            />
          </label>

          {error ? <Alert>{error}</Alert> : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-cyan-300 px-5 py-4 text-base font-black text-slate-950 shadow-cyan-glow transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-45"
              disabled={!canAct}
              onClick={() => onCreate(nickname.trim(), mode)}
            >
              <Sparkles className="h-5 w-5" />
              Create Room
            </button>
            <button
              className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-rose-500 px-5 py-4 text-base font-black text-white shadow-stop-glow transition hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-45"
              disabled={!canAct || code.length !== 6}
              onClick={() => onJoin(code, nickname.trim())}
            >
              <Zap className="h-5 w-5" />
              Join Room
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function GameRoom({
  connected,
  error,
  room,
  sessionId,
  sound,
  onLeave,
  onNextRound,
  onReturnLobby,
  onStart,
  onStop,
  onUpdateSettings
}: {
  connected: boolean;
  error: string;
  room: RoomView;
  sessionId: string;
  sound: SoundEngine;
  onLeave: () => void;
  onNextRound: () => void;
  onReturnLobby: () => void;
  onStart: () => void;
  onStop: (onSuccess?: () => void) => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
}) {
  const now = useSyncedNow(room.serverNow);
  const self = room.players.find((player) => player.sessionId === sessionId);
  const isHost = room.hostSessionId === sessionId;
  const inviteUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    const url = new URL(window.location.href);
    url.searchParams.set("room", room.code);
    return url.toString();
  }, [room.code]);

  return (
    <div className="flex flex-1 flex-col gap-4 py-2">
      <TopBar connected={connected} inviteUrl={inviteUrl} isHost={isHost} room={room} sound={sound} onLeave={onLeave} />

      {error ? <Alert>{error}</Alert> : null}

      <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="min-h-[560px] rounded-[2rem] border border-white/10 bg-slate-950/40 p-4 shadow-2xl shadow-black/30 sm:p-6">
          {room.phase === "lobby" ? (
            <LobbyView
              inviteUrl={inviteUrl}
              isHost={isHost}
              room={room}
              onStart={onStart}
              onUpdateSettings={onUpdateSettings}
            />
          ) : null}

          {room.phase === "countdown" ? <CountdownView now={now} room={room} sound={sound} /> : null}

          {room.phase === "running" && room.settings.mode === "guess-time" ? (
            <GuessRunningView room={room} self={self} onStop={() => onStop(sound.playStop)} />
          ) : null}

          {room.phase === "running" && room.settings.mode === "reaction-time" ? (
            <ReactionRunningView now={now} room={room} self={self} sound={sound} onStop={() => onStop(sound.playStop)} />
          ) : null}

          {room.phase === "running" && room.settings.mode === "freeze-reaction" ? (
            <FreezeReactionRunningView now={now} room={room} self={self} sound={sound} onRelease={() => onStop(sound.playStop)} />
          ) : null}

          {room.phase === "reveal" ? (
            <RevealView
              isHost={isHost}
              room={room}
              sessionId={sessionId}
              onNextRound={onNextRound}
              onReturnLobby={onReturnLobby}
            />
          ) : null}
        </section>

        <aside className="grid gap-4 lg:grid-rows-[auto_minmax(0,1fr)]">
          <Scoreboard players={room.players} />
          <EventLog events={room.eventLog} />
        </aside>
      </div>
    </div>
  );
}

function TopBar({
  connected,
  inviteUrl,
  isHost,
  room,
  sound,
  onLeave
}: {
  connected: boolean;
  inviteUrl: string;
  isHost: boolean;
  room: RoomView;
  sound: SoundEngine;
  onLeave: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copyInvite = async () => {
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const shareInvite = async () => {
    if (navigator.share) {
      await navigator.share({ title: "Guess The Time", text: `Join room ${room.code}`, url: inviteUrl });
      return;
    }
    await copyInvite();
  };

  return (
    <header className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-[1.5rem] px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-300 text-slate-950 shadow-cyan-glow">
          <Zap className="h-6 w-6" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-slate-400">Room</p>
            <p className="digital-readout text-2xl font-black tracking-normal text-cyan-100">{room.code}</p>
            {isHost ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-2 py-1 text-xs font-black text-slate-950">
                <Crown className="h-3 w-3" />
                Host
              </span>
            ) : null}
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            {modeLabel(room.settings.mode)} - Round {Math.max(room.currentRound, 1)} / {room.settings.totalRounds}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <ConnectionBadge connected={connected} />
        <IconButton label={sound.enabled ? "Mute sounds" : "Enable sounds"} onClick={sound.toggle}>
          {sound.enabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
        </IconButton>
        <IconButton label={copied ? "Copied" : "Copy invite"} onClick={copyInvite}>
          <Clipboard className="h-5 w-5" />
        </IconButton>
        <IconButton label="Share invite" onClick={shareInvite}>
          <Share2 className="h-5 w-5" />
        </IconButton>
        <IconButton label="Leave room" onClick={onLeave}>
          <LogOut className="h-5 w-5" />
        </IconButton>
      </div>
    </header>
  );
}

function LobbyView({
  inviteUrl,
  isHost,
  room,
  onStart,
  onUpdateSettings
}: {
  inviteUrl: string;
  isHost: boolean;
  room: RoomView;
  onStart: () => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
}) {
  const qrCode = useQrCode(inviteUrl);
  const connectedPlayers = room.players.filter((player) => player.connected).length;
  const canStart = isHost && connectedPlayers >= 2;

  return (
    <div className="grid h-full gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-h-[520px] flex-col justify-between gap-6">
        <div>
          <p className="mb-2 text-sm font-black uppercase tracking-[0.24em] text-rose-200">Lobby</p>
          <h2 className="text-4xl font-black tracking-normal text-white sm:text-5xl">Get everyone in.</h2>
          <p className="mt-3 max-w-2xl text-base leading-7 text-slate-300">
            {room.settings.mode === "freeze-reaction"
              ? "Free For All only. Hold steady, release on STOP, and avoid being the slowest clean freeze."
              : room.settings.mode === "reaction-time"
                ? "Free For All only. Wait for green, tap fast, and let the server rank every reaction."
                : "Free For All only. Everyone plays the same hidden timer and the server decides the closest stop."}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {room.players.map((player) => (
            <PlayerCard key={player.sessionId} player={player} />
          ))}
        </div>

        <div className="rounded-[1.5rem] border border-white/10 bg-white/[0.04] p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-[0.18em] text-slate-400">
            <QrCode className="h-4 w-4" />
            Invite
          </div>
          <div className="grid items-center gap-4 sm:grid-cols-[128px_minmax(0,1fr)]">
            <div className="flex h-32 w-32 items-center justify-center rounded-2xl bg-white p-2">
              {qrCode ? <img alt="Room QR code" className="h-full w-full" src={qrCode} /> : null}
            </div>
            <div className="min-w-0">
              <p className="truncate rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-sm font-semibold text-slate-300">
                {inviteUrl}
              </p>
              <p className="mt-2 text-sm text-slate-400">Friends can scan or open the link to join this room.</p>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <SettingsPanel
          disabled={!isHost}
          playerCount={room.players.length}
          settings={room.settings}
          onUpdate={onUpdateSettings}
        />

        <button
          className="flex min-h-16 w-full items-center justify-center gap-3 rounded-[1.5rem] bg-lime-300 px-5 py-4 text-lg font-black text-slate-950 shadow-lime-glow transition hover:bg-lime-200 disabled:cursor-not-allowed disabled:opacity-45"
          disabled={!canStart}
          onClick={onStart}
        >
          <Play className="h-6 w-6" />
          Start Match
        </button>
        {!isHost ? <p className="text-center text-sm text-slate-400">Waiting for the host to start.</p> : null}
        {isHost && connectedPlayers < 2 ? (
          <p className="text-center text-sm text-slate-400">Invite at least one more player.</p>
        ) : null}
      </div>
    </div>
  );
}

function ModePicker({
  disabled,
  label = "Game mode",
  mode,
  onChange
}: {
  disabled: boolean;
  label?: string;
  mode: GameMode;
  onChange: (mode: GameMode) => void;
}) {
  const modes: Array<{ value: GameMode; label: string; detail: string }> = [
    { value: "guess-time", label: "Guess The Time", detail: "Hidden target timer" },
    { value: "reaction-time", label: "Reaction Time", detail: "Random green signal" },
    { value: "freeze-reaction", label: "Freeze Reaction", detail: "Hold until STOP" }
  ];

  return (
    <div>
      <span className="mb-2 block text-sm font-semibold text-slate-300">{label}</span>
      <div className="grid gap-2 rounded-2xl bg-black/20 p-1 sm:grid-cols-3">
        {modes.map((option) => (
          <button
            key={option.value}
            className={cx(
              "min-h-16 rounded-xl px-3 py-2 text-left transition",
              mode === option.value ? "bg-cyan-300 text-slate-950 shadow-cyan-glow" : "text-slate-300 hover:bg-white/10",
              disabled && "cursor-not-allowed opacity-50"
            )}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            type="button"
          >
            <span className="block text-sm font-black">{option.label}</span>
            <span className={cx("mt-1 block text-xs font-semibold", mode === option.value ? "text-slate-800" : "text-slate-500")}>
              {option.detail}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function SettingsPanel({
  disabled,
  playerCount,
  settings,
  onUpdate
}: {
  disabled: boolean;
  playerCount: number;
  settings: RoomSettings;
  onUpdate: (settings: Partial<RoomSettings>) => void;
}) {
  return (
    <div className="rounded-[1.5rem] border border-white/10 bg-white/[0.05] p-4">
      <div className="mb-4 flex items-center gap-2">
        <Settings className="h-5 w-5 text-cyan-200" />
        <h3 className="text-lg font-black text-white">Round Settings</h3>
      </div>

      <div className="space-y-4">
        <ModePicker disabled={disabled} mode={settings.mode} onChange={(mode) => onUpdate({ mode })} />

        {settings.mode === "guess-time" ? (
          <NumberSetting
            disabled={disabled}
            label="Target seconds"
            max={600}
            min={3}
            value={settings.targetSeconds}
            onChange={(value) => onUpdate({ targetSeconds: value })}
          />
        ) : (
          <div
            className={cx(
              "rounded-2xl border px-4 py-3",
              settings.mode === "freeze-reaction"
                ? "border-rose-300/20 bg-rose-500/10"
                : "border-lime-300/20 bg-lime-300/10"
            )}
          >
            <p
              className={cx(
                "text-sm font-black uppercase tracking-[0.18em]",
                settings.mode === "freeze-reaction" ? "text-rose-200" : "text-lime-200"
              )}
            >
              Signal delay
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-200">
              {settings.mode === "freeze-reaction"
                ? "Random server STOP between 2 and 10 seconds. Release late and you can be eliminated."
                : "Random server signal between 2 and 8 seconds."}
            </p>
          </div>
        )}

        <NumberSetting
          disabled={disabled}
          label="Rounds"
          max={20}
          min={1}
          value={settings.totalRounds}
          onChange={(value) => onUpdate({ totalRounds: value })}
        />
        <NumberSetting
          disabled={disabled}
          label="Max players"
          max={20}
          min={Math.max(2, playerCount)}
          value={settings.maxPlayers}
          onChange={(value) => onUpdate({ maxPlayers: value })}
        />

        {settings.mode === "guess-time" ? (
          <div>
            <span className="mb-2 block text-sm font-semibold text-slate-300">Timer visibility</span>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-black/20 p-1">
              {[
                ["hidden", "Hidden live"],
                ["visible-after-round", "Reveal after"]
              ].map(([value, label]) => (
                <button
                  key={value}
                  className={cx(
                    "min-h-11 rounded-xl px-3 text-sm font-black transition",
                    settings.timerVisibility === value ? "bg-cyan-300 text-slate-950" : "text-slate-300 hover:bg-white/10",
                    disabled && "cursor-not-allowed opacity-50"
                  )}
                  disabled={disabled}
                  onClick={() => onUpdate({ timerVisibility: value as RoomSettings["timerVisibility"] })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function NumberSetting({
  disabled,
  label,
  max,
  min,
  value,
  onChange
}: {
  disabled: boolean;
  label: string;
  max: number;
  min: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-slate-300">{label}</span>
      <input
        className="w-full rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-lg font-black text-white outline-none transition focus:border-cyan-300/60 disabled:cursor-not-allowed disabled:opacity-50"
        disabled={disabled}
        max={max}
        min={min}
        type="number"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function CountdownView({ now, room, sound }: { now: number; room: RoomView; sound: SoundEngine }) {
  const remaining = Math.max(0, (room.countdownEndsAt ?? now) - now);
  const label = remaining < 520 ? "GO" : String(Math.min(3, Math.max(1, Math.ceil(remaining / 1000))));
  const lastLabelRef = useRef("");

  useEffect(() => {
    if (lastLabelRef.current === label) return;
    lastLabelRef.current = label;
    if (label === "GO") {
      sound.playGo();
    } else {
      sound.playCountdown();
    }
  }, [label, sound]);

  return (
    <div className="flex h-full min-h-[520px] flex-col items-center justify-center text-center">
      <p className="mb-4 text-sm font-black uppercase tracking-[0.26em] text-rose-200">Round {room.currentRound}</p>
      <div className="relative flex h-56 w-56 items-center justify-center overflow-hidden rounded-full border border-cyan-200/30 bg-cyan-300/10 shadow-cyan-glow scan-line sm:h-72 sm:w-72">
        <span className="digital-readout text-7xl font-black text-cyan-100 sm:text-9xl">{label}</span>
      </div>
      <p className="mt-8 max-w-sm text-lg font-semibold text-slate-300">
        {room.settings.mode === "freeze-reaction"
          ? "After GO, press and hold the pad. Release only when the red STOP signal hits."
          : room.settings.mode === "reaction-time"
            ? "After GO, wait for green. Tap too early and it counts as a false start."
            : `Target is ${room.settings.targetSeconds}s. Timer will disappear when GO hits.`}
      </p>
    </div>
  );
}

function GuessRunningView({
  room,
  self,
  onStop
}: {
  room: RoomView;
  self?: PlayerView;
  onStop: () => void;
}) {
  const stopped = Boolean(self?.stoppedThisRound);

  return (
    <div className="flex h-full min-h-[520px] flex-col items-center justify-between gap-8 py-4 text-center">
      <div>
        <p className="text-sm font-black uppercase tracking-[0.26em] text-lime-200">Hidden Timer Running</p>
        <h2 className="mt-2 text-3xl font-black text-white sm:text-5xl">Feel the seconds.</h2>
      </div>

      <div className="space-y-3">
        <div className="digital-readout rounded-[1.5rem] border border-cyan-200/20 bg-black/35 px-8 py-5 text-5xl font-black text-cyan-100 shadow-cyan-glow sm:text-7xl">
          --:--.---
        </div>
        <div className="flex flex-wrap justify-center gap-2 text-sm font-bold text-slate-300">
          <span className="rounded-full bg-white/10 px-3 py-2">Target {room.settings.targetSeconds}s</span>
          <span className="rounded-full bg-white/10 px-3 py-2">
            {room.stoppedCount}/{room.roundParticipantCount} stopped
          </span>
        </div>
      </div>

      <button
        className={cx(
          "flex h-52 w-52 items-center justify-center rounded-full border border-white/20 text-4xl font-black shadow-stop-glow transition active:scale-95 sm:h-64 sm:w-64 sm:text-5xl",
          stopped
            ? "bg-slate-800 text-slate-400"
            : "animate-pulse-stop bg-rose-500 text-white hover:bg-rose-400"
        )}
        disabled={stopped}
        onClick={onStop}
      >
        {stopped ? "LOCKED" : "STOP"}
      </button>
      <p className="max-w-md text-sm font-semibold text-slate-400">
        {stopped ? "Your server timestamp is locked in. Waiting for the reveal." : "One press only. The server records the time when your STOP arrives."}
      </p>
    </div>
  );
}

function ReactionRunningView({
  now,
  room,
  self,
  sound,
  onStop
}: {
  now: number;
  room: RoomView;
  self?: PlayerView;
  sound: SoundEngine;
  onStop: () => void;
}) {
  const signalAt = room.reactionSignalAt;
  const isGo = Boolean(signalAt && now >= signalAt);
  const stopped = Boolean(self?.stoppedThisRound);
  const lastGoRef = useRef(false);

  useEffect(() => {
    if (!isGo || lastGoRef.current) return;
    lastGoRef.current = true;
    sound.playGo();
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate?.(45);
    }
  }, [isGo, sound]);

  const buttonLabel = self?.falseStart
    ? "FALSE START"
    : typeof self?.reactionTimeMs === "number"
      ? `${self.reactionTimeMs}ms`
      : isGo
        ? "TAP NOW!"
        : "WAIT...";

  return (
    <div
      className={cx(
        "flex h-full min-h-[520px] flex-col items-center justify-between gap-8 rounded-[1.5rem] px-2 py-4 text-center transition-colors duration-300",
        isGo ? "bg-lime-300/10" : "bg-rose-500/8"
      )}
    >
      <div>
        <p className={cx("text-sm font-black uppercase tracking-[0.26em]", isGo ? "text-lime-200" : "text-rose-200")}>
          Reaction Time Mode
        </p>
        <h2 className="mt-2 text-4xl font-black text-white sm:text-6xl">{isGo ? "TAP NOW!" : "WAIT..."}</h2>
        <p className="mt-3 text-sm font-semibold text-slate-400">
          {isGo ? "Fastest clean tap wins the round." : "Red means hold. Early taps get a false start penalty."}
        </p>
      </div>

      <button
        className={cx(
          "flex h-56 w-56 items-center justify-center rounded-full border text-center text-3xl font-black leading-none transition duration-150 active:scale-95 sm:h-72 sm:w-72 sm:text-5xl",
          self?.falseStart
            ? "border-rose-200/40 bg-rose-950 text-rose-100"
            : stopped
              ? "border-white/10 bg-slate-800 text-slate-300"
              : isGo
                ? "animate-pulse-stop border-lime-100/50 bg-lime-300 text-slate-950 shadow-lime-glow"
                : "border-rose-200/30 bg-rose-500 text-white shadow-stop-glow hover:bg-rose-400"
        )}
        disabled={stopped}
        onClick={() => {
          if (typeof navigator !== "undefined" && "vibrate" in navigator) {
            navigator.vibrate?.(18);
          }
          onStop();
        }}
      >
        {buttonLabel}
      </button>

      <div className="grid w-full max-w-lg gap-2 sm:grid-cols-2">
        <div className="rounded-2xl bg-black/25 px-4 py-3">
          <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">Responses</p>
          <p className="digital-readout mt-1 text-2xl font-black text-cyan-100">
            {room.stoppedCount}/{room.roundParticipantCount}
          </p>
        </div>
        <div className="rounded-2xl bg-black/25 px-4 py-3">
          <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">Penalty</p>
          <p className="mt-1 text-2xl font-black text-rose-100">-1 false start</p>
        </div>
      </div>
    </div>
  );
}

function FreezeReactionRunningView({
  now,
  room,
  self,
  sound,
  onRelease
}: {
  now: number;
  room: RoomView;
  self?: PlayerView;
  sound: SoundEngine;
  onRelease: () => void;
}) {
  const signalAt = room.reactionSignalAt;
  const isStop = Boolean(signalAt && now >= signalAt);
  const acted = Boolean(self?.stoppedThisRound);
  const [holding, setHolding] = useState(false);
  const lastStopRef = useRef(false);
  const movement = room.freezeMovement ?? "bouncing-ball";

  useEffect(() => {
    if (!isStop || lastStopRef.current) return;
    lastStopRef.current = true;
    sound.playFreeze();
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate?.([70, 35, 70]);
    }
  }, [isStop, sound]);

  const release = useCallback(() => {
    if (acted || !holding) return;
    setHolding(false);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate?.(22);
    }
    onRelease();
  }, [acted, holding, onRelease]);

  const buttonLabel = self?.falseStart
    ? "FALSE START"
    : self?.lateRelease
      ? "TOO LATE"
      : typeof self?.reactionTimeMs === "number"
        ? `${self.reactionTimeMs}ms`
        : isStop
          ? holding
            ? "RELEASE!"
            : "STOP!"
          : holding
            ? "HOLDING"
            : "PRESS + HOLD";

  return (
    <div
      className={cx(
        "flex h-full min-h-[520px] flex-col items-center justify-between gap-5 rounded-[1.5rem] px-2 py-4 text-center transition-colors duration-200",
        isStop ? "animate-freeze-shake bg-rose-500/12" : "bg-cyan-300/5"
      )}
    >
      <div>
        <p className={cx("text-sm font-black uppercase tracking-[0.26em]", isStop ? "text-rose-200" : "text-cyan-200")}>
          Freeze Reaction
        </p>
        <h2 className="mt-2 text-4xl font-black text-white sm:text-6xl">{isStop ? "STOP!" : "KEEP HOLDING"}</h2>
        <p className="mt-3 text-sm font-semibold text-slate-400">
          {isStop ? "Release instantly. Slowest clean release loses." : "Press and hold before the signal. Early release is a false start."}
        </p>
      </div>

      <div
        className={cx(
          "relative h-52 w-full max-w-xl overflow-hidden rounded-[1.5rem] border bg-black/35 sm:h-64",
          isStop ? "border-rose-300/45 shadow-stop-glow" : "border-cyan-200/20 shadow-cyan-glow"
        )}
      >
        <div className="absolute inset-0 opacity-35 [background-image:linear-gradient(rgba(255,255,255,.08)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.08)_1px,transparent_1px)] [background-size:28px_28px]" />
        <FreezeObject movement={movement} stopped={isStop} />
        {isStop ? (
          <div className="absolute inset-0 flex items-center justify-center bg-rose-600/30">
            <span className="digital-readout text-6xl font-black text-white sm:text-8xl">STOP</span>
          </div>
        ) : null}
        <div className="absolute bottom-3 left-3 rounded-full bg-white/10 px-3 py-1 text-xs font-black uppercase tracking-[0.16em] text-slate-200">
          {movementLabel(movement)}
        </div>
      </div>

      <button
        className={cx(
          "flex h-44 w-44 touch-none select-none items-center justify-center rounded-full border text-center text-2xl font-black leading-none transition duration-150 active:scale-95 sm:h-56 sm:w-56 sm:text-4xl",
          self?.falseStart || self?.lateRelease || (self?.eliminated && typeof self?.reactionTimeMs !== "number")
            ? "border-rose-200/40 bg-rose-950 text-rose-100"
            : acted
              ? "border-white/10 bg-slate-800 text-slate-300"
              : isStop
                ? "animate-pulse-stop border-rose-100/50 bg-rose-500 text-white shadow-stop-glow"
                : holding
                  ? "border-cyan-100/45 bg-cyan-300 text-slate-950 shadow-cyan-glow"
                  : "border-white/15 bg-white/10 text-white hover:bg-white/15"
        )}
        disabled={acted}
        onPointerCancel={release}
        onPointerDown={(event) => {
          if (acted || isStop) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          setHolding(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse" && event.buttons === 1) release();
        }}
        onPointerUp={release}
      >
        {buttonLabel}
      </button>

      <div className="grid w-full max-w-xl gap-2 sm:grid-cols-3">
        <MiniMetric label="Responses" value={`${room.stoppedCount}/${room.roundParticipantCount}`} />
        <MiniMetric label="Signal" value={isStop ? "STOP" : "2-10s"} danger={isStop} />
        <MiniMetric label="Loss" value="Slowest" danger />
      </div>
    </div>
  );
}

function FreezeObject({ movement, stopped }: { movement: FreezeMovement; stopped: boolean }) {
  return (
    <div className="absolute inset-6">
      <div
        className={cx(
          "freeze-object absolute h-14 w-14 rounded-full border border-white/30 bg-cyan-300 shadow-cyan-glow",
          movementClass(movement),
          stopped && "freeze-object-stopped bg-rose-500 shadow-stop-glow"
        )}
      >
        <span className="absolute inset-3 rounded-full bg-white/60" />
      </div>
    </div>
  );
}

function MiniMetric({ danger = false, label, value }: { danger?: boolean; label: string; value: string }) {
  return (
    <div className={cx("rounded-2xl bg-black/25 px-4 py-3", danger ? "border border-rose-300/20" : "")}>
      <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">{label}</p>
      <p className={cx("digital-readout mt-1 text-2xl font-black", danger ? "text-rose-100" : "text-cyan-100")}>{value}</p>
    </div>
  );
}

function movementClass(movement: FreezeMovement) {
  const classes: Record<FreezeMovement, string> = {
    "bouncing-ball": "freeze-bounce",
    "rotating-cursor": "freeze-orbit",
    "moving-square": "freeze-square",
    "shrinking-circle": "freeze-shrink",
    "zig-zag": "freeze-zigzag"
  };
  return classes[movement];
}

function movementLabel(movement: FreezeMovement) {
  const labels: Record<FreezeMovement, string> = {
    "bouncing-ball": "Bouncing ball",
    "rotating-cursor": "Rotating cursor",
    "moving-square": "Moving square",
    "shrinking-circle": "Shrinking circle",
    "zig-zag": "Zig-zag"
  };
  return labels[movement];
}

function RevealView({
  isHost,
  room,
  sessionId,
  onNextRound,
  onReturnLobby
}: {
  isHost: boolean;
  room: RoomView;
  sessionId: string;
  onNextRound: () => void;
  onReturnLobby: () => void;
}) {
  const winner = room.results.find((result) => result.isWinner);
  const selfResult = room.results.find((result) => result.sessionId === sessionId);
  const revealKey = `${room.code}-${room.currentRound}-${room.results.map((result) => result.sessionId + result.rank).join("|")}`;
  const firedRef = useRef("");
  const isReactionMode = room.settings.mode === "reaction-time";
  const isFreezeMode = room.settings.mode === "freeze-reaction";

  useEffect(() => {
    if (!winner || firedRef.current === revealKey) return;
    firedRef.current = revealKey;
    import("canvas-confetti").then(({ default: confetti }) => {
      confetti({
        particleCount: 120,
        spread: 82,
        origin: { y: 0.64 },
        colors: ["#22d3ee", "#f43f5e", "#a3e635", "#fbbf24", "#ffffff"]
      });
    });
  }, [revealKey, winner]);

  return (
    <div className="flex min-h-[520px] flex-col gap-5">
      <div className="rounded-[1.75rem] border border-white/10 bg-white/[0.05] p-5 text-center">
        <p className="text-sm font-black uppercase tracking-[0.26em] text-amber-200">
          {room.matchOver ? "Final Reveal" : `Round ${room.currentRound} Reveal`}
        </p>
        <h2 className="mt-2 text-4xl font-black text-white sm:text-6xl">
          {winner ? `${winner.nickname} wins` : isFreezeMode ? "No clean releases" : isReactionMode ? "No clean taps" : "No stops locked"}
        </h2>
        {isFreezeMode ? (
          <p className="mt-3 text-lg font-semibold text-slate-300">
            Fastest safe release survives
            {selfResult?.falseStart
              ? " - You false started"
              : selfResult?.lateRelease
                ? " - You held too long"
                : selfResult?.rank
                  ? ` - You placed #${selfResult.rank}`
                  : ""}
          </p>
        ) : null}
        <p className={cx("mt-3 text-lg font-semibold text-slate-300", isFreezeMode && "hidden")}>
          {isReactionMode ? (
            <>
              Fastest clean reaction wins
              {selfResult?.falseStart ? " - You false started" : selfResult?.rank ? ` - You placed #${selfResult.rank}` : ""}
            </>
          ) : (
            <>
              Target: <span className="digital-readout text-cyan-100">{formatSeconds(room.settings.targetSeconds * 1000)}</span>
              {selfResult?.rank ? ` - You placed #${selfResult.rank}` : ""}
            </>
          )}
        </p>
      </div>

      {isFreezeMode ? <FreezeReplay results={room.results} /> : null}

      <div className="grid gap-3">
        {room.results.map((result) => (
          <ResultRow key={result.sessionId} mode={room.settings.mode} result={result} />
        ))}
      </div>

      {isHost ? (
        <div className="mt-auto grid gap-3 sm:grid-cols-2">
          {!room.matchOver ? (
            <button
              className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-cyan-300 px-5 py-4 text-base font-black text-slate-950 shadow-cyan-glow transition hover:bg-cyan-200"
              onClick={onNextRound}
            >
              <Play className="h-5 w-5" />
              Next Round
            </button>
          ) : null}
          <button
            className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-white/10 px-5 py-4 text-base font-black text-white transition hover:bg-white/15"
            onClick={onReturnLobby}
          >
            <RotateCcw className="h-5 w-5" />
            {room.matchOver ? "New Match" : "Back To Lobby"}
          </button>
        </div>
      ) : (
        <p className="mt-auto text-center text-sm text-slate-400">
          {room.matchOver ? "Waiting for host to start a new match." : "Waiting for host to start the next round."}
        </p>
      )}
    </div>
  );
}

function FreezeReplay({ results }: { results: RoundResult[] }) {
  const cleanResults = results.filter((result) => typeof result.reactionTimeMs === "number");
  const maxTime = Math.max(1, ...cleanResults.map((result) => result.reactionTimeMs ?? 0));

  return (
    <div className="rounded-[1.5rem] border border-rose-300/20 bg-rose-500/10 p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs font-black uppercase tracking-[0.18em] text-rose-100">Slow-motion replay</p>
        <p className="text-xs font-bold text-slate-400">Signal to release</p>
      </div>
      <div className="relative h-20 rounded-2xl bg-black/30">
        <div className="absolute left-4 right-4 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/15" />
        <div className="absolute left-4 top-4 bottom-4 w-1 rounded-full bg-rose-400 shadow-stop-glow" />
        {cleanResults.map((result, index) => {
          const position = Math.min(96, Math.max(6, ((result.reactionTimeMs ?? 0) / maxTime) * 88 + 6));
          return (
            <div
              key={result.sessionId}
              className="absolute top-1/2 flex -translate-y-1/2 -translate-x-1/2 flex-col items-center gap-1 animate-pop-in"
              style={{ left: `${position}%`, animationDelay: `${index * 80}ms` }}
            >
              <span
                className={cx(
                  "h-4 w-4 rounded-full border border-white/30",
                  result.eliminated ? "bg-rose-500 shadow-stop-glow" : result.isWinner ? "bg-amber-300" : "bg-cyan-300"
                )}
              />
              <span className="max-w-20 truncate text-xs font-black text-white">{result.nickname}</span>
            </div>
          );
        })}
        {results.some((result) => result.falseStart || result.lateRelease) ? (
          <p className="absolute bottom-2 left-4 text-xs font-semibold text-rose-100">False starts and missed releases are eliminated.</p>
        ) : null}
      </div>
    </div>
  );
}

function ResultRow({ mode, result }: { mode: GameMode; result: RoundResult }) {
  const isReactionResult = mode === "reaction-time";
  const isFreezeResult = mode === "freeze-reaction";
  const isBadResult = result.falseStart || result.lateRelease || (isFreezeResult && result.eliminated);
  const detail = isFreezeResult
    ? result.falseStart
      ? "FALSE START"
      : result.lateRelease
        ? "Held too long"
        : result.reactionTimeMs === null
          ? "No release"
          : result.eliminated
            ? `${result.reactionTimeMs}ms - slowest`
            : `${result.reactionTimeMs}ms release`
    : isReactionResult
      ? result.falseStart
        ? "FALSE START"
        : result.reactionTimeMs === null
          ? "No tap"
          : `${result.reactionTimeMs}ms reaction`
      : result.stoppedAtMs === null
        ? "No stop"
        : `${formatSeconds(result.stoppedAtMs)} stop`;
  const metric = isFreezeResult
    ? isBadResult
      ? "ELIM"
      : result.reactionTimeMs === null
        ? "--"
        : `${result.reactionTimeMs}ms`
    : isReactionResult
      ? result.falseStart
        ? "Penalty"
        : result.reactionTimeMs === null
          ? "--"
          : `${result.reactionTimeMs}ms`
      : result.differenceMs === null
        ? "--"
        : formatSeconds(result.differenceMs);
  const pointTotal = result.points + result.penalty;

  return (
    <div
      className={cx(
        "grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 rounded-[1.25rem] border p-3",
        isBadResult
          ? "border-rose-300/35 bg-rose-500/10"
          : result.isWinner
            ? "border-amber-200/40 bg-amber-200/12"
            : "border-white/10 bg-white/[0.04]"
      )}
    >
      <div
        className={cx(
          "flex h-11 w-11 items-center justify-center rounded-2xl text-lg font-black",
          result.rank === 1 ? "bg-amber-300 text-slate-950" : "bg-white/10 text-slate-200"
        )}
      >
        {result.rank ?? "-"}
      </div>
      <div className="min-w-0">
        <p className="truncate text-base font-black text-white">{result.nickname}</p>
        <p className={cx("text-sm font-semibold", isBadResult ? "text-rose-100" : "text-slate-400")}>{detail}</p>
      </div>
      <div className="text-right">
        <p className={cx("digital-readout text-lg font-black", isBadResult ? "text-rose-100" : "text-cyan-100")}>
          {metric}
        </p>
        <p className={cx("text-sm font-black", pointTotal < 0 ? "text-rose-200" : "text-lime-200")}>
          {pointTotal > 0 ? `+${pointTotal}` : pointTotal}
        </p>
      </div>
    </div>
  );
}

function Scoreboard({ players }: { players: PlayerView[] }) {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname));

  return (
    <section className="rounded-[1.5rem] border border-white/10 bg-white/[0.05] p-4">
      <div className="mb-4 flex items-center gap-2">
        <Trophy className="h-5 w-5 text-amber-200" />
        <h3 className="text-lg font-black text-white">Scoreboard</h3>
      </div>
      <div className="space-y-2">
        {sorted.map((player, index) => (
          <div key={player.sessionId} className="grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-black/20 px-3 py-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-sm font-black text-slate-200">
              {index + 1}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-black text-white">
                {player.nickname} {player.isHost ? <span className="text-amber-200">Host</span> : null}
              </p>
              <p
                className={cx(
                  "text-xs font-semibold",
                  player.falseStart || player.lateRelease || player.eliminated
                    ? "text-rose-200"
                    : player.connected
                      ? "text-lime-200"
                      : "text-slate-500"
                )}
              >
                {player.falseStart
                  ? "false start"
                  : player.lateRelease
                    ? "held too long"
                    : player.eliminated
                      ? "eliminated"
                      : typeof player.reactionTimeMs === "number"
                        ? `${player.reactionTimeMs}ms`
                        : player.winStreak > 0
                          ? `streak x${player.winStreak}`
                          : player.connected
                            ? "online"
                            : "reconnecting"}
              </p>
            </div>
            <p className="digital-readout text-xl font-black text-cyan-100">{player.score}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function EventLog({ events }: { events: GameEvent[] }) {
  return (
    <section className="min-h-[260px] rounded-[1.5rem] border border-white/10 bg-white/[0.05] p-4">
      <div className="mb-4 flex items-center gap-2">
        <Radio className="h-5 w-5 text-rose-200" />
        <h3 className="text-lg font-black text-white">Event Log</h3>
      </div>
      <div className="no-scrollbar max-h-[430px] space-y-2 overflow-y-auto pr-1">
        {events.length === 0 ? <p className="text-sm text-slate-400">Room events will appear here.</p> : null}
        {events.map((event) => (
          <div key={event.id} className="rounded-2xl bg-black/20 px-3 py-3">
            <p className="text-sm font-semibold text-slate-200">{event.message}</p>
            <p className="mt-1 text-xs font-bold uppercase tracking-[0.14em] text-slate-500">{event.kind}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function PlayerCard({ player }: { player: PlayerView }) {
  return (
    <div className="rounded-[1.25rem] border border-white/10 bg-white/[0.05] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-lg font-black text-white">
          {player.nickname.slice(0, 1).toUpperCase()}
        </div>
        {player.isHost ? <Crown className="h-5 w-5 text-amber-200" /> : null}
      </div>
      <p className="truncate text-base font-black text-white">{player.nickname}</p>
      <p className={cx("mt-1 text-sm font-semibold", player.connected ? "text-lime-200" : "text-slate-500")}>
        {player.connected ? "Ready" : "Disconnected"}
      </p>
    </div>
  );
}

function StatPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">{label}</p>
      <p className="mt-1 text-base font-black text-white">{value}</p>
    </div>
  );
}

function ConnectionBadge({ connected }: { connected: boolean }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-black",
        connected ? "bg-lime-300/15 text-lime-200" : "bg-rose-500/15 text-rose-200"
      )}
    >
      {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
      {connected ? "Live" : "Offline"}
    </span>
  );
}

function Alert({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-rose-300/30 bg-rose-500/12 px-4 py-3 text-sm font-bold text-rose-100">
      {children}
    </div>
  );
}

function IconButton({ children, label, onClick }: { children: ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      aria-label={label}
      className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-slate-100 transition hover:border-white/20 hover:bg-white/[0.1]"
      title={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function useQrCode(value: string) {
  const [dataUrl, setDataUrl] = useState("");

  useEffect(() => {
    let active = true;
    if (!value) {
      setDataUrl("");
      return;
    }
    QRCode.toDataURL(value, {
      margin: 1,
      width: 240,
      color: {
        dark: "#06070f",
        light: "#ffffff"
      }
    }).then((next) => {
      if (active) setDataUrl(next);
    });

    return () => {
      active = false;
    };
  }, [value]);

  return dataUrl;
}

function useSyncedNow(serverNow: number) {
  const offsetRef = useRef(0);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    offsetRef.current = serverNow - Date.now();
  }, [serverNow]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now() + offsetRef.current);
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  return now;
}

type SoundEngine = ReturnType<typeof useSoundEngine>;

function useSoundEngine() {
  const [enabled, setEnabled] = useState(false);
  const contextRef = useRef<AudioContext | null>(null);

  const ensureContext = useCallback(async () => {
    if (typeof window === "undefined") return null;
    const AudioContextConstructor =
      window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) return null;
    if (!contextRef.current) {
      contextRef.current = new AudioContextConstructor();
    }
    if (contextRef.current.state === "suspended") {
      await contextRef.current.resume();
    }
    return contextRef.current;
  }, []);

  const playTone = useCallback(
    async (frequency: number, duration = 0.1, type: OscillatorType = "sine") => {
      if (!enabled) return;
      const context = await ensureContext();
      if (!context) return;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      oscillator.type = type;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, context.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + duration + 0.02);
    },
    [enabled, ensureContext]
  );

  const toggle = useCallback(async () => {
    if (!enabled) {
      await ensureContext();
      setEnabled(true);
      return;
    }
    setEnabled(false);
  }, [enabled, ensureContext]);

  return useMemo(
    () => ({
      enabled,
      toggle,
      playCountdown: () => playTone(660, 0.08, "square"),
      playFreeze: () => playTone(120, 0.24, "sawtooth"),
      playGo: () => playTone(980, 0.16, "sawtooth"),
      playStop: () => playTone(220, 0.18, "triangle")
    }),
    [enabled, playTone, toggle]
  );
}

function formatSeconds(ms: number) {
  return `${(ms / 1000).toFixed(3)}s`;
}

function modeLabel(mode: GameMode) {
  if (mode === "reaction-time") return "Reaction Time";
  if (mode === "freeze-reaction") return "Freeze Reaction";
  return "Guess The Time";
}

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}
