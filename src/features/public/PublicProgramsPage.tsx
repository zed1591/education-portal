import { useMemo, useState } from 'react'
import { RotateCcw, Search } from 'lucide-react'
import { DataTable } from '../../components/ui/DataTable'
import { Button } from '../../components/ui/Button'
import { PublicLayout } from './PublicLayout'
import { usePublicOverview } from './usePublicOverview'

export function PublicProgramsPage() {
  const { data } = usePublicOverview()
  const [query, setQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All')

  const departments = useMemo(
    () => [
      'All',
      ...Array.from(
        new Set([
          ...data.placementOptions.map((o) => o.department),
          ...data.courseCatalog.map((c) => c.department),
        ].filter(Boolean)),
      ).sort(),
    ],
    [data.courseCatalog, data.placementOptions],
  )

  const filteredPrograms = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.placementOptions.filter((item) => {
      if (departmentFilter !== 'All' && item.department !== departmentFilter) return false
      if (!q) return true
      return (
        item.department.toLowerCase().includes(q) ||
        item.program.toLowerCase().includes(q)
      )
    })
  }, [data.placementOptions, departmentFilter, query])

  const filteredCourses = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.courseCatalog.filter((item) => {
      if (departmentFilter !== 'All' && item.department !== departmentFilter) return false
      if (!q) return true
      return (
        item.code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.department.toLowerCase().includes(q) ||
        item.program.toLowerCase().includes(q)
      )
    })
  }, [data.courseCatalog, departmentFilter, query])

  return (
    <PublicLayout>
      <section className="public-band public-band-tint">
        <div className="public-band-head">
          <div>
            <h1>Accredited Programs &amp; Course Directory</h1>
            <p>Degree offerings, minimum entrance cutoffs, intake capacities, and curriculum modules.</p>
          </div>
        </div>

        <div className="public-toolbar">
          <div className="public-search-input">
            <Search size={16} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search programs, departments, or course codes..."
              aria-label="Search public programs and courses"
            />
          </div>
          <select
            className="public-select"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter by department"
          >
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept === 'All' ? 'All Departments' : dept}
              </option>
            ))}
          </select>
          {(query || departmentFilter !== 'All') && (
            <Button
              variant="secondary"
              size="sm"
              icon={<RotateCcw size={14} />}
              onClick={() => {
                setQuery('')
                setDepartmentFilter('All')
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </section>

      <section className="public-band">
        <div className="public-band-head">
          <div>
            <h2>Degree Programs &amp; Entrance Cutoffs</h2>
            <p>{filteredPrograms.length} program(s) matching current filters</p>
          </div>
        </div>
        <DataTable
          headers={['Department', 'Degree Program', 'Intake Capacity', 'Minimum Cutoff Score']}
          rows={filteredPrograms.map((p) => [
            p.department,
            p.program,
            `${p.capacity} seats`,
            `${p.minimum} / 100`,
          ])}
          emptyMessage="No programs match the current search filter."
        />
      </section>

      <section className="public-band public-band-alt">
        <div className="public-band-head">
          <div>
            <h2>Published Course Catalog</h2>
            <p>{filteredCourses.length} course module(s) across accredited curricula</p>
          </div>
        </div>
        <DataTable
          headers={['Course Code', 'Course Title', 'Credits', 'Department', 'Program', 'Year Level', 'Semester']}
          rows={filteredCourses.map((c) => [
            c.code,
            c.title,
            c.credit,
            c.department,
            c.program,
            c.yearLevel,
            c.semester,
          ])}
          emptyMessage="No courses match the current search filter."
        />
      </section>

      <section className="public-band">
        <div className="public-band-head">
          <div>
            <h2>Colleges, Schools &amp; Institutes</h2>
            <p>Institutional academic hierarchy</p>
          </div>
        </div>
        <div className="public-flat-list">
          {data.academicUnits.map((unit) => (
            <div className="public-flat-row" key={unit.name}>
              <div className="public-flat-row-main">
                <strong>{unit.name}</strong>
                <p>{unit.type} · {unit.departments} department(s) · {unit.programs} program(s)</p>
              </div>
              <div className="public-flat-row-meta">
                <span className="status-pill good">{unit.status}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </PublicLayout>
  )
}
