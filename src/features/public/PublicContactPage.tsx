import { useState } from 'react'
import { ChevronDown, ChevronRight, Mail, Phone } from 'lucide-react'
import { PublicLayout } from './PublicLayout'

const OFFICES = [
  {
    office: 'Office of the Registrar',
    location: 'Administration Building, Ground Floor, Wing A',
    hours: 'Mon – Fri · 08:30 AM – 05:00 PM',
    email: 'registrar@mudayhub.et',
    phone: '+251 11 555 0101',
    scope: 'Official transcripts, degree conferral, student ID cards, and permanent academic records.',
  },
  {
    office: 'Admissions & Placement Division',
    location: 'Student Services Complex, Room 104',
    hours: 'Mon – Fri · 08:30 AM – 05:00 PM',
    email: 'admissions@mudayhub.et',
    phone: '+251 11 555 0102',
    scope: 'ESLCE & NGAT intake, document verification, batch admissions, and freshman placement.',
  },
  {
    office: 'Finance & Student Accounts Office',
    location: 'Administration Building, 2nd Floor, Room 208',
    hours: 'Mon – Fri · 08:30 AM – 04:30 PM',
    email: 'finance@mudayhub.et',
    phone: '+251 11 555 0103',
    scope: 'Tuition billing, Telebirr / CBE Birr / Chapa payment reconciliation, and graduation clearance.',
  },
  {
    office: 'ICT & Portal Support Desk',
    location: 'Tech Hub Building, Room 102',
    hours: 'Mon – Sat · 08:00 AM – 06:00 PM',
    email: 'support@mudayhub.et',
    phone: '+251 11 555 0199',
    scope: 'Student & faculty account provisioning, password resets, and LMS roster synchronization.',
  },
]

const FAQS = [
  {
    q: 'How can employers or universities verify a MudayHub transcript or diploma?',
    a: 'Visit the Document Verification page (/verify) and enter the 40-character verification code or scan the QR code printed on the transcript or ID card. Verification is instant and free 24/7.',
  },
  {
    q: 'How do new students receive their portal login credentials?',
    a: 'Once Admissions Officers verify your documents and enroll your file, a student record ID (TNU-ST-XXXX) and temporary portal credentials are issued. You will set a permanent password on your first sign-in.',
  },
  {
    q: 'How long does official transcript issuance take?',
    a: 'Records Officers review and issue approved transcript requests within 48 business hours, complete with a digitally sealed PDF and QR verification code.',
  },
  {
    q: 'Can students register for courses and check timetable conflicts online?',
    a: 'Yes. Inside the Student Portal under Course Results → Course Registration, students can browse offered sections, view credit load limits (12–21 credits), and receive automatic schedule conflict detection.',
  },
]

export function PublicContactPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  return (
    <PublicLayout>
      <section className="public-band public-band-hero">
        <div className="public-band-head">
          <div>
            <span className="public-eyebrow public-eyebrow-gold">Campus Directory</span>
            <h1>University Offices, Contact Directory &amp; Frequently Asked Questions</h1>
            <p>Connect directly with the Office of the Registrar, Admissions Division, Student Accounts, and ICT Support Desk.</p>
          </div>
        </div>
      </section>

      <section className="public-band">
        <div className="public-band-head">
          <div>
            <h2>Campus Administrative Offices</h2>
          </div>
        </div>

        <div className="public-card-grid-2">
          {OFFICES.map((item) => (
            <div className="public-office-card" key={item.office}>
              <div className="public-flat-row-main">
                <strong>{item.office}</strong>
                <p>{item.scope}</p>
                <p className="text-xs text-muted mt-1">
                  {item.location} · {item.hours}
                </p>
              </div>
              <div className="public-office-actions">
                <a href={`mailto:${item.email}`} className="public-doc-link">
                  <Mail size={14} />
                  <span>{item.email}</span>
                </a>
                <span className="public-doc-link">
                  <Phone size={14} />
                  <span>{item.phone}</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="public-band public-band-alt">
        <div className="public-band-head">
          <div>
            <h2>Frequently Asked Questions</h2>
          </div>
        </div>

        <div className="public-flat-list">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx
            return (
              <div className="public-faq-row" key={faq.q}>
                <button
                  type="button"
                  className="public-faq-trigger"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                >
                  <strong>{faq.q}</strong>
                  {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                </button>
                {isOpen && <p className="public-faq-answer">{faq.a}</p>}
              </div>
            )
          })}
        </div>
      </section>
    </PublicLayout>
  )
}
