-- #390: the extra tiles a project picks for its workspace.
-- Additive, with an empty default: existing rows get '{}' and show the base tiles only.
ALTER TABLE "Project" ADD COLUMN "workspaceTools" TEXT[] DEFAULT ARRAY[]::TEXT[];
