import { useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  LayoutGrid,
  Plus,
  Send,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react'
import { CreateTimetableModal, type CreateTimetableInput } from './CreateTimetableModal'

//going to add driver event for action driven action on startup
import { driver } from "driver.js";
import "driver.js/dist/driver.css";

const driverObj = driver({
  steps: [
    {
      element: "#builder-onboarding-list",
      popover: {
        title: "The toolbar",
        description: "Everything you use daily is one click away.",
      },
    },
    {
      element: "#create-button-empty-state",
      advanceOn: "click",
      popover: {
        title: "Create your first timetable",
        description: "New messages land here first.",
        instruction: "Click <b>Create timetable</b> to get started.",
      },
    },
    {
      element: "#timetable-name-modal",
      waitForElement: 1000,
      popover: {
        title: "Timetable name",
        description: "Give your timetable a unique name.",
      },
    },
    {
      element: "#modes-year-modal",
      waitForElement: 2000,
      advanceOn: "change",
      popover: {
        title : "Schedule Mode",
        description : "Show which period the time table was meant for",
        instruction: "Choose a schedule mode from the dropdown. Default is : Regular Schedule",
      }
    },
    {
      element: "#modes-period-modal",
      popover: {
        title : "Academic Year / Period",
        description : "Show which academic year the time table was meant for",
        // instruction : "<b>Example :</b> 2026 Term 1 , 2026 Term 2 , etc.."
      }
    },
    {
      element: "#modes-description-period",
      focus: "element",
      advanceOn: {
        event : 'input',
        when : (el) => {
          const inputValue = el.matches('input') ? el.value : '';
          return Boolean(inputValue.trim() && inputValue.trim().length > 0 && el.matches('input')); // Proceed when the input has a non-empty value
        }

      },
      advanceDelay: 5000,
      popover: {
        title : "Description",
        description : "Give a brief description of the time table",
      }
    },
    {
      element: "#modes-weekdays-period",
      popover: {
        title : "Applicable Weekdays",
        description : "Select the weekdays for which the time table is applicable (used) for",

      }
    },
    {
      element: "#modes-start-end-period",
      popover: {
        title : "Start and End Time",
        description : "Select the start and end time for the time table",
        
      }
    },
    {
      element: "#modes-auto-calc-period",
      popover: {
        title : "Automatic Time Calculation",
        description : "Enable automatic time calculation for the time table",
      }
    }
  ],
});

driverObj.drive();


interface Props {
  onCreate: (input: CreateTimetableInput) => Promise<void>
  onImport: () => void
}

const STEPS = [
  { icon: CalendarDays, title: 'Create a timetable', detail: 'Set the name, weekdays, start/end times and period length.' },
  { icon: Users, title: 'Add your classes', detail: 'Create each class (e.g. L4SWD, L3SWD) and its weekly subject requirements.' },
  { icon: BookOpen, title: 'Add subjects', detail: 'Define the subjects taught, with curriculum and colour coding.' },
  { icon: UserPlus, title: 'Add teachers & qualifications', detail: 'Add teachers, link the subjects they can teach, and mark unavailable days.' },
  { icon: Building2, title: 'Add rooms', detail: 'Register classrooms, labs and their capacity.' },
  { icon: Clock, title: 'Review days & periods', detail: 'Adjust days, periods and breaks so bell times match your school.' },
  { icon: LayoutGrid, title: 'Add activities & place them', detail: 'Create activities and drag them onto the grid; validation prevents conflicts.' },
  { icon: Send, title: 'Publish & activate on bell', detail: 'Publish an immutable version, then activate it on the bell when ready.' },
]

export function BuilderEmptyState({ onCreate, onImport }: Props) {
  const [showCreate, setShowCreate] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCreate = async (input: CreateTimetableInput) => {
    setError(null)
    try {
      await onCreate(input)
      setShowCreate(false)
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      setError(message)
      throw e
    }
  }

  return (
    <div className="builder-onboarding animate-in ">
      <div className="builder-onboarding-hero surface">
        <div className="state-icon"><Sparkles size={26} aria-hidden="true" /></div>
        <div className="eyebrow">Smart Bell · Timetable Builder</div>
        <h1>Let's set up your first timetable</h1>
        <p>
          Your workspace is empty. Start by creating a timetable or importing an Excel schedule,
          then follow the steps below to add classes, teachers, subjects, rooms and activities.
          Nothing is published to the bell until you explicitly activate a version.
        </p>
        {error && <div className="banner banner-error" role="alert">{error}</div>}
        <div className="builder-onboarding-actions">
          <button type="button" className="btn btn-primary" id='create-button-empty-state' onClick={() => { setError(null); setShowCreate(true) }}>
            <Plus size={16} aria-hidden="true" /> Create timetable
          </button>
          <button type="button" className="btn" onClick={onImport}>
            <FileSpreadsheet size={16} aria-hidden="true" /> Import Excel
          </button>
        </div>
      </div>

      <div className="builder-onboarding-steps">
        <div className="builder-onboarding-steps-head">
          <h2>Getting started</h2>
          <span>Recommended order</span>
        </div>
        <ol className="builder-onboarding-list" id="builder-onboarding-list">
          {STEPS.map((step, idx) => (
            <li key={step.title} className="builder-onboarding-step">
              <span className="builder-onboarding-num" aria-hidden="true">{idx + 1}</span>
              <span className="builder-onboarding-step-icon" aria-hidden="true"><step.icon size={17} /></span>
              <div className="builder-onboarding-step-copy">
                <strong>{step.title}</strong>
                <p>{step.detail}</p>
              </div>
              <ArrowRight size={15} className="builder-onboarding-arrow" aria-hidden="true" />
            </li>
          ))}
        </ol>
        <div className="builder-onboarding-foot">
          <CheckCircle2 size={15} aria-hidden="true" />
          You can add or change any of these later from the builder toolbar.
        </div>
      </div>

      {showCreate && (
        <CreateTimetableModal
          onClose={() => setShowCreate(false)}
          onCreate={handleCreate}
        />
      )}
    </div>
  )
}
