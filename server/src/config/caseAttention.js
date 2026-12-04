export function caseAttention(report, severityAlertLevel) {
  if (report.caseStatus === 'RESOLVED') return null
  const measured = report.followUps.filter(visit => visit.severity != null)
  const severity = measured[0]?.severity
  if (severity == null) return null

  const previousSeverity = measured[1]?.severity ?? report.severity
  const increased = severity > previousSeverity
  const thresholdReached = severity >= severityAlertLevel
  if (!increased && !thresholdReached) return null
  return { severity, previousSeverity, increased, thresholdReached, severityAlertLevel }
}
