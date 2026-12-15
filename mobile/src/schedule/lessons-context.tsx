/**
 * Расписание для всех экранов. Хранится на телефоне (AsyncStorage), без интернета.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import {
  newLessonId,
  normalizeDraft,
  parseLessons,
  serializeLessons,
  type Lesson,
  type LessonDraft,
} from './lessons';

const STORAGE_KEY = 'structcheck.lessons';

interface LessonsContextValue {
  lessons: Lesson[];
  isLoading: boolean;
  addLesson: (draft: LessonDraft) => void;
  updateLesson: (id: string, draft: LessonDraft) => void;
  removeLesson: (id: string) => void;
  /** Импорт расписания: записать итоговый список пар целиком (замена или добавление уже посчитаны). */
  setAllLessons: (lessons: Lesson[]) => void;
  /** После «Сбросить всё»: очистить расписание в памяти. */
  resetLessonsInMemory: () => void;
}

const LessonsContext = createContext<LessonsContextValue | null>(null);

export function LessonsProvider({ children }: { children: ReactNode }) {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .catch(() => null)
      .then((raw) => {
        setLessons(parseLessons(raw));
        setIsLoading(false);
      });
  }, []);

  function commit(next: Lesson[]) {
    setLessons(next);
    AsyncStorage.setItem(STORAGE_KEY, serializeLessons(next)).catch(() => {
      // Не сохранилось — изменения видны до перезапуска приложения.
    });
  }

  function addLesson(draft: LessonDraft) {
    commit([...lessons, { id: newLessonId(), ...normalizeDraft(draft) }]);
  }

  function updateLesson(id: string, draft: LessonDraft) {
    commit(lessons.map((l) => (l.id === id ? { id, ...normalizeDraft(draft) } : l)));
  }

  function removeLesson(id: string) {
    commit(lessons.filter((l) => l.id !== id));
  }

  function setAllLessons(next: Lesson[]) {
    commit(next);
  }

  function resetLessonsInMemory() {
    setLessons([]);
  }

  return (
    <LessonsContext.Provider
      value={{ lessons, isLoading, addLesson, updateLesson, removeLesson, setAllLessons, resetLessonsInMemory }}>
      {children}
    </LessonsContext.Provider>
  );
}

export function useLessons(): LessonsContextValue {
  const value = useContext(LessonsContext);
  if (value === null) throw new Error('useLessons нужно вызывать внутри LessonsProvider');
  return value;
}
