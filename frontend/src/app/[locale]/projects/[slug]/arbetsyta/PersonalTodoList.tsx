"use client";

import { useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { addTodo, deleteTodo, setTodoDone } from "./todo-actions";
import { MAX_TODO_TEXT } from "@/lib/personalTodoText";
import type { WorkspaceTodos } from "@/lib/personalTodos";

const SUBTLE = "#6B726E";
const ACCENT = "#E8531F";
const SOFT = "#EFECE5";

export type TodoTileCard = { id: string; title: string; href: string; note: string; review: boolean };

// Min lista (#421) in the workspace's Todo tile: your own small things, ticked
// off here (pays nothing), then your open subtasks and your cards, which open
// on the board where they're ticked off and paid as before. Only you see it.
export default function PersonalTodoList({ slug, initial, subtasks, cards, cardsEmpty }: {
  slug: string;
  initial: WorkspaceTodos["todos"];
  subtasks: WorkspaceTodos["subtasks"];
  cards: TodoTileCard[];
  cardsEmpty: string;
}) {
  const t = useTranslations("ProjectWorkspace");
  const router = useRouter();
  const [todos, setTodos] = useState(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    start(async () => {
      setError(null);
      const res = await addTodo(slug, value);
      if (!res.ok) return setError(res.error === "full" ? t("todoListFull") : t("todoAddFailed"));
      setTodos((list) => [...list.filter((x) => !x.done), { id: res.id, text: value.slice(0, MAX_TODO_TEXT), done: false, card: null }, ...list.filter((x) => x.done)]);
      setText("");
      router.refresh();
    });
  };
  const toggle = (id: string, done: boolean) => {
    setTodos((list) => list.map((x) => (x.id === id ? { ...x, done } : x)));
    start(async () => {
      const res = await setTodoDone(id, done);
      if (!res.ok) setTodos((list) => list.map((x) => (x.id === id ? { ...x, done: !done } : x)));
    });
  };
  const remove = (id: string) => {
    const before = todos;
    setTodos((list) => list.filter((x) => x.id !== id));
    start(async () => {
      const res = await deleteTodo(id);
      if (!res.ok) setTodos(before);
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col text-[13px]">
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <p className="m-0 text-[11px] font-bold uppercase tracking-wide" style={{ color: SUBTLE }}>{t("myList")}</p>
        {todos.length === 0 && <p className="m-0 mt-1 text-xs" style={{ color: SUBTLE }}>{t("myListEmpty")}</p>}
        <ul className="m-0 mt-1.5 list-none space-y-1.5 p-0">
          {todos.map((x) => (
            <li key={x.id} className="group flex items-start gap-2 leading-snug">
              <input
                type="checkbox"
                checked={x.done}
                onChange={(e) => toggle(x.id, e.target.checked)}
                aria-label={x.done ? t("todoUndoAria", { text: x.text }) : t("todoDoneAria", { text: x.text })}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 cursor-pointer accent-[#2F6B35]"
              />
              <span className={`min-w-0 flex-1 break-words ${x.done ? "line-through" : ""}`} style={x.done ? { color: SUBTLE } : undefined}>
                {x.text}
                {x.card && (
                  <Link href={`/projects/${slug}/tasks?card=${x.card.id}`} className="ml-1 text-[11px] hover:underline" style={{ color: SUBTLE }}>· {x.card.title}</Link>
                )}
              </span>
              <button type="button" onClick={() => remove(x.id)} aria-label={t("todoDeleteAria", { text: x.text })} className="shrink-0 px-1 text-xs opacity-40 hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-60 sm:focus:opacity-100" style={{ color: SUBTLE }}>✕</button>
            </li>
          ))}
        </ul>

        {subtasks.length > 0 && (
          <>
            <p className="m-0 mt-3 text-[11px] font-bold uppercase tracking-wide" style={{ color: SUBTLE }}>{t("mySubtasks")}</p>
            <ul className="m-0 mt-1.5 list-none space-y-1.5 p-0">
              {subtasks.map((s) => (
                <li key={s.id}>
                  <Link href={`/projects/${slug}/tasks?card=${s.cardId}`} className="flex items-start gap-2 leading-snug hover:underline">
                    <span className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border" style={{ borderColor: "#B9B5AC" }} />
                    <span className="min-w-0 flex-1">{s.title} <span className="text-[11px]" style={{ color: SUBTLE }}>· {s.cardTitle}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="m-0 mt-3 text-[11px] font-bold uppercase tracking-wide" style={{ color: SUBTLE }}>{t("myCards")}</p>
        {cards.length === 0 ? (
          <p className="m-0 mt-1 text-xs" style={{ color: SUBTLE }}>{cardsEmpty}</p>
        ) : (
          <ul className="m-0 mt-1.5 list-none space-y-1.5 p-0">
            {cards.map((c) => (
              <li key={c.id}>
                <Link href={c.href} className="flex items-start gap-2 leading-snug hover:underline">
                  <span className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border" style={{ borderColor: "#B9B5AC" }} />
                  <span className="min-w-0 flex-1">{c.title}</span>
                  <span className="shrink-0 text-[11px]" style={{ color: c.review ? ACCENT : SUBTLE }}>{c.note}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={add} className="mt-2 flex shrink-0 gap-1.5 border-t pt-2" style={{ borderColor: SOFT }}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MAX_TODO_TEXT}
          placeholder={t("todoPlaceholder")}
          aria-label={t("todoPlaceholder")}
          className="min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-[13px] outline-none focus:border-[#E8531F]"
          style={{ borderColor: "#E4E4DF" }}
        />
        <button type="submit" disabled={pending || !text.trim()} className="shrink-0 rounded-lg px-3 py-1.5 text-[13px] font-semibold text-white disabled:opacity-50" style={{ background: ACCENT }}>
          {t("todoAdd")}
        </button>
      </form>
      {error && <p className="m-0 mt-1 text-xs text-watermelon">{error}</p>}
      <p className="m-0 mt-1 text-[11px]" style={{ color: SUBTLE }}>{t("myListPrivate")}</p>
    </div>
  );
}
