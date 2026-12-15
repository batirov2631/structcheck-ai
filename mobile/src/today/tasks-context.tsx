/**
 * Дела и дедлайны для всех экранов. Хранятся на телефоне (AsyncStorage), без интернета.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import type { IsoDate } from '@/schedule/dates';

import {
  newId,
  parseDeadlines,
  parseTodos,
  serializeList,
  type Deadline,
  type DeadlineDraft,
  type Todo,
} from './tasks';

const TODOS_KEY = 'structcheck.todos';
const DEADLINES_KEY = 'structcheck.deadlines';

interface TasksContextValue {
  isLoading: boolean;
  todos: Todo[];
  addTodo: (title: string, date: IsoDate, subject?: string) => void;
  toggleTodo: (id: string) => void;
  removeTodo: (id: string) => void;
  deadlines: Deadline[];
  addDeadline: (draft: DeadlineDraft) => void;
  updateDeadline: (id: string, draft: DeadlineDraft) => void;
  toggleDeadline: (id: string) => void;
  removeDeadline: (id: string) => void;
  /** Заменить все дела / дедлайны сразу (переименование и объединение предметов). */
  setAllTodos: (todos: Todo[]) => void;
  setAllDeadlines: (deadlines: Deadline[]) => void;
  /** После «Сбросить всё»: очистить в памяти. */
  resetTasksInMemory: () => void;
}

const TasksContext = createContext<TasksContextValue | null>(null);

function save(key: string, value: string) {
  AsyncStorage.setItem(key, value).catch(() => {
    // Не сохранилось — изменения видны до перезапуска приложения.
  });
}

function trimDraft(draft: DeadlineDraft): DeadlineDraft {
  return { ...draft, title: draft.title.trim(), subject: draft.subject.trim() };
}

export function TasksProvider({ children }: { children: ReactNode }) {
  const [isLoading, setIsLoading] = useState(true);
  const [todos, setTodos] = useState<Todo[]>([]);
  const [deadlines, setDeadlines] = useState<Deadline[]>([]);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(TODOS_KEY).catch(() => null),
      AsyncStorage.getItem(DEADLINES_KEY).catch(() => null),
    ]).then(([rawTodos, rawDeadlines]) => {
      setTodos(parseTodos(rawTodos));
      setDeadlines(parseDeadlines(rawDeadlines));
      setIsLoading(false);
    });
  }, []);

  function commitTodos(next: Todo[]) {
    setTodos(next);
    save(TODOS_KEY, serializeList(next));
  }

  function commitDeadlines(next: Deadline[]) {
    setDeadlines(next);
    save(DEADLINES_KEY, serializeList(next));
  }

  const value: TasksContextValue = {
    isLoading,
    todos,
    addTodo: (title, date, subject) => {
      const t = title.trim();
      const s = subject?.trim() ?? '';
      if (t !== '') commitTodos([...todos, { id: newId(), title: t, date, done: false, ...(s !== '' ? { subject: s } : {}) }]);
    },
    toggleTodo: (id) => commitTodos(todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t))),
    removeTodo: (id) => commitTodos(todos.filter((t) => t.id !== id)),
    deadlines,
    addDeadline: (draft) =>
      commitDeadlines([...deadlines, { id: newId(), done: false, ...trimDraft(draft) }]),
    updateDeadline: (id, draft) =>
      commitDeadlines(deadlines.map((d) => (d.id === id ? { ...d, ...trimDraft(draft) } : d))),
    toggleDeadline: (id) =>
      commitDeadlines(deadlines.map((d) => (d.id === id ? { ...d, done: !d.done } : d))),
    removeDeadline: (id) => commitDeadlines(deadlines.filter((d) => d.id !== id)),
    setAllTodos: commitTodos,
    setAllDeadlines: commitDeadlines,
    resetTasksInMemory: () => {
      setTodos([]);
      setDeadlines([]);
    },
  };

  return <TasksContext.Provider value={value}>{children}</TasksContext.Provider>;
}

export function useTasks(): TasksContextValue {
  const value = useContext(TasksContext);
  if (value === null) throw new Error('useTasks нужно вызывать внутри TasksProvider');
  return value;
}
