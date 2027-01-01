"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { setReadingRoom } from "@/components/workspace/columns";
import { ViewSwitch } from "@/components/uppgifter/TaskRoomBar";
import { useOnePlace, useThreeColumns } from "@/components/workspace/WorkspaceMode";
import KanbanBoard, { type Member } from "@/components/KanbanBoard";
import TaskListView from "@/components/TaskListView";
import GanttView from "@/components/GanttView";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import HelpButton from "@/components/HelpButton";
import { updateCard, moveCard, addCardDependency, removeCardDependency } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/actions";

type Milestone = { id: string; title: string; dueDate: Date | string | null; status: string };

type Card = {
  id: string;
  projectSlug: string;
  title: string;
  description: string | null;
  dueDate: Date | string | null;
  startDate?: Date | string | null;
  column: string;
  order: number;
  priority: string;
  assigneeId: string | null;
  assignee: Member | null;
  createdById: string;
  createdAt: Date | string;
  updatedAt: Date | string;
  createdBy: { name: string | null; image?: string | null } | null;
  subtasks?: Array<{ id: string; title: string; done: boolean; order: number }>;
  estimate?: { aiHours: number; aiConfidence: string; aiReasoning: string } | null;
  aiTaskRuns?: Array<{
    id: string;
    agentType: string;
    status: string;
    outputMarkdown: string | null;
    attemptNumber: number;
    completedAt: Date | string | null;
  }>;
  dependencies?: Array<{ dependsOnId: string }>;
};

type Columns = {
  BACKLOG: Card[];
  TODO: Card[];
  DOING: Card[];
  REVIEW: Card[];
  DONE: Card[];
};

type View = "board" | "list" | "gantt";

