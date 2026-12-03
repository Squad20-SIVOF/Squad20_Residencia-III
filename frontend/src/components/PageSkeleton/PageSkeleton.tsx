import type { CSSProperties, ReactNode } from 'react'
import styles from './PageSkeleton.module.scss'

function Lines({ count = 3 }: { count?: number }) {
  return (
    <span className={styles.lines}>
      {Array.from({ length: count }, (_, index) => (
        <span key={index} className={styles.line} />
      ))}
    </span>
  )
}

function Panel({ children }: { children: ReactNode }) {
  return <span className={styles.panel}>{children}</span>
}

function Cards({ count }: { count: number }) {
  return (
    <span className={styles.grid} style={{ '--columns': count } as CSSProperties}>
      {Array.from({ length: count }, (_, index) => (
        <Panel key={index}>
          <Lines />
        </Panel>
      ))}
    </span>
  )
}

function Fields({ count, filters = false }: { count: number; filters?: boolean }) {
  return (
    <span className={filters ? styles.filters : styles.fields}>
      {Array.from({ length: count }, (_, index) => (
        <span key={index} className={styles.field}>
          <span className={styles.line} />
          <span className={styles.fieldBox} />
        </span>
      ))}
    </span>
  )
}

function Table({ rows = 5 }: { rows?: number }) {
  return (
    <Panel>
      <Lines count={1} />
      <span className={styles.table}>
        {Array.from({ length: rows + 1 }, (_, row) => (
          <span key={row} className={styles.row}>
            <span className={styles.line} />
            <span className={styles.line} />
            <span className={styles.line} />
            <span className={styles.line} />
          </span>
        ))}
      </span>
    </Panel>
  )
}

function List({ count }: { count: number }) {
  return (
    <span className={styles.stack}>
      {Array.from({ length: count }, (_, index) => (
        <Panel key={index}>
          <Lines />
        </Panel>
      ))}
    </span>
  )
}

function FormSection({ fields }: { fields: number }) {
  return (
    <Panel>
      <Lines count={1} />
      <Fields count={fields} />
    </Panel>
  )
}

function Split({ children, wide }: { children: ReactNode; wide?: 'first' | 'last' }) {
  return (
    <span
      className={
        wide === 'first'
          ? styles.wideFirst
          : wide === 'last'
            ? styles.wideLast
            : styles.split
      }
    >
      {children}
    </span>
  )
}

function MapPlaceholder() {
  return <span className={styles.map} />
}

