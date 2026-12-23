-- Forumet (#970): ett ämne får en rubrik. Bara ett tillägg; äldre inlägg har ingen.
ALTER TABLE "Message" ADD COLUMN "title" TEXT;
