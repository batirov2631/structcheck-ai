/**
 * Список предметов для окна выбора и правки (2026-12-16): собирается из пар, дедлайнов и дел;
 * переименование, объединение и удаление сразу меняют все три списка. Логика — subjects.ts.
 */

import { useLessons } from '@/schedule/lessons-context';
import { useTasks } from '@/today/tasks-context';

import { buildSubjectList, removeSubject, renameSubject, subjectUsage, type SubjectEntry } from './subjects';

export function useSubjects() {
  const { lessons, setAllLessons } = useLessons();
  const { deadlines, todos, setAllDeadlines, setAllTodos } = useTasks();

  const list: SubjectEntry[] = buildSubjectList([
    ...lessons.map((l) => l.subject),
    ...deadlines.map((d) => d.subject),
    ...todos.map((t) => t.subject ?? ''),
  ]);
  const data = { lessons, deadlines, todos };

  return {
    list,
    usage: (variants: readonly string[]) => subjectUsage(data, variants),
    /** Переименовать или объединить: все написания → одно название во всех парах, дедлайнах и делах. */
    rename: (variants: readonly string[], to: string) => {
      const next = renameSubject(data, variants, to);
      setAllLessons(next.lessons);
      setAllDeadlines(next.deadlines);
      setAllTodos(next.todos);
    },
    /** Удалить: при парах — отказ с их числом; иначе предмет убирается у дедлайнов и дел. */
    remove: (variants: readonly string[]) => {
      const result = removeSubject(data, variants);
      if (result.ok) {
        setAllDeadlines(result.data.deadlines);
        setAllTodos(result.data.todos);
      }
      return result;
    },
  };
}
