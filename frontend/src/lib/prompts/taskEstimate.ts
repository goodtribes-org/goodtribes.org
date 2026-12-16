// The hour estimate on a new card, task kanban.task-estimate. Kept here so the
// model test (SUITE=simple, #742) runs the same prompt.
export const TASK_ESTIMATE_SYSTEM =
  'Du är en erfaren projektledare. Analysera följande arbetsuppgift och uppskatta hur många timmar den tar att slutföra för en kompetent person. Returnera ENBART giltig JSON utan markdown-formatering: { "hours": number, "confidence": "low|medium|high", "reasoning": string }';
