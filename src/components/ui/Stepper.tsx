import { Check } from 'lucide-react'

interface Step {
  id: string
  label: string
}

interface StepperProps {
  steps: Step[]
  currentStep: number
}

export function Stepper({ steps, currentStep }: StepperProps) {
  return (
    <nav aria-label="Progress" className="stepper-wrap">
      <ol className="stepper-list">
        {steps.map((step, index) => {
          const isComplete = index < currentStep
          const isCurrent = index === currentStep
          const isUpcoming = index > currentStep

          return (
            <li key={step.id} className="stepper-item">
              <div className="stepper-link">
                <span
                  className={[
                    'stepper-icon',
                    isComplete ? 'complete' : '',
                    isCurrent ? 'current' : '',
                    isUpcoming ? 'upcoming' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {isComplete ? (
                    <Check size={16} />
                  ) : (
                    <span className="step-number">{index + 1}</span>
                  )}
                </span>
                <span
                  className={[
                    'stepper-label',
                    isCurrent ? 'current' : '',
                    isUpcoming ? 'upcoming' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {step.label}
                </span>
              </div>
              {index !== steps.length - 1 && (
                <div
                  className={['stepper-line', isComplete ? 'complete' : ''].filter(Boolean).join(' ')}
                />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
