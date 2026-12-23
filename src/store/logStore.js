import { create } from 'zustand'

let nextEntryId = 1

// Небольшой журнал событий сессии (только в памяти).
// Помогает наглядно показать работу интерцепторов: 401 → refresh → повтор запроса.
export const useLogStore = create((set) => ({
  entries: [],

  addEntry: (message, type = 'info') =>
    set((state) => ({
      entries: [
        {
          id: nextEntryId++,
          message,
          type,
          time: new Date().toLocaleTimeString('ru-RU'),
        },
        ...state.entries,
      ].slice(0, 10),
    })),

  clearLog: () => set({ entries: [] }),
}))
