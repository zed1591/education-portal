import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const routes = readFileSync('services/api-gateway/internal/routes/routes.go', 'utf8')
const memoryStore = readFileSync('services/api-gateway/internal/store/memory.go', 'utf8')
const postgresStore = readFileSync('services/api-gateway/internal/store/postgres.go', 'utf8')

function sourceBetween(source: string, start: string, end: string) {
  const startIndex = source.indexOf(start)
  const endIndex = source.indexOf(end, startIndex + start.length)
  expect(startIndex).toBeGreaterThanOrEqual(0)
  expect(endIndex).toBeGreaterThan(startIndex)
  return source.slice(startIndex, endIndex)
}

describe('backend role scope source guards', () => {
  it('does not allow Admin into academic operation route groups', () => {
    const academicRoutes = sourceBetween(routes, 'registrar := protected.Group("/registrar")', 'admin := protected.Group("/admin")')

    expect(academicRoutes).not.toContain('domain.RoleAdmin')
    expect(sourceBetween(routes, 'admin := protected.Group("/admin")', 'return router')).toContain('domain.RoleAdmin')
  })

  it('does not treat Admin as a universal permission bypass in memory store', () => {
    expect(memoryStore).not.toMatch(/if role == domain\.RoleAdmin\s*{\s*return true\s*}/)
    expect(postgresStore).not.toMatch(/if role == domain\.RoleAdmin\s*{\s*return true\s*}/)

    const adminPermissions = memoryStore.match(/domain\.RoleAdmin:\s*{([\s\S]*?)},\n\t}/)?.[1] ?? ''
    expect(adminPermissions).toContain('adminUsers')
    expect(adminPermissions).toContain('adminAudit')
    expect(adminPermissions).toContain('adminAccountRequests')
    expect(adminPermissions).toContain('notifications')
    expect(adminPermissions).not.toContain('instructorGrades')
    expect(adminPermissions).not.toContain('registrarRecords')
    expect(adminPermissions).not.toContain('financeClearance')
  })

  it('does not include Admin in course result or section SQL predicates', () => {
    expect(postgresStore).not.toMatch(/\$\d+\s*=\s*'Admin'/)
    expect(postgresStore).not.toMatch(/\$\d+\s+IN\s+\('Admin'/)
  })

  it('exposes semester registration records behind registration permissions', () => {
    expect(routes).toContain('protected.GET("/registrations", middleware.RequirePermission(appStore, "registration:view_registrations"), h.Registrations)')
    expect(routes).toContain('middleware.RequirePermission(appStore, "registration:drop_courses"), h.DropStudentFromSection')
    expect(postgresStore).toContain('func (s *PostgresStore) Registrations(user domain.User) []domain.SemesterRegistration')
    expect(memoryStore).toContain('func (s *MemoryStore) Registrations(user domain.User) []domain.SemesterRegistration')
  })
})
