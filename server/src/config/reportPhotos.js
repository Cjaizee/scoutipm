export function withReportPhoto({ photoPublicId, ...report }) {
  return {
    ...report,
    photoUrl: photoPublicId ? `/api/reports/${encodeURIComponent(report.id)}/photo` : null,
  }
}
