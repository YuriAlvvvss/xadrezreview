import { useCallback, useState } from 'react';
import {
  DEFAULT_BOARD_THEME,
  isValidBoardTheme,
  type BoardThemeId,
} from '../config/boardThemes';
import type { ImportPlatform } from '../services/gameImportService';

const BOARD_THEME_KEY = 'xadrezreview:board-theme:v1';
const RECENT_USERNAMES_KEY = 'xadrezreview:recent-usernames:v1';
const SOUND_ENABLED_KEY = 'xadrezreview:sound-enabled:v1';
const MAX_RECENT_USERNAMES = 3;

export type RecentUsernamesMap = Record<ImportPlatform, string[]>;

const EMPTY_RECENT_USERNAMES: RecentUsernamesMap = {
  chesscom: [],
  lichess: [],
};

function sanitizeUsernameList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const normalized = trimmed.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(trimmed);
    if (result.length >= MAX_RECENT_USERNAMES) break;
  }

  return result;
}

function readBoardTheme(): BoardThemeId {
  try {
    const stored = window.localStorage.getItem(BOARD_THEME_KEY);
    return isValidBoardTheme(stored) ? stored : DEFAULT_BOARD_THEME;
  } catch {
    return DEFAULT_BOARD_THEME;
  }
}

function writeBoardTheme(theme: BoardThemeId): void {
  try {
    window.localStorage.setItem(BOARD_THEME_KEY, theme);
  } catch {
    // Ignora se localStorage estiver indisponível ou cheio
  }
}

function readSoundEnabled(): boolean {
  try {
    return window.localStorage.getItem(SOUND_ENABLED_KEY) !== 'false';
  } catch {
    return true;
  }
}

function writeSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignora se localStorage estiver indisponível ou cheio
  }
}

function readRecentUsernames(): RecentUsernamesMap {
  try {
    const raw = window.localStorage.getItem(RECENT_USERNAMES_KEY);
    if (!raw) return EMPTY_RECENT_USERNAMES;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return EMPTY_RECENT_USERNAMES;
    const record = parsed as Record<string, unknown>;
    return {
      chesscom: sanitizeUsernameList(record.chesscom),
      lichess: sanitizeUsernameList(record.lichess),
    };
  } catch {
    return EMPTY_RECENT_USERNAMES;
  }
}

function writeRecentUsernames(map: RecentUsernamesMap): void {
  try {
    window.localStorage.setItem(RECENT_USERNAMES_KEY, JSON.stringify(map));
  } catch {
    // Ignora se localStorage estiver indisponível ou cheio
  }
}

export interface UseUserPreferencesResult {
  boardTheme: BoardThemeId;
  setBoardTheme: (theme: BoardThemeId) => void;
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  recentUsernames: RecentUsernamesMap;
  addRecentUsername: (platform: ImportPlatform, username: string) => void;
  removeRecentUsername: (platform: ImportPlatform, username: string) => void;
}

export function useUserPreferences(): UseUserPreferencesResult {
  const [boardTheme, setBoardThemeState] = useState<BoardThemeId>(() => readBoardTheme());
  const [recentUsernames, setRecentUsernames] = useState<RecentUsernamesMap>(() =>
    readRecentUsernames(),
  );

  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => readSoundEnabled());

  const setBoardTheme = useCallback((nextTheme: BoardThemeId) => {
    setBoardThemeState(nextTheme);
    writeBoardTheme(nextTheme);
  }, []);

  const setSoundEnabled = useCallback((enabled: boolean) => {
    setSoundEnabledState(enabled);
    writeSoundEnabled(enabled);
  }, []);

  const addRecentUsername = useCallback((platform: ImportPlatform, username: string) => {
    const trimmed = username.trim();
    if (!trimmed) return;

    setRecentUsernames((prev) => {
      const normalized = trimmed.toLowerCase();
      const filtered = prev[platform].filter((item) => item.toLowerCase() !== normalized);
      const nextList = [trimmed, ...filtered].slice(0, MAX_RECENT_USERNAMES);
      const nextMap: RecentUsernamesMap = {
        ...prev,
        [platform]: nextList,
      };
      writeRecentUsernames(nextMap);
      return nextMap;
    });
  }, []);

  const removeRecentUsername = useCallback((platform: ImportPlatform, username: string) => {
    const normalized = username.trim().toLowerCase();
    if (!normalized) return;

    setRecentUsernames((prev) => {
      const nextList = prev[platform].filter((item) => item.toLowerCase() !== normalized);
      if (nextList.length === prev[platform].length) return prev;
      const nextMap: RecentUsernamesMap = {
        ...prev,
        [platform]: nextList,
      };
      writeRecentUsernames(nextMap);
      return nextMap;
    });
  }, []);

  return {
    boardTheme,
    setBoardTheme,
    soundEnabled,
    setSoundEnabled,
    recentUsernames,
    addRecentUsername,
    removeRecentUsername,
  };
}
