import {
  BarChart3,
  BookOpenCheck,
  Building2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Settings,
  UserCog,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import type { Role, View } from '../types'

export const roles: Role[] = ['Student', 'Instructor', 'Registrar Manager', 'Admission Officer', 'Registration Officer', 'Records Officer', 'Department Head', 'Finance Officer', 'Admin']

const registrarRecords: Role[] = ['Registrar Manager', 'Registration Officer', 'Records Officer']
const registrarAdmissions: Role[] = ['Registrar Manager', 'Admission Officer']
const registrarDocuments: Role[] = ['Registrar Manager', 'Records Officer']

export interface SubItem {
  id: string
  label: string
  roles?: Role[]
}

export interface NavItem {
  id: View
  label: string
  icon: LucideIcon
  subItems: SubItem[]
}

export const navItems: NavItem[] = [
  { 
    id: 'overview', 
    label: 'Dashboard', 
    icon: LayoutDashboard,
    subItems: [
      { id: 'summary', label: 'Work Summary' },
      { id: 'analytics', label: 'Analytics', roles: ['Registrar Manager', 'Admission Officer', 'Registration Officer', 'Records Officer', 'Department Head', 'Finance Officer', 'Admin'] },
      { id: 'discover', label: 'Activity Log' },
    ]
  },
  { 
    id: 'admission', 
    label: 'Admissions', 
    icon: ClipboardCheck,
    subItems: [
      { id: 'queue', label: 'Applicant Queue', roles: registrarAdmissions },
      { id: 'docs', label: 'Document Verification', roles: registrarAdmissions },
      { id: 'config', label: 'Registration Settings', roles: ['Registrar Manager', 'Admission Officer'] },
      { id: 'queue', label: 'My Application', roles: ['Student'] },
    ]
  },
  { 
    id: 'structure', 
    label: 'Academic Structure', 
    icon: Building2,
    subItems: [
      { id: 'units', label: 'Academic Units' },
      { id: 'curriculum', label: 'Curriculum', roles: ['Registrar Manager', 'Registration Officer', 'Department Head'] },
      { id: 'public-content', label: 'Public Portal & Media', roles: ['Registrar Manager'] },
    ]
  },
  { 
    id: 'placement', 
    label: 'Placement', 
    icon: BarChart3,
    subItems: [
      { id: 'ranking', label: 'Rankings' },
      { id: 'criteria', label: 'Screening Criteria', roles: ['Registrar Manager', 'Department Head'] },
      { id: 'publishing', label: 'Publish Results', roles: ['Registrar Manager'] },
    ]
  },
  { 
    id: 'records', 
    label: 'Student Records', 
    icon: UsersRound,
    subItems: [
      { id: 'list', label: 'Student Directory', roles: [...registrarRecords, 'Department Head'] },
      { id: 'staff', label: 'Staff Records', roles: ['Registrar Manager', 'Department Head'] },
      { id: 'profile', label: 'My Profile', roles: ['Student'] },
      { id: 'id-card', label: 'ID Requests & Issuance', roles: ['Student', 'Registrar Manager', 'Records Officer'] },
      { id: 'profile', label: 'Profile Management', roles: registrarDocuments },
      { id: 'summary', label: 'Academic Summary', roles: ['Student', 'Registrar Manager', 'Records Officer', 'Registration Officer', 'Department Head'] },
      { id: 'history', label: 'Academic History', roles: ['Student', 'Registrar Manager', 'Records Officer', 'Registration Officer', 'Department Head'] },
    ]
  },
  {
    id: 'results',
    label: 'Course Results',
    icon: BookOpenCheck,
    subItems: [
      { id: 'assignments', label: 'Sections & Enrollment', roles: ['Department Head', 'Registrar Manager', 'Registration Officer'] },
      { id: 'registration', label: 'Course Registration', roles: ['Student', 'Registration Officer', 'Registrar Manager', 'Department Head'] },
      { id: 'entry', label: 'Grade Entry', roles: ['Instructor'] },
      { id: 'timetable', label: 'Schedule & Timetable', roles: ['Student', 'Instructor', 'Department Head', 'Registrar Manager', 'Registration Officer'] },
      { id: 'approval', label: 'Approval Queue', roles: ['Department Head', 'Registrar Manager', 'Records Officer'] },
      { id: 'posting', label: 'Registrar Posting', roles: ['Registrar Manager', 'Records Officer'] },
      { id: 'mine', label: 'My Results', roles: ['Student'] },
    ],
  },
  { 
    id: 'transcript', 
    label: 'Transcripts', 
    icon: FileText,
    subItems: [
      { id: 'request', label: 'Request Queue', roles: ['Student', 'Registrar Manager', 'Records Officer'] },
      { id: 'preview', label: 'Transcript View' },
    ]
  },
  { 
    id: 'graduation', 
    label: 'Graduation & Clearance', 
    icon: GraduationCap,
    subItems: [
      { id: 'clearance', label: 'Clearance Queue', roles: ['Finance Officer', 'Registrar Manager', 'Records Officer'] },
      { id: 'clearance', label: 'My Clearance', roles: ['Student'] },
      { id: 'eligibility', label: 'Graduation Eligibility', roles: ['Student', 'Registrar Manager', 'Records Officer'] },
    ]
  },
  { 
    id: 'admin', 
    label: 'System Administration', 
    icon: Settings,
    subItems: [
      { id: 'users', label: 'User Management' },
      { id: 'roles', label: 'Access Control' },
      { id: 'logs', label: 'Audit Logs' },
      { id: 'settings', label: 'Academic Year & Settings' },
    ]
  },
  {
    id: 'account',
    label: 'My Account',
    icon: UserCog,
    subItems: [
      { id: 'profile', label: 'Profile' },
      { id: 'security', label: 'Password & Security' },
    ],
  },
]

export const roleAccess: Record<Role, View[]> = {
  Student: ['overview', 'admission', 'placement', 'records', 'results', 'transcript', 'graduation', 'account'],
  Instructor: ['overview', 'results', 'account'],
  'Registrar Manager': ['overview', 'admission', 'structure', 'placement', 'records', 'results', 'transcript', 'graduation', 'account'],
  'Admission Officer': ['overview', 'admission', 'account'],
  'Registration Officer': ['overview', 'structure', 'records', 'results', 'account'],
  'Records Officer': ['overview', 'records', 'results', 'transcript', 'graduation', 'account'],
  'Department Head': ['overview', 'structure', 'placement', 'records', 'results', 'account'],
  'Finance Officer': ['overview', 'graduation', 'account'],
  Admin: ['overview', 'admin', 'account'],
}

export function canAccess(role: Role, targetView: View) {
  return roleAccess[role].includes(targetView)
}

export function getSubItemsForRole(role: Role, targetView: View) {
  const item = navItems.find((navItem) => navItem.id === targetView)
  return item?.subItems.filter((subItem) => !subItem.roles || subItem.roles.includes(role)) ?? []
}

const navLabelKeys: Record<string, string> = {
  overview: 'navigation.dashboard',
  'overview.summary': 'navigation.workSummary',
  'overview.analytics': 'navigation.analytics',
  admission: 'navigation.admissions',
  'admission.queue': 'navigation.applicantQueue',
  'admission.docs': 'navigation.documentVerification',
  'admission.config': 'navigation.registrationSettings',
  structure: 'navigation.academicStructure',
  'structure.units': 'navigation.academicUnits',
  'structure.curriculum': 'navigation.curriculum',
  placement: 'navigation.placement',
  'placement.ranking': 'navigation.rankings',
  'placement.criteria': 'navigation.screeningCriteria',
  'placement.publishing': 'navigation.publishResults',
  records: 'navigation.studentRecords',
  'records.list': 'navigation.studentDirectory',
  'records.staff': 'navigation.staffRecords',
  'records.profile': 'navigation.myProfile',
  'records.id-card': 'navigation.digitalIdCard',
  'records.summary': 'navigation.academicSummary',
  'records.history': 'navigation.academicHistory',
  results: 'navigation.courseResults',
  'results.assignments': 'navigation.sectionsEnrollment',
  'results.registration': 'navigation.courseRegistration',
  'results.timetable': 'navigation.scheduleTimetable',
  'results.entry': 'navigation.gradeEntry',
  'results.approval': 'navigation.approvalQueue',
  'results.posting': 'navigation.registrarPosting',
  'results.mine': 'navigation.myResults',
  transcript: 'navigation.transcripts',
  'transcript.request': 'navigation.requestQueue',
  'transcript.preview': 'navigation.transcriptView',
  graduation: 'navigation.graduationClearance',
  'graduation.clearance': 'navigation.clearanceQueue',
  'graduation.eligibility': 'navigation.graduationEligibility',
  admin: 'navigation.systemAdministration',
  'admin.users': 'navigation.userAccounts',
  'admin.roles': 'navigation.rolesPermissions',
  'admin.logs': 'navigation.auditLogs',
  'admin.settings': 'navigation.systemSettings',
  account: 'navigation.myAccount',
  'account.profile': 'navigation.profile',
  'account.security': 'navigation.passwordSecurity',
}

export function getNavLabelKey(viewId: View, subItemId?: string, label?: string) {
  if (viewId === 'admission' && subItemId === 'queue' && label === 'My Application') return 'navigation.myApplication'
  if (viewId === 'records' && subItemId === 'profile' && label === 'Profile Management') return 'navigation.profileManagement'
  if (viewId === 'graduation' && subItemId === 'clearance' && label === 'My Clearance') return 'navigation.myClearance'
  return navLabelKeys[subItemId ? `${viewId}.${subItemId}` : viewId]
}
