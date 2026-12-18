import React from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { HealthGauge } from '../components/HealthGauge'
import { StatusBadge } from '../components/StatusBadge'
import { TelemetryChart } from '../components/TelemetryChart'
import { LoginPage } from '../pages/LoginPage'
import { AppProvider } from '../context/AppContext'

describe('KINETRIONA UI Components', () => {
  it('renders HealthGauge score and unavailable state cleanly', () => {
    const { rerender } = render(<HealthGauge value={72} />)
    expect(screen.getByText('72')).toBeInTheDocument()
    expect(screen.getByText('/100')).toBeInTheDocument()

    rerender(<HealthGauge value={null} />)
    expect(screen.getByText('--')).toBeInTheDocument()
  })

  it('renders StatusBadge labels accurately', () => {
    render(
      <div>
        <StatusBadge status="degrading" />
        <StatusBadge status="critical" />
      </div>
    )
    expect(screen.getByText('DEGRADING')).toBeInTheDocument()
    expect(screen.getByText('CRITICAL')).toBeInTheDocument()
  })

  it('renders TelemetryChart empty state when points are missing', () => {
    render(
      <MemoryRouter>
        <TelemetryChart
          series={{
            sensor_id: 1,
            sensor_code: 'P-104-VIB',
            name: 'Vibration Sensor',
            sensor_type: 'vibration',
            unit: 'mm/s',
            normal_min: 0.5,
            normal_max: 3.5,
            warning_threshold: 4.2,
            critical_threshold: 5.2,
            status: 'online',
            points: [],
          }}
        />
      </MemoryRouter>
    )
    expect(screen.getByText('No readings in selected window')).toBeInTheDocument()
  })

  it('renders LoginPage with role selector directory', () => {
    vi.stubGlobal('WebSocket', class { close() {} send() {} })
    render(
      <AppProvider>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AppProvider>
    )
    expect(screen.getByText('Operator Authentication')).toBeInTheDocument()
    expect(screen.getByText('admin@kinetriona.io')).toBeInTheDocument()
  })
})
