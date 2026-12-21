import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import { GameKind, GameLevel, GameMode, GameRecord } from "@/types/game";

const GAME_RECORDS_KEY = "game_records";

type Records = Record<string, GameRecord>;

export const gameRecordKey = (kind: GameKind, mode: GameMode, level: GameLevel) =>
  `${kind}:${mode}:${level}`;

/** Best round score and streak per game, mode and level, kept on the device. */
export function useGameRecords() {
  const [records, setRecords] = useState<Records>({});

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(GAME_RECORDS_KEY)
      .then((json) => {
        if (!cancelled && json) setRecords(JSON.parse(json));
      })
      .catch((error) => console.error("Failed to load game records:", error));
    return () => {
      cancelled = true;
    };
  }, []);

  /** Saves a finished round; says whether it beat the best score. */
  const saveRound = useCallback(
    (key: string, score: number, bestStreak: number): { isNewBest: boolean; previous?: GameRecord } => {
      const previous = records[key];
      const next: GameRecord = {
        bestScore: Math.max(previous?.bestScore ?? 0, score),
        bestStreak: Math.max(previous?.bestStreak ?? 0, bestStreak),
        plays: (previous?.plays ?? 0) + 1,
      };
      const updated = { ...records, [key]: next };
      setRecords(updated);
      AsyncStorage.setItem(GAME_RECORDS_KEY, JSON.stringify(updated)).catch((error) =>
        console.error("Failed to save game records:", error)
      );
      return { isNewBest: score > 0 && score > (previous?.bestScore ?? 0), previous };
    },
    [records]
  );

  return { records, saveRound };
}
