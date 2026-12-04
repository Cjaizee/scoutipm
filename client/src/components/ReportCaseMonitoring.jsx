import { useEffect, useState } from 'react'
import { apiFetch } from '../api.js'
import { useLang } from '../i18n.jsx'

const words = {
  en: {
    guidance: 'IPM guidance from this report', guidanceUnavailable: 'IPM guidance is unavailable for this report. Consult a technician if you need help deciding what to do next.',
    verify: 'Low AI confidence. Verify the diagnosis with an agronomist before acting on this guidance.',
    suggestion: 'AI-assisted guidance. Record the action you actually took in your follow-up.',
    nextVisit: 'Next visit', nextVisitLabel: 'Next visit date (optional)', nextVisitHelp: 'Set a date to check the field again.',
    attention: 'Needs attention', increased: 'Severity increased', threshold: 'Alert threshold reached',
    attentionHelp: 'Review this change with your field technician or admin.',
    title: 'Pest Case Monitoring', OPEN: 'Open', MONITORING: 'Monitoring', RESOLVED: 'Resolved',
    startingSeverity: 'Initial severity', latestSeverity: 'Latest follow-up severity', pending: 'No follow-up yet',
    observationHelp: 'Describe what changed since the last visit, such as fewer insects or new damage.',
    actionHelp: 'Record what you did during or since the last visit.',
    severityHelp: 'Use the report’s 1–5 scale. Leave blank if you did not assess severity.',
    actionRecorded: 'Action taken', observationRequired: 'Enter an observation before saving.',
    statusHelp: { OPEN: 'The incident is open for follow-up.', MONITORING: 'The incident is still being observed.', RESOLVED: 'The incident has been managed. Saving records the resolution date.' },
    initial: 'Initial report', severity: 'Severity', resolution: 'Resolved on', add: 'Add follow-up',
    status: 'Case status', observation: 'What did you observe?', action: 'Action taken (optional)',
    severityLabel: 'Current severity (optional)', noSeverity: 'No severity recorded', save: 'Save follow-up',
    saving: 'Saving…', cancel: 'Cancel', reload: 'Reload history', loading: 'Loading follow-ups…',
  },
  tl: {
    guidance: 'Gabay sa IPM mula sa ulat', guidanceUnavailable: 'Walang gabay sa IPM sa ulat na ito. Kumonsulta sa technician kung kailangan ng tulong sa susunod na hakbang.',
    verify: 'Mababa ang kumpiyansa ng AI. Ipa-verify ang diagnosis sa agronomist bago sundin ang gabay.',
    suggestion: 'Gabay mula sa AI. Itala sa follow-up ang hakbang na aktuwal mong ginawa.',
    nextVisit: 'Susunod na pagbisita', nextVisitLabel: 'Petsa ng susunod na pagbisita (opsyonal)', nextVisitHelp: 'Pumili ng petsa para muling tingnan ang taniman.',
    attention: 'Kailangang bigyang-pansin', increased: 'Tumaas ang tindi', threshold: 'Umabot sa alert threshold',
    attentionHelp: 'Ipaalam ang pagbabagong ito sa field technician o admin.',
    title: 'Pagsubaybay sa Kaso ng Peste', OPEN: 'Bukas', MONITORING: 'Sinusubaybayan', RESOLVED: 'Nalutas',
    startingSeverity: 'Unang tindi', latestSeverity: 'Tindi sa huling follow-up', pending: 'Wala pang follow-up',
    observationHelp: 'Ilarawan ang nagbago mula sa huling pagbisita, gaya ng mas kaunting peste o bagong pinsala.',
    actionHelp: 'Ilagay ang ginawa mo noong huling pagbisita o pagkatapos nito.',
    severityHelp: 'Gamitin ang 1–5 na sukatan sa ulat. Iwang blangko kung walang pagtatasa.',
    actionRecorded: 'Ginawang hakbang', observationRequired: 'Maglagay ng obserbasyon bago mag-save.',
    statusHelp: { OPEN: 'Bukas ang kaso para sa follow-up.', MONITORING: 'Sinusubaybayan pa ang insidente.', RESOLVED: 'Na-manage na ang insidente. Maitatala ang petsa ng paglutas kapag na-save.' },
    initial: 'Unang ulat', severity: 'Tindi', resolution: 'Nalutas noong', add: 'Magdagdag ng follow-up',
    status: 'Kalagayan ng kaso', observation: 'Ano ang nakita mo?', action: 'Ginawang hakbang (opsyonal)',
    severityLabel: 'Kasalukuyang tindi (opsyonal)', noSeverity: 'Walang naitalang tindi', save: 'I-save ang follow-up',
    saving: 'Sine-save…', cancel: 'Kanselahin', reload: 'I-refresh ang history', loading: 'Kinukuha ang mga follow-up…',
  },
}
const tone = { OPEN: 'hi', MONITORING: 'mo', RESOLVED: '' }

