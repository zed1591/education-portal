import { ClipboardCheck, ArrowRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from './Button'
import { PanelTitle } from './PanelTitle'

export function PendingMatriculationGate({
  moduleName,
  applicationStatus,
}: {
  moduleName: string
  applicationStatus?: string
}) {
  const navigate = useNavigate()

  return (
    <section className="panel" aria-label={`${moduleName} awaits matriculation`}>
      <div className="section-head">
        <PanelTitle icon={ClipboardCheck} title={`${moduleName} Unlocks After Matriculation`} />
        <span className="status-pill">{applicationStatus || 'Application Pending'}</span>
      </div>
      <p className="text-muted mt-2 mb-4">
        Your applicant account is active, and your admission review is in progress. Once the Admissions Office verifies your documents and assigns your official Student ID (<code>TNU-ST-...</code>), <strong>{moduleName}</strong> and semester course registration will unlock automatically.
      </p>
      <div className="button-row">
        <Button
          variant="primary"
          icon={<ArrowRight size={16} />}
          onClick={() => navigate('/admission?tab=queue')}
        >
          Go to My Application
        </Button>
      </div>
    </section>
  )
}
