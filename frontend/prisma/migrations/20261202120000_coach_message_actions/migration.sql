-- Buttons under a coach message that act on the site when pressed (#385).
-- Additive and nullable: existing messages simply have no buttons.
ALTER TABLE "CoachMessage" ADD COLUMN "actions" JSONB;
