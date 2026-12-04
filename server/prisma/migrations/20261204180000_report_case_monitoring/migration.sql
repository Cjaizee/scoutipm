BEGIN;

CREATE TYPE "ReportCaseStatus" AS ENUM ('OPEN', 'MONITORING', 'RESOLVED');

ALTER TABLE "Report"
  ADD COLUMN "caseStatus" "ReportCaseStatus" NOT NULL DEFAULT 'OPEN',
  ADD COLUMN "resolvedAt" TIMESTAMP(3),
  ADD CONSTRAINT "Report_case_resolution_check"
    CHECK (("caseStatus" = 'RESOLVED') = ("resolvedAt" IS NOT NULL));

CREATE TABLE "ReportFollowUp" (
  "id" TEXT PRIMARY KEY,
  "reportId" TEXT NOT NULL REFERENCES "Report"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "status" "ReportCaseStatus" NOT NULL,
  "observation" TEXT NOT NULL,
  "actionTaken" TEXT,
  "severity" INTEGER CHECK ("severity" BETWEEN 1 AND 5),
  "recordedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ReportFollowUp_reportId_createdAt_idx" ON "ReportFollowUp" ("reportId", "createdAt");
ALTER TABLE "ReportFollowUp" ENABLE ROW LEVEL SECURITY;

COMMIT;