const layouts = {
  operationalList: (
    <>
      <Fields count={2} filters />
      <Table />
    </>
  ),
  fleetSettings: (
    <>
      <FormSection fields={2} />
      <FormSection fields={5} />
    </>
  ),
  sharedTrips: <List count={2} />,
  dashboard: (
    <>
      <Cards count={4} />
      <Split wide="first">
        <Panel>
          <Lines />
          <span className={styles.chart} />
        </Panel>
        <List count={2} />
      </Split>
      <List count={1} />
    </>
  ),
  vehicles: (
    <>
      <Cards count={3} />
      <Fields count={3} filters />
      <Table />
    </>
  ),
  drivers: (
    <>
      <Cards count={3} />
      <Fields count={3} filters />
      <Table />
    </>
  ),
  maintenance: (
    <>
      <Cards count={4} />
      <Fields count={4} filters />
      <Table />
    </>
  ),
  fuel: (
    <>
      <Cards count={3} />
      <List count={1} />
      <Fields count={3} filters />
      <Table />
    </>
  ),
  vehicleDetails: (
    <>
      <Split wide="last">
        <span className={styles.vehicle} />
        <List count={2} />
      </Split>
      <List count={1} />
      <Cards count={2} />
      <Cards count={2} />
    </>
  ),
  driverDetails: (
    <>
      <Panel>
        <span className={styles.identity}>
          <span className={styles.avatar} />
          <Lines />
        </span>
      </Panel>
      <Panel>
        <Lines />
        <Lines />
      </Panel>
      <List count={1} />
    </>
  ),
  driverForm: (
    <Panel>
      <Split wide="last">
        <span className={styles.avatar} />
        <span className={styles.stack}>
          <Fields count={4} />
          <Fields count={3} />
          <Fields count={4} />
        </span>
      </Split>
    </Panel>
  ),
  fuelForm: (
    <Split wide="first">
      <span className={styles.stack}>
        <FormSection fields={3} />
        <FormSection fields={6} />
        <FormSection fields={1} />
      </span>
      <List count={1} />
    </Split>
  ),
  maintenanceForm: (
    <Split wide="first">
      <span className={styles.stack}>
        <FormSection fields={7} />
        <FormSection fields={4} />
        <FormSection fields={1} />
      </span>
      <List count={3} />
    </Split>
  ),
  requestForm: (
    <Split>
      <Panel>
        <Fields count={2} />
        <MapPlaceholder />
      </Panel>
      <FormSection fields={7} />
    </Split>
  ),
  trips: (
    <>
      <Cards count={3} />
      <Table />
      <Table />
      <Cards count={4} />
    </>
  ),
  pendingRequests: (
    <>
      <Fields count={1} filters />
      <List count={3} />
    </>
  ),
  requestDetails: (
    <>
      <Split>
        <Panel>
          <Lines count={5} />
        </Panel>
        <Panel>
          <Lines count={4} />
        </Panel>
      </Split>
      <List count={1} />
    </>
  ),
  assignment: (
    <>
      <List count={1} />
      <Split>
        <Panel>
          <Fields count={1} />
          <List count={3} />
        </Panel>
        <Panel>
          <Fields count={1} />
          <List count={3} />
        </Panel>
      </Split>
      <List count={1} />
    </>
  ),
  monitoring: (
    <>
      <Fields count={1} filters />
      <Split wide="last">
        <List count={4} />
        <MapPlaceholder />
      </Split>
    </>
  ),
  routeDetails: (
    <>
      <MapPlaceholder />
      <List count={1} />
      <Cards count={2} />
      <Cards count={2} />
    </>
  ),
  tracking: (
    <Split wide="first">
      <MapPlaceholder />
      <List count={3} />
    </Split>
  ),
  notifications: (
    <>
      <List count={1} />
      <span className={styles.tabs} />
      <List count={3} />
    </>
  ),
  reports: (
    <>
      <Fields count={3} filters />
      <Split>
        <span className={styles.stack}>
          <Lines count={1} />
          <List count={5} />
        </span>
        <Panel>
          <Lines count={2} />
          <Cards count={3} />
          <span className={styles.chartBars}>
            {[42, 58, 49, 75, 66, 91, 70].map((height) => (
              <span
                key={height}
                className={styles.fieldBox}
                style={{ height: `${height}%` }}
              />
            ))}
          </span>
          <Table rows={3} />
        </Panel>
      </Split>
    </>
  ),
  users: (
    <>
      <span className={styles.tabs} />
      <Split>
        <FormSection fields={5} />
        <FormSection fields={2} />
      </Split>
      <Table />
    </>
  ),
  profile: (
    <>
      <Panel>
        <span className={styles.identity}>
          <span className={styles.avatar} />
          <Lines />
        </span>
      </Panel>
      <FormSection fields={5} />
    </>
  ),
} satisfies Record<string, ReactNode>

export function PageSkeleton({
  layout,
  label,
}: {
  layout: keyof typeof layouts
  label: string
}) {
  return (
    <output className={styles.skeleton} aria-label={label} aria-busy="true">
      <span className={styles.stack} aria-hidden="true">
        {layout !== 'tracking' && (
          <span className={styles.heading}>
            <span className={styles.title} />
            <span className={styles.subtitle} />
          </span>
        )}
        {layouts[layout]}
      </span>
    </output>
  )
}

const sections = {
  photo: <span className={styles.photo} />,
  vehicleRow: <Lines count={1} />,
  fuelSummary: (
    <span className={styles.stack}>
      <Lines count={2} />
      <span className={styles.progress} />
      <Lines count={2} />
      <span className={styles.progress} />
    </span>
  ),
  fuelRecord: <Lines />,
} satisfies Record<string, ReactNode>

export function SectionSkeleton({
  layout,
  label,
}: {
  layout: keyof typeof sections
  label: string
}) {
  return (
    <output className={styles.skeleton} aria-label={label} aria-busy="true">
      <span className={styles.stack} aria-hidden="true">
        {sections[layout]}
      </span>
    </output>
  )
}