export default function ReportCaseMonitoring({ report, canManage, guidance }) {
  const { lang } = useLang()
  const labels = words[lang] || words.en
  const [monitoring, setMonitoring] = useState(null)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('MONITORING')
  const caseStatus = monitoring?.caseStatus ?? report.caseStatus ?? 'OPEN'
  const resolvedAt = monitoring?.resolvedAt ?? (monitoring ? null : report.resolvedAt)
  const attention = monitoring?.attention
  const formatVisitDate = value => new Date(value).toLocaleDateString(lang === 'tl' ? 'fil-PH' : 'en-PH', { timeZone: 'UTC', dateStyle: 'medium' })
  const latest = monitoring?.followUps[0]
  const path = '/reports/' + report.id + '/follow-ups'
  const formatDate = value => new Date(value).toLocaleString(lang === 'tl' ? 'fil-PH' : 'en-PH')

  useEffect(() => {
    if (!canManage) return
    const controller = new AbortController()
    apiFetch(path, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setMonitoring(data.monitoring) })
      .catch(err => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [canManage, path, refresh])

  async function save(event) {
    event.preventDefault()
    if (saving || !monitoring) return
    const form = new FormData(event.currentTarget)
    const observation = String(form.get('observation')).trim()
    if (!observation) {
      setError(labels.observationRequired)
      event.currentTarget.elements.observation.focus()
      return
    }
    setSaving(true)
    setError('')
    try {
      const data = await apiFetch(path, {
        method: 'POST',
        body: JSON.stringify({
          status,
          observation,
          actionTaken: form.get('actionTaken'),
          severity: form.get('severity') ? Number(form.get('severity')) : null,
          nextVisitDate: form.get('nextVisitDate') || null,
          updatedAt: monitoring.updatedAt,
        }),
      })
      setMonitoring(data.monitoring)
      setFormOpen(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="card case-monitoring" aria-labelledby="case-monitoring-title">
      <div className="case-monitoring-header">
        <div>
          <h2 id="case-monitoring-title">{labels.title}</h2>
          {resolvedAt && <p className="sm mu">{labels.resolution} {formatDate(resolvedAt)}</p>}
        </div>
        <span className={'b ' + tone[caseStatus]}><i />{labels[caseStatus]}</span>
      </div>
      <dl className="case-summary">
        <div><dt>{labels.startingSeverity}</dt><dd>{report.severity}/5</dd></div>
        {monitoring && (
          <div>
            <dt>{labels.latestSeverity}</dt>
            <dd>{!latest ? labels.pending : latest.severity == null ? labels.noSeverity : latest.severity + '/5'}</dd>
          </div>
        )}
        {latest?.nextVisitDate && caseStatus !== 'RESOLVED' && (
          <div><dt>{labels.nextVisit}</dt><dd>{formatVisitDate(latest.nextVisitDate)}</dd></div>
        )}
      </dl>
      {attention && (
        <div className="case-attention">
          <strong>{labels.attention}</strong>
          <p>
            {attention.increased
              ? labels.increased + ' · ' + attention.previousSeverity + '/5 → ' + attention.severity + '/5'
              : labels.threshold + ' · ' + attention.severity + '/5'}
            {attention.increased && attention.thresholdReached && ' · ' + labels.threshold}
          </p>
          <p className="sm mu">{labels.attentionHelp}</p>
        </div>
      )}
      {error && (
        <div className="al d" role="alert">
          {error}{' '}
          <button type="button" className="btn s" disabled={saving} onClick={() => { setError(''); setRefresh(value => value + 1) }}>
            {labels.reload}
          </button>
        </div>
      )}
      {canManage && !monitoring && !error && <p className="sm mu" role="status">{labels.loading}</p>}
      {canManage && monitoring && (
        <>
          <ol className="case-timeline">
            {monitoring.followUps.map(followUp => (
              <li key={followUp.id}>
                <div className="case-entry-meta">
                  <strong>{labels[followUp.status]}</strong>
                  <span className="sm mu">{formatDate(followUp.createdAt)} · {followUp.recordedByName}</span>
                </div>
                <p>{followUp.observation}</p>
                {followUp.actionTaken && <p className="sm mu">{labels.actionRecorded} · {followUp.actionTaken}</p>}
                {followUp.nextVisitDate && <p className="sm mu">{labels.nextVisit} · {formatVisitDate(followUp.nextVisitDate)}</p>}
                {followUp.severity !== null && <p className="sm mu">{labels.severity} {followUp.severity}/5</p>}
              </li>
            ))}
            <li>
              <div className="case-entry-meta">
                <strong>{labels.initial}</strong>
                <span className="sm mu">{formatDate(report.createdAt)}</span>
              </div>
              <p className="sm mu">{labels.severity} {report.severity}/5 · {labels.OPEN}</p>
            </li>
          </ol>
          <details className="case-guidance" open={formOpen || undefined}>
            <summary>{labels.guidance}</summary>
            {guidance.length ? (
              <>
                <p className={report.diagnosis?.lowConfidence ? 'al mo' : 'sm mu'}>
                  {report.diagnosis?.lowConfidence ? labels.verify : labels.suggestion}
                </p>
                <ol>{guidance.map((step, index) => <li key={index}><strong>{step.title}</strong><div>{step.desc}</div></li>)}</ol>
              </>
            ) : <p className="sm mu">{labels.guidanceUnavailable}</p>}
          </details>
          {formOpen ? (
            <form onSubmit={save} className="case-follow-up-form">
              <div className="case-follow-up-options">
                <label>{labels.status}
                  <select aria-describedby="case-status-help" value={status} onChange={event => setStatus(event.target.value)} disabled={saving}>
                    {Object.keys(tone).map(value => <option key={value} value={value}>{labels[value]}</option>)}
                  </select>
                  <span id="case-status-help" className="sm mu">{labels.statusHelp[status]}</span>
                </label>
                <label>{labels.severityLabel}
                  <select aria-describedby="case-severity-help" name="severity" defaultValue="" disabled={saving}>
                    <option value="">{labels.noSeverity}</option>
                    {[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{value}/5</option>)}
                  </select>
                  <span id="case-severity-help" className="sm mu">{labels.severityHelp}</span>
                </label>
              </div>
              <label>
                {labels.observation}
                <textarea name="observation" aria-describedby="case-observation-help" rows={3} maxLength={2000} required disabled={saving} />
                <span id="case-observation-help" className="sm mu">{labels.observationHelp}</span>
              </label>
              <label>
                {labels.action}
                <textarea name="actionTaken" aria-describedby="case-action-help" rows={2} maxLength={1000} disabled={saving} />
                <span id="case-action-help" className="sm mu">{labels.actionHelp}</span>
              </label>
              {status !== 'RESOLVED' && (
                <label className="case-visit-date">
                  {labels.nextVisitLabel}
                  <input type="date" name="nextVisitDate" aria-describedby="case-next-visit-help" disabled={saving} />
                  <span id="case-next-visit-help" className="sm mu">{labels.nextVisitHelp}</span>
                </label>
              )}
              <div className="case-entry-meta">
                <button className="btn s" type="button" onClick={() => setFormOpen(false)} disabled={saving}>{labels.cancel}</button>
                <button className="btn" type="submit" disabled={saving}>{saving ? labels.saving : labels.save}</button>
              </div>
            </form>
          ) : (
            <button className="btn s" type="button" onClick={() => { setStatus('MONITORING'); setFormOpen(true) }}>{labels.add}</button>
          )}
        </>
      )}
    </section>
  )
}
