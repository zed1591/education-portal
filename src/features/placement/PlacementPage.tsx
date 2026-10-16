import { useState, useMemo } from 'react'
import { Award, FileCheck2, LayoutPanelLeft, RotateCcw, Search, SlidersHorizontal, UsersRound } from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { downloadCsv, filterRows } from '../../lib/utils'
import { DataTable } from '../../components/ui/DataTable'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { Button } from '../../components/ui/Button'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { useSearchParams } from 'react-router-dom'

export function PlacementPage() {
  const {
    role, selectedDepartment, setSelectedDepartment,
    applicationSubmitted, capacityPublished, submitPlacementApplication, show,
    applicantsData, placementOptionsData, publishPlacementResults, studentProfile,
  } = usePortal()
  const [query, setQuery] = useState('')
  const [searchParams] = useSearchParams()
  const activeSubView = searchParams.get('tab') || 'ranking'
  const [placementPublished, setPlacementPublished] = useState(false)
  const ref = useFocusMain()

  const isStaff = ['Registrar Manager', 'Department Head'].includes(role)
  const canPublish = role === 'Registrar Manager'

  const processedApplicants = useMemo(() => {
    return [...applicantsData].sort((a, b) => a.rank - b.rank || b.score - a.score)
  }, [applicantsData])

  const totalCapacity = placementOptionsData.reduce((sum, item) => sum + item.capacity, 0)
  const totalApplications = placementOptionsData.reduce((sum, item) => sum + item.applied, 0)
  const minimumScores = placementOptionsData.map((item) => item.minimum).filter((value) => value > 0)
  const minimumScoreRange = minimumScores.length
    ? `${Math.min(...minimumScores)}-${Math.max(...minimumScores)}`
    : 'Not set'
  const hasPublishedResults = placementPublished || capacityPublished || processedApplicants.length > 0
  const studentRanking = role === 'Student'
    ? processedApplicants.find((item) => item.id === studentProfile.studentId)
    : null

  const applicantRows = filterRows(
    processedApplicants.map((item) => [item.rank, item.id, item.name, item.cgpa.toFixed(2), item.score.toFixed(1), item.firstChoice, item.status]),
    query,
  )

  function handleSubmit() {
    void submitPlacementApplication(selectedDepartment)
  }

  function handlePublish() {
    if (!canPublish) {
      show(`${role} cannot publish placement results.`, 'error')
      return
    }
    void publishPlacementResults().then((published) => {
      if (published) setPlacementPublished(true)
    })
  }

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      {activeSubView === 'ranking' && (
        <section className="split-grid">
          <div className="panel">
            <PanelTitle icon={SlidersHorizontal} title="Released Departments" />
            <DataTable
              headers={['Department', 'Program', 'Capacity', 'Applied', 'Min score']}
              rows={placementOptionsData.map((item) => [
                item.department,
                item.program,
                item.capacity,
                item.applied,
                item.minimum,
              ])}
            />
            {role === 'Student' && (
              <div className="placement-form">
                <label>
                  First choice
                  <select value={selectedDepartment} onChange={(e) => setSelectedDepartment(e.target.value)}>
                    {placementOptionsData.map((item) => (
                      <option key={item.program} value={item.program}>{item.department} — {item.program}</option>
                    ))}
                  </select>
                </label>
                <Button variant="primary" onClick={handleSubmit}>
                  {applicationSubmitted ? 'Update application' : 'Submit application'}
                </Button>
              </div>
            )}
          </div>

          <div className="panel highlight-panel">
            <PanelTitle icon={Award} title={role === 'Student' ? 'My Rank' : 'Ranking Snapshot'} />
            <div className="rank-box">
              <strong>{role === 'Student' ? studentRanking ? `#${studentRanking.rank}` : '-' : processedApplicants.length}</strong>
              <span>{role === 'Student' ? studentRanking?.firstChoice ?? selectedDepartment : 'Applicants in screening'}</span>
              <p>
                {role === 'Student'
                  ? studentRanking
                    ? `${studentRanking.status} in the published placement result.`
                    : applicationSubmitted
                      ? 'Application submitted; final placement result is not published yet.'
                      : 'Submit department preferences to enter placement review.'
                  : 'Screening order is generated from submitted applications when results are published.'}
              </p>
            </div>
          </div>
        </section>
      )}

      {activeSubView === 'criteria' && isStaff && (
        <section className="panel">
          <PanelTitle icon={SlidersHorizontal} title="Screening Criteria" />
          <div className="rule-list mt-4">
            <span>Ranking source: submitted placement applications</span>
            <span>Ranking: credit-weighted CGPA from posted course results; ties resolve by submission time, then student ID</span>
            <span>Score conversion: CGPA × 25; program minimum scores use a 100-point scale</span>
            <span>Capacity rule: first preferred program with an open seat that meets its minimum</span>
            <span>Gender and disability adjustments are not active until an approved policy is configured</span>
            <span>Open capacity: {totalCapacity} seats across {placementOptionsData.length} programs</span>
            <span>Minimum score range: {minimumScoreRange}</span>
          </div>
          <DataTable
            headers={['Department', 'Program', 'Capacity', 'Applications', 'Minimum score']}
            rows={placementOptionsData.map((item) => [
              item.department,
              item.program,
              item.capacity,
              item.applied,
              item.minimum,
            ])}
          />
        </section>
      )}

      {activeSubView === 'publishing' && canPublish && (
        <section className="panel">
          <div className="section-head">
            <PanelTitle icon={FileCheck2} title="Results Publishing" />
            <Button
              variant="primary"
              icon={<FileCheck2 size={18} />}
              onClick={handlePublish}
              disabled={totalApplications === 0}
            >
              {hasPublishedResults ? 'Republish results' : 'Publish results'}
            </Button>
          </div>
          <DataTable
            headers={['Department', 'Capacity', 'Applicants', 'Publication status']}
            rows={placementOptionsData.map((item) => [
              item.department,
              item.capacity,
              item.applied,
              hasPublishedResults ? 'Published' : item.applied > 0 ? 'Ready for review' : 'No applications',
            ])}
          />
        </section>
      )}

      <section className="panel">
        <div className="section-head">
          <PanelTitle icon={UsersRound} title="Applicant Screening Order" />
          <div className="button-row">
            <Button
              variant="ghost"
              size="sm"
              icon={<LayoutPanelLeft size={16} />}
              onClick={() => {
                downloadCsv('placement-screening-order.csv', ['Rank', 'Student ID', 'Name', 'CGPA (4.0)', 'Normalized score', 'First choice', 'Status'], applicantRows)
                show('Placement screening order exported.', 'success')
              }}
            >
              Export list
            </Button>
          </div>
        </div>
        <div className="toolbar">
          <div className="global-search toolbar-search">
            <Search size={18} />
            <input
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search applicant, department, rank, or status"
              value={query}
              type="search"
              aria-label="Search applicants"
            />
          </div>
          <Button variant="secondary" size="sm" icon={<RotateCcw size={16} />} onClick={() => setQuery('')}>
            Reset
          </Button>
        </div>
        <DataTable
          headers={['Rank', 'Student ID', 'Name', 'CGPA (4.0)', 'Normalized score', 'First choice', 'Status']}
          rows={applicantRows}
        />
      </section>
    </div>
  )
}
