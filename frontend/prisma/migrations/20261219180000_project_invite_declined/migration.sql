-- Tacka nej till en inbjudan (#790): the invited person can decline, so the
-- request leaves Väntar på mig. Additive and nullable: existing invites are
-- unchanged, and accepting later still works.
ALTER TABLE "ProjectInvite" ADD COLUMN "declinedAt" TIMESTAMP(3);
