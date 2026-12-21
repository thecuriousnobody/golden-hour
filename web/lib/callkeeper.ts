/**
 * JS side of the Android foreground service (CallKeeperPlugin.java).
 * No-ops on web/iOS. Keeps a call alive while the screen is locked.
 */
import { registerPlugin } from "@capacitor/core";
import { useEffect, useRef } from "react";
import { isNative } from "@/lib/platform";

interface CallKeeperPlugin {
  start(): Promise<void>;
  stop(): Promise<void>;
  status(): Promise<{ active: boolean }>;
}

const CallKeeper = registerPlugin<CallKeeperPlugin>("CallKeeper");

/** Max time we keep the service up with no new activity (matches 30-min wake-lock cap). */
const IDLE_MS = 10 * 60 * 1000;

/**
 * Hold the call service while `inCall` is true and until IDLE_MS after the last
 * `activityKey` change; stops itself afterwards. Safe to call on every render.
 */
export function useCallKeeper(inCall: boolean, activityKey: unknown) {
  const running = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isNative()) return;
    const stop = () => {
      if (!running.current) return;
      running.current = false;
      CallKeeper.stop().catch(() => {});
    };
    if (!inCall) {
      stop();
      return;
    }
    if (!running.current) {
      running.current = true;
      CallKeeper.start().catch(() => {
        running.current = false;
      });
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(stop, IDLE_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [inCall, activityKey]);

  useEffect(
    () => () => {
      if (running.current) CallKeeper.stop().catch(() => {});
    },
    []
  );
}
