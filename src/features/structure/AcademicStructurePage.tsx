import { useState, type FormEvent } from 'react'
import { Building2, Download, ExternalLink, FileCheck2, PlusCircle, RotateCcw, Search } from 'lucide-react'
import { usePortal } from '../../context/usePortal'
import { downloadCsv, filterRows } from '../../lib/utils'
import { Button } from '../../components/ui/Button'
import { useFocusMain } from '../../hooks/useFocusManagement'
import { DataTable } from '../../components/ui/DataTable'
import { PanelTitle } from '../../components/ui/PanelTitle'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PublicContentManager } from './PublicContentManager'
import { SparklineKpiCard } from '../dashboard/TelemetryCharts'
import type { AcademicUnit } from '../../types'

export function AcademicStructurePage() {
  const {
    role,
    academicUnitsData,
    placementOptionsData,
    courseCatalogData,
    capacityPublished,
    publishPlacementResults,
    registerAcademicUnit,
    registerDepartment,
    registerProgram,
    refreshPortalData,
    show,
  } = usePortal()
  const [query, setQuery] = useState('')
  const [curriculumQuery, setCurriculumQuery] = useState('')
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const activeSubView = searchParams.get('tab') || 'units'
  const [selectedUnitName, setSelectedUnitName] = useState('')
  const [activeAction, setActiveAction] = useState<'unit' | 'department' | 'program' | 'all' | 'hidden'>('all')
  const [unitType, setUnitType] = useState<AcademicUnit['type']>('College')
  const [unitName, setUnitName] = useState('')
  const [parentUnit, setParentUnit] = useState('')
  const [departmentUnit, setDepartmentUnit] = useState('')
  const [departmentName, setDepartmentName] = useState('')
  const [programDepartment, setProgramDepartment] = useState('')
  const [programName, setProgramName] = useState('')
  const [programDegree, setProgramDegree] = useState('Bachelor')
  const [programDuration, setProgramDuration] = useState('4')
  const [programCredits, setProgramCredits] = useState('120')
  const ref = useFocusMain()

  const filteredUnits = filterRows(
    academicUnitsData.map((unit) => [unit.type, unit.name, unit.parentUnit || '', unit.departments, unit.programs, unit.students, unit.status]),
    query,
  )

  const canPublish = ['Registrar Manager', 'Registration Officer', 'Department Head'].includes(role)
  const canRegisterStructure = role === 'Registrar Manager'

  async function handlePublish() {
    await publishPlacementResults()
  }

  const curriculumRows = courseCatalogData.map((item) => [
    item.code,
    item.department,
    item.program,
    item.title,
    item.credit,
    item.yearLevel,
    item.semester,
  ])
  const filteredCurriculumRows = filterRows(curriculumRows, curriculumQuery)
  const curriculumPrograms = new Set(courseCatalogData.map((item) => item.program)).size
  const curriculumDepartments = new Set(courseCatalogData.map((item) => item.department)).size
  const curriculumCredits = courseCatalogData.reduce((sum, item) => sum + item.credit, 0)

  const departmentRows = placementOptionsData.map((option) => [
    option.department,
    option.program,
    option.capacity,
    option.applied,
    option.minimum,
  ])

  async function submitUnit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const ok = await registerAcademicUnit({
      type: unitType,
      name: unitName,
      parentUnit,
      departments: 0,
      programs: 0,
      students: 0,
      status: 'Draft',
    })
    if (ok) {
      setUnitName('')
      setParentUnit('')
    }
  }

  async function submitDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const ok = await registerDepartment(departmentUnit, departmentName)
    if (ok) setDepartmentName('')
  }

  const departmentChoices = Array.from(
    new Set(placementOptionsData.map((option) => option.department).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b))

  async function submitProgram(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const targetDepartment = programDepartment || departmentChoices[0] || ''
    const ok = await registerProgram({
      department: targetDepartment,
      name: programName,
      degreeLevel: programDegree,
      durationYears: Number(programDuration),
      requiredCredits: Number(programCredits),
    })
    if (ok) setProgramName('')
  }

  return (
    <div className="view-stack" ref={ref} tabIndex={-1}>
      {activeSubView === 'units' && (
        <>
          <section className="panel">
            <div className="section-head mb-3">
              <div>
                <PanelTitle icon={Building2} title="Department & Program Registry" />
                <p className="text-muted text-sm mt-1">Official registry of academic departments, accredited programs, intake capacities, and applicants.</p>
              </div>
              <div className="button-row flex-wrap">
                {canPublish && (
                  <Button variant="primary" icon={<FileCheck2 size={16} />} onClick={() => void handlePublish()}>
                    Publish placement results
                  </Button>
                )}
                {canRegisterStructure && (
                  <>
                    <Button
                      variant={activeAction === 'unit' ? 'primary' : 'secondary'}
                      size="sm"
                      icon={<PlusCircle size={15} />}
                      onClick={() => setActiveAction((prev) => prev === 'unit' ? 'hidden' : 'unit')}
                    >
                      New Academic Unit
                    </Button>
                    <Button
                      variant={activeAction === 'department' ? 'primary' : 'secondary'}
                      size="sm"
                      icon={<PlusCircle size={15} />}
                      onClick={() => setActiveAction((prev) => prev === 'department' ? 'hidden' : 'department')}
                    >
                      New Department
                    </Button>
                    <Button
                      variant={activeAction === 'program' ? 'primary' : 'secondary'}
                      size="sm"
                      icon={<PlusCircle size={15} />}
                      onClick={() => setActiveAction((prev) => prev === 'program' ? 'hidden' : 'program')}
                    >
                      New Program
                    </Button>
                    <Button
                      variant={activeAction === 'all' ? 'primary' : 'ghost'}
                      size="sm"
                      onClick={() => setActiveAction((prev) => prev === 'all' ? 'hidden' : 'all')}
                    >
                      {activeAction === 'all' ? 'Hide Actions' : 'Show All Actions'}
                    </Button>
                  </>
                )}
              </div>
            </div>
            <DataTable headers={['Department', 'Program', 'Capacity', 'Applicants', 'Minimum score']} rows={departmentRows} />
          </section>

          {canRegisterStructure && activeAction !== 'hidden' && (
            <section className="split-grid">
              {(activeAction === 'all' || activeAction === 'unit') && (
                <div className="panel">
                  <PanelTitle icon={Building2} title="Register Academic Unit" />
                  <p className="text-muted mb-6">Colleges, faculties, schools, institutes, and academies are registered by the registrar manager.</p>
                  <form className="admin-user-form" onSubmit={submitUnit}>
                    <Select
                      label="Unit type"
                      value={unitType}
                      onChange={(event) => setUnitType(event.target.value as AcademicUnit['type'])}
                      options={['College', 'Faculty', 'School', 'Institute', 'Academy']}
                    />
                    <Input label="Unit name" value={unitName} onChange={(event) => setUnitName(event.target.value)} required />
                    <Select
                      label="Parent unit (optional)"
                      value={parentUnit}
                      onChange={(event) => setParentUnit(event.target.value)}
                      options={['', ...academicUnitsData.map((unit) => unit.name)]}
                    />
                    <Button type="submit" icon={<PlusCircle size={18} />}>
                      Register unit
                    </Button>
                  </form>
                </div>
              )}
              {(activeAction === 'all' || activeAction === 'department') && (
                <div className="panel">
                  <PanelTitle icon={PlusCircle} title="Register Department" />
                  <p className="text-muted mb-6">Departments are created under an existing academic unit before programs, sections, and student records use them.</p>
                  <form className="admin-user-form" onSubmit={submitDepartment}>
                    <Select
                      label="Academic unit"
                      value={departmentUnit}
                      onChange={(event) => setDepartmentUnit(event.target.value)}
                      options={['', ...academicUnitsData.map((unit) => unit.name)]}
                    />
                    <Input label="Department name" value={departmentName} onChange={(event) => setDepartmentName(event.target.value)} required />
                    <Button type="submit" icon={<PlusCircle size={18} />}>
                      Register department
                    </Button>
                  </form>
                </div>
              )}
              {(activeAction === 'all' || activeAction === 'program') && (
                <div className="panel">
                  <PanelTitle icon={PlusCircle} title="Register Program" />
                  <p className="text-muted mb-6">Add an accredited program under its department. Use the department’s registered name.</p>
                  <form className="admin-user-form" onSubmit={submitProgram}>
                    {departmentChoices.length > 0 ? (
                      <Select
                        label="Department name"
                        value={programDepartment || departmentChoices[0]}
                        onChange={(event) => setProgramDepartment(event.target.value)}
                        options={departmentChoices}
                      />
                    ) : (
                      <Input label="Department name" value={programDepartment} onChange={(event) => setProgramDepartment(event.target.value)} required />
                    )}
                    <Input label="Program name" value={programName} onChange={(event) => setProgramName(event.target.value)} required />
                    <Select label="Degree level" value={programDegree} onChange={(event) => setProgramDegree(event.target.value)} options={['Bachelor', 'Master', 'Doctoral', 'Diploma', 'Certificate']} />
                    <Input label="Duration (years)" type="number" min="1" max="12" value={programDuration} onChange={(event) => setProgramDuration(event.target.value)} required />
                    <Input label="Required credits" type="number" min="1" max="500" value={programCredits} onChange={(event) => setProgramCredits(event.target.value)} required />
                    <Button type="submit" icon={<PlusCircle size={18} />}>Register program</Button>
                  </form>
                </div>
              )}
            </section>
          )}

          <section className="panel">
            <div className="section-head mb-3">
              <div>
                <PanelTitle icon={Building2} title="Colleges & Schools Directory" />
                <p className="text-muted text-sm mt-1">Colleges, faculties, schools, and academic institutes.</p>
              </div>
              <div className="button-row">
                <Button variant="secondary" size="sm" onClick={() => setQuery('College')}>
                  Show colleges
                </Button>
                {selectedUnitName && (
                  <Button variant="outline" size="sm" onClick={() => setSelectedUnitName('')}>
                    Clear unit filter ({selectedUnitName})
                  </Button>
                )}
              </div>
            </div>
            <div className="toolbar">
              <label>
                <Search size={18} />
                <input
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search college, school, department, or program"
                  value={query}
                  type="search"
                  aria-label="Search academic units"
                />
              </label>
              <Button variant="secondary" size="sm" icon={<RotateCcw size={16} />} onClick={() => setQuery('')}>
                Reset
              </Button>
            </div>
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Unit Name</th>
                    <th>Parent Unit</th>
                    <th>Departments</th>
                    <th>Programs</th>
                    <th>Students</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUnits.length === 0 ? (
                    <tr><td colSpan={8} className="text-center py-4 text-muted">No academic units match your search.</td></tr>
                  ) : (
                    filteredUnits.map(([type, name, unitParent, departments, programs, unitStudents, status]) => (
                      <tr
                        key={name}
                        className={selectedUnitName === name ? 'bg-primary/5 font-medium' : ''}
                      >
                        <td><span className="badge">{type}</span></td>
                        <td>
                          <h2 className="text-sm font-semibold inline">{name}</h2>
                        </td>
                        <td>{unitParent || '—'}</td>
                        <td>{departments}</td>
                        <td>{programs}</td>
                        <td>{isNaN(Number(unitStudents)) ? String(unitStudents) : Number(unitStudents).toLocaleString()}</td>
                        <td><span className={`status-pill ${status === 'Active' ? 'good' : ''}`}>{capacityPublished ? 'Placement results published' : status}</span></td>
                        <td>
                          <Button
                            variant={selectedUnitName === name ? 'primary' : 'ghost'}
                            size="sm"
                            onClick={() => {
                              setSelectedUnitName(String(name))
                              setDepartmentUnit(String(name))
                            }}
                          >
                            {selectedUnitName === name ? 'Selected' : 'Select'}
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {activeSubView === 'curriculum' && (
        <>
          <section className="telemetry-kpi-grid" aria-label="Curriculum overview metrics">
            <SparklineKpiCard
              metric={{
                id: 'curriculum-courses',
                label: 'Courses',
                value: String(courseCatalogData.length),
                delta: 'Catalog',
                trend: courseCatalogData.length > 0 ? 'up' : 'flat',
                tone: 'primary',
                helper: 'Live catalog records',
                sparkline: [3, 6, 9, Math.max(courseCatalogData.length, 1)],
              }}
            />
            <SparklineKpiCard
              metric={{
                id: 'curriculum-programs',
                label: 'Programs',
                value: String(curriculumPrograms),
                delta: 'Degree Tracks',
                trend: 'flat',
                tone: 'success',
                helper: 'Programs represented in catalog',
                sparkline: [1, 2, 3, Math.max(curriculumPrograms, 1)],
              }}
            />
            <SparklineKpiCard
              metric={{
                id: 'curriculum-credits',
                label: 'Credits',
                value: String(curriculumCredits),
                delta: 'Total Load',
                trend: 'up',
                tone: 'purple',
                helper: 'Total registered course credits',
                sparkline: [12, 24, 36, Math.max(curriculumCredits, 1)],
              }}
            />
            <SparklineKpiCard
              metric={{
                id: 'curriculum-depts',
                label: 'Departments',
                value: String(curriculumDepartments),
                delta: 'Active',
                trend: 'flat',
                tone: 'warning',
                helper: 'Academic departments with catalog records',
                sparkline: [1, 2, 3, Math.max(curriculumDepartments, 1)],
              }}
            />
          </section>

          <div className="panel">
            <div className="section-head">
              <PanelTitle icon={FileCheck2} title="Curriculum Registry" />
              <div className="button-row">
                <Button
                  variant="secondary"
                  icon={<ExternalLink size={16} />}
                  onClick={() => navigate('/results?tab=assignments')}
                >
                  Course Sections & Scheduling
                </Button>
                <Button
                  variant="secondary"
                  icon={<Download size={16} />}
                  onClick={() => {
                    downloadCsv('curriculum-management.csv', ['Code', 'Department', 'Program', 'Course', 'Credits', 'Year level', 'Semester'], filteredCurriculumRows)
                    show('Curriculum report exported.', 'success')
                  }}
                >
                  Export catalog
                </Button>
                <Button variant="secondary" icon={<RotateCcw size={16} />} onClick={refreshPortalData}>
                  Refresh
                </Button>
              </div>
            </div>
            <div className="toolbar">
              <label>
                <Search size={18} />
                <input
                  onChange={(e) => setCurriculumQuery(e.target.value)}
                  placeholder="Search code, department, program, course, year, or semester"
                  value={curriculumQuery}
                  type="search"
                  aria-label="Search curriculum catalog"
                />
              </label>
              <Button variant="secondary" size="sm" icon={<RotateCcw size={16} />} onClick={() => setCurriculumQuery('')}>
                Reset
              </Button>
            </div>
            <DataTable
              headers={['Code', 'Department', 'Program', 'Course', 'Credits', 'Year level', 'Semester']}
              rows={filteredCurriculumRows}
              emptyMessage="No curriculum records are available from the connected catalog."
            />
          </div>
        </>
      )}

      {activeSubView === 'public-content' && role === 'Registrar Manager' && (
        <PublicContentManager />
      )}
    </div>
  )
}
