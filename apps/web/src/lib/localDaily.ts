import type { DailyHistory } from '@faelchess/shared';

/** Desafio diário de quem não tem a chave: o histórico fica só neste navegador. */
const KEY = 'faelchess:daily:local';

export function loadLocalDaily(): DailyHistory {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as DailyHistory;
  } catch {
    return {};
  }
}

export function saveLocalDaily(history: DailyHistory) {
  try {
    localStorage.setItem(KEY, JSON.stringify(history));
  } catch {
    /* sem storage: vale só até sair da tela */
  }
}