export default function TasksPage({
  projectSlug,
  project,
  initialColumns,
  isLoggedIn,
  currentUserId,
  isMember,
  isLead,
  mayOwn,
  members,
  milestones,
  openCardId,
  stepFilter = null,
  showFree = false,
}: {
  projectSlug: string;
  project: { title: string; color: string };
  initialColumns: Columns;
  isLoggedIn: boolean;
  currentUserId: string | null;
  isMember: boolean;
  isLead: boolean;
  /** May approve their own tasks (#1113). */
  mayOwn: boolean;
  members: Member[];
  milestones: Milestone[];
  openCardId?: string | null;
  // L3a (#762): the step whose cards to show, from Resan (?steg=).
  stepFilter?: string | null;
  showFree?: boolean;
}) {
  const t = useTranslations("TasksPage");
  // #840 (Codex and Claude's recommendation, Niklas "Ja, bygg den"): in the
  // three-column workspace Uppgifter has Lista and Tavla only (Gantt is in
  // Planering), both are the same board component, so filters, Alla/Mina/
  // Lediga and the card panel stay when switching. Without a saved choice:
  // Tavla on a computer, Lista on a phone (Niklas, 2026-12-20).
  const threeColumns = useThreeColumns();
  // Ett projekt, en plats (#1073): who comes from outside starts with the list,
  // which keeps the middle's width and leaves the right column its own.
  const onePlace = useOnePlace();
  const outside = onePlace && !isMember;
  // Changes when a card link is clicked again on this very page.
  const cardParam = useSearchParams().get("card");
  const storageKey = `tasks-view-${projectSlug}`;
  const [view, setView] = useState<View>("board");
  const [addColKey, setAddColKey] = useState<string | null>(null);

  // A card link opens the board. A step filter (?steg=) works in both the
  // board and the list, so it keeps the view the person chose (Codex review:
  // switching view or going back mustn't drop other choices).
  useEffect(() => {
    if (threeColumns) {
      const saved = localStorage.getItem(storageKey);
      // Tavla on a computer, Lista on a phone, where the board scrolls sideways.
      setView(saved === "list" || saved === "board" ? saved : outside || window.matchMedia("(max-width: 639px)").matches ? "list" : "board");
      return;
    }
    if (openCardId) {
      setView("board");
      return;
    }
    const saved = localStorage.getItem(storageKey);
    if (saved === "list" || saved === "board" || saved === "gantt") setView(saved);
    else if (stepFilter || showFree) setView("board");
  }, [storageKey, openCardId, cardParam, stepFilter, showFree, threeColumns, outside]);
  useEffect(() => {
    if (!onePlace) return;
    setReadingRoom(view === "list");
    return () => setReadingRoom(false);
  }, [onePlace, view]);

  function switchView(v: View) {
    setView(v);
    localStorage.setItem(storageKey, v);
  }

  const viewToggle = (
    <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
      <button
        onClick={() => switchView("board")}
        className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
          view === "board"
            ? "bg-white text-dark-slate shadow-sm"
            : "text-dark-slate/50 hover:text-dark-slate"
        }`}
      >
        {t("boardLabel")}
      </button>
      <button
        onClick={() => switchView("list")}
        className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
          view === "list"
            ? "bg-white text-dark-slate shadow-sm"
            : "text-dark-slate/50 hover:text-dark-slate"
        }`}
      >
        {t("listLabel")}
      </button>
      {!threeColumns && (
      <button
        onClick={() => switchView("gantt")}
        className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
          view === "gantt"
            ? "bg-white text-dark-slate shadow-sm"
            : "text-dark-slate/50 hover:text-dark-slate"
        }`}
      >
        {t("ganttLabel")}
      </button>
      )}
    </div>
  );

  const titleAndHelp = (
    <div className="flex items-center gap-2 shrink-0">
      <h1 className="text-xl font-bold text-dark-slate">{t("pageHeading")}</h1>
      <HelpButton text={t("helpText")} />
    </div>
  );

  if (threeColumns) {
    return (
      <KanbanBoard
        projectSlug={projectSlug}
        project={project}
        initialColumns={initialColumns}
        isLoggedIn={isLoggedIn}
        currentUserId={currentUserId}
        isMember={isMember}
        isLead={isLead}
        mayOwn={mayOwn}
        members={members}
        requestAddColumn={addColKey}
        onRequestAddDone={() => setAddColKey(null)}
        requestOpenCardId={openCardId}
        initialStepFilter={stepFilter}
          showFree={showFree}
        leading={titleAndHelp}
        viewToggle={onePlace ? <ViewSwitch view={view === "list" ? "list" : "board"} onView={switchView} /> : viewToggle}
        layout={view === "list" ? "list" : "board"}
        scopes
      />
    );
  }

  return (
    <div>
      {/* Board view puts the title, help, filters and view toggle all on one
          row (inside KanbanBoard's own toolbar) — list/gantt have no filters,
          so they keep the plain shared header instead. */}
      {view !== "board" && (
        <WorkspacePageHeader
          title={t("pageHeading")}
          help={t("helpText")}
          action={viewToggle}
        />
      )}
      {view === "board" && (
        <KanbanBoard
          projectSlug={projectSlug}
          project={project}
          initialColumns={initialColumns}
          isLoggedIn={isLoggedIn}
          currentUserId={currentUserId}
          isMember={isMember}
          isLead={isLead}
          mayOwn={mayOwn}
          members={members}
          requestAddColumn={addColKey}
          onRequestAddDone={() => setAddColKey(null)}
          requestOpenCardId={openCardId}
          initialStepFilter={stepFilter}
          showFree={showFree}
          leading={titleAndHelp}
          viewToggle={viewToggle}
        />
      )}
      {view === "list" && (
        <div>
          <TaskListView
            projectSlug={projectSlug}
            initialColumns={initialColumns}
            isLoggedIn={isLoggedIn}
            isMember={isMember}
            currentUserId={currentUserId}
            isLead={isLead}
            mayOwn={mayOwn}
            members={members}
            stepFilter={stepFilter ?? null}
          />
        </div>
      )}
      {view === "gantt" && (
        <div>
          <GanttView
            cards={Object.values(initialColumns).flat().map(c => ({
              ...c,
              startDate: c.startDate ?? null,
              dependsOnIds: c.dependencies?.map((d) => d.dependsOnId) ?? [],
            }))}
            milestones={milestones}
            projectSlug={projectSlug}
            isOwnerOrAdmin={isLead}
            onUpdateCard={updateCard}
            onMoveCard={moveCard}
            onAddDependency={addCardDependency}
            onRemoveDependency={removeCardDependency}
          />
        </div>
      )}
    </div>
  );
}
