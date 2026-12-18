import React, { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Cpu, Database, Download, FileSpreadsheet, FileText, Play, Plug, RefreshCw, Upload, XCircle } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { apiFetch } from '../api/client'
import { useAppContext } from '../context/AppContext'

export function ReportsPage() {
  const { plantId } = useAppContext()
  const [reportType, setReportType] = useState('plant_reliability')
  const [days, setDays] = useState('30')
  const [perfRatio, setPerfRatio] = useState('')
  const [qualRatio, setQualRatio] = useState('')

  const kpiQs = new URLSearchParams({ days })
  if (plantId) kpiQs.set('plant_id', String(plantId))
  if (perfRatio && qualRatio) {
    kpiQs.set('performance_ratio', perfRatio)
    kpiQs.set('quality_ratio', qualRatio)
  }

  const { data: catalog = [] } = useQuery<{ key: string; title: string }[]>({
    queryKey: ['report-catalog'],
    queryFn: () => apiFetch('/api/reports/catalog'),
  })

  const { data: kpis } = useQuery<any>({
    queryKey: ['reliability-kpis', kpiQs.toString()],
    queryFn: () => apiFetch(`/api/reports/kpis?${kpiQs.toString()}`),
  })

  const repQs = new URLSearchParams({ days })
  if (plantId) repQs.set('plant_id', String(plantId))
  const { data: report, isLoading } = useQuery<any>({
    queryKey: ['report-data', reportType, repQs.toString()],
    queryFn: () => apiFetch(`/api/reports/${reportType}?${repQs.toString()}`),
  })

  return (
    <div className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#0F172A]">Reliability Analytics & Reports</h1>
          <p className="text-xs text-[#475569]">
            Calculated directly from stored operating hours, failure incidents, downtime logs, and work orders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select value={days} onChange={(e) => setDays(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1.5 text-[#0F172A]">
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
            <option value="365">Last 365 Days</option>
          </select>
          <a href={`/api/reports/${reportType}/export?format=csv&${repQs.toString()}`} className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 font-semibold text-[#0284C7]">
            <Download className="w-3.5 h-3.5" /> CSV
          </a>
          <a href={`/api/reports/${reportType}/export?format=xlsx&${repQs.toString()}`} className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 font-semibold text-[#059669]">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </a>
          <a href={`/api/reports/${reportType}/export?format=pdf&${repQs.toString()}`} className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 font-semibold text-[#EA580C]">
            <FileText className="w-3.5 h-3.5" /> PDF
          </a>
        </div>
      </div>

      {/* KPI Cards */}
      {kpis && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
          {[
            { label: 'MTBF', value: kpis.mtbf_hours !== null ? `${kpis.mtbf_hours} hrs` : 'No Failures' },
            { label: 'MTTR', value: kpis.mttr_hours !== null ? `${kpis.mttr_hours} hrs` : 'N/A' },
            { label: 'Availability', value: kpis.availability_pct !== null ? `${kpis.availability_pct}%` : '--' },
            { label: 'OEE', value: kpis.oee_pct !== null ? `${kpis.oee_pct}%` : 'Input Needed' },
            { label: 'Total Downtime', value: `${kpis.total_downtime_hours} hrs` },
            { label: 'Planned Maint %', value: kpis.planned_maintenance_pct !== null ? `${kpis.planned_maintenance_pct}%` : '--' },
            { label: 'Maint Cost', value: `$${kpis.total_maintenance_cost}` },
            { label: 'Repeat Failure', value: kpis.repeat_failure_rate_pct !== null ? `${kpis.repeat_failure_rate_pct}%` : '--' },
          ].map((k) => (
            <div key={k.label} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5">
              <div className="text-[10px] text-[#475569]">{k.label}</div>
              <div className="text-sm font-bold text-[#0F172A] tabular-nums mt-0.5">{k.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Optional OEE Production Inputs & Report Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[#475569]">Report Template:</span>
          <select value={reportType} onChange={(e) => setReportType(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-3 py-1.5 text-[#0F172A] font-medium">
            {catalog.map((c) => <option key={c.key} value={c.key}>{c.title}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[#475569]">Optional OEE Yield Inputs:</span>
          <input type="number" step="0.01" min="0.1" max="1" value={perfRatio} onChange={(e) => setPerfRatio(e.target.value)} placeholder="Performance (0-1)" className="w-32 rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1 text-[#0F172A]" />
          <input type="number" step="0.01" min="0.1" max="1" value={qualRatio} onChange={(e) => setQualRatio(e.target.value)} placeholder="Quality (0-1)" className="w-28 rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1 text-[#0F172A]" />
        </div>
      </div>

      {/* Report Data Table */}
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] overflow-x-auto">
        {isLoading || !report ? (
          <div className="p-8 text-center text-xs text-[#475569]">Building report from database records...</div>
        ) : report.rows.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#475569]">No records found for the selected plant and time period.</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#CBD5E1] bg-[#FFFFFF] text-[11px] uppercase text-[#475569]">
              <tr>
                {report.columns.map((col: string) => <th key={col} className="px-3 py-2.5">{col}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]/70">
              {report.rows.map((row: any, i: number) => (
                <tr key={i} className="hover:bg-[#F8FAFC]/70">
                  {report.columns.map((col: string) => (
                    <td key={col} className="px-3 py-2.5 tabular-nums text-[#0F172A]">{String(row[col] ?? '')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

export function ModelsPage() {
  const queryClient = useQueryClient()
  const { hasPermission } = useAppContext()
  const [selectedDs, setSelectedDs] = useState('ai4i2020.csv')
  const [trainMsg, setTrainMsg] = useState<string | null>(null)

  const { data } = useQuery<any>({ queryKey: ['ml-models'], queryFn: () => apiFetch('/api/ml/models') })
  const { data: mon } = useQuery<any>({ queryKey: ['ml-monitoring'], queryFn: () => apiFetch('/api/ml/monitoring') })

  const activeClf = data?.models?.find((m: any) => m.task_type === 'classification' && m.status === 'active')
  const featData = activeClf?.evaluation_metrics?.feature_importance
    ? Object.entries(activeClf.evaluation_metrics.feature_importance).map(([name, value]) => ({ name, value }))
    : []

  const triggerRetrain = async () => {
    setTrainMsg(null)
    const res = await apiFetch<any>('/api/ml/train', {
      method: 'POST',
      body: JSON.stringify({ dataset_filename: selectedDs, auto_activate: false }),
    })
    setTrainMsg(`${res.message} (Version: ${res.version}). Staged for review before activation.`)
    setTimeout(() => queryClient.invalidateQueries({ queryKey: ['ml-models'] }), 4000)
  }

  const activate = async (id: number) => {
    await apiFetch(`/api/ml/models/${id}/activate`, { method: 'POST' })
    queryClient.invalidateQueries({ queryKey: ['ml-models'] })
  }

  const runFleetInference = async () => {
    const res = await apiFetch<any>('/api/ml/predict-all', { method: 'POST' })
    setTrainMsg(`Executed inference across ${res.evaluated} machine(s).`)
    queryClient.invalidateQueries({ queryKey: ['ml-monitoring'] })
  }

  return (
    <div className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#0F172A]">Predictive AI & Model Registry</h1>
          <p className="text-xs text-[#475569]">
            Trained models, benchmark validation metrics, feature attribution, drift monitoring, and safe version promotion.
          </p>
        </div>
        {hasPermission('models:manage') && (
          <div className="flex items-center gap-2 text-xs">
            <select value={selectedDs} onChange={(e) => setSelectedDs(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1.5 text-[#0F172A]">
              {(data?.available_datasets || ['ai4i2020.csv']).map((d: string) => <option key={d} value={d}>{d}</option>)}
            </select>
            <button onClick={triggerRetrain} className="inline-flex items-center gap-1 rounded bg-[#0284C7] px-3 py-1.5 font-bold text-white">
              <RefreshCw className="w-3.5 h-3.5" /> Train Staged Version
            </button>
            <button onClick={runFleetInference} className="inline-flex items-center gap-1 rounded bg-[#EA580C] px-3 py-1.5 font-bold text-white">
              <Play className="w-3.5 h-3.5" /> Run Fleet Inference
            </button>
          </div>
        )}
      </div>

      {trainMsg && <div className="rounded border border-[#0284C7]/50 bg-[#0284C7]/15 p-3 text-xs text-[#0F172A]">{trainMsg}</div>}

      {/* Monitoring Summary + Feature Importance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <div className="lg:col-span-5 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
          <h2 className="font-bold uppercase text-[#475569]">Production Inference Monitoring</h2>
          {mon && (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5">
                <div className="text-[#475569]">Sampled Predictions</div>
                <div className="text-base font-bold tabular-nums">{mon.total_predictions_sampled}</div>
              </div>
              <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5">
                <div className="text-[#475569]">Avg Confidence</div>
                <div className="text-base font-bold text-[#0284C7] tabular-nums">{mon.average_confidence_pct ?? '--'}%</div>
              </div>
              <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5">
                <div className="text-[#475569]">Low-Confidence Alerts</div>
                <div className="text-base font-bold text-[#D97706] tabular-nums">{mon.low_confidence_predictions}</div>
              </div>
              <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5">
                <div className="text-[#475569]">Offline Sensors</div>
                <div className="text-base font-bold text-[#DC2626] tabular-nums">{mon.missing_or_offline_sensors} / {mon.total_sensors}</div>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4">
          <h2 className="font-bold uppercase text-[#475569] mb-2">Global Feature Importance ({activeClf?.algorithm || 'Classifier'})</h2>
          <div className="h-[170px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={featData} layout="vertical" margin={{ left: 30, right: 16 }}>
                <CartesianGrid stroke="#1E3048" strokeDasharray="3 3" />
                <XAxis type="number" tick={{ fill: '#475569', fontSize: 10 }} />
                <YAxis type="category" dataKey="name" interval={0} width={135} tick={{ fill: '#0F172A', fontSize: 10 }} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', fontSize: '11px' }} />
                <Bar dataKey="value" fill="#0284C7" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Model Registry Table */}
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#CBD5E1] bg-[#FFFFFF] text-[11px] uppercase text-[#475569]">
            <tr>
              <th className="px-3 py-2.5">Model Name</th>
              <th className="px-3 py-2.5">Version</th>
              <th className="px-3 py-2.5">Task / Algorithm</th>
              <th className="px-3 py-2.5">Dataset & Validation</th>
              <th className="px-3 py-2.5">Evaluation Metrics</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]/70">
            {(data?.models || []).map((m: any) => (
              <tr key={m.id} className="hover:bg-[#F8FAFC]/70">
                <td className="px-3 py-2.5 font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#0284C7]" /> {m.model_name}
                </td>
                <td className="px-3 py-2.5 tabular-nums text-[#475569]">{m.version}</td>
                <td className="px-3 py-2.5 text-[#0F172A]">
                  <div>{m.algorithm}</div>
                  <div className="text-[10px] text-[#64748B]">{m.task_type}</div>
                </td>
                <td className="px-3 py-2.5 text-[#475569]">
                  <div>{m.dataset_reference}</div>
                  <div className="text-[10px] text-[#64748B]">{m.validation_method}</div>
                </td>
                <td className="px-3 py-2.5 tabular-nums text-[11px] text-[#0F172A]">
                  {m.task_type === 'classification' && (
                    <span>Acc {m.evaluation_metrics.accuracy} • F1 {m.evaluation_metrics.f1} • ROC-AUC {m.evaluation_metrics.roc_auc}</span>
                  )}
                  {m.task_type === 'anomaly_detection' && (
                    <span>FAR {m.evaluation_metrics.false_alarm_rate} • Failure Recall {m.evaluation_metrics.failure_anomaly_recall}</span>
                  )}
                  {m.task_type === 'rul_regression' && (
                    <span>MAE {m.evaluation_metrics.mae_cycles} cyc • RMSE {m.evaluation_metrics.rmse_cycles} • R² {m.evaluation_metrics.r2}</span>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                    m.status === 'active' ? 'bg-[#059669]/20 text-[#059669]' : 'bg-[#778397]/20 text-[#475569]'
                  }`}>
                    {m.status}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  {m.status !== 'active' && hasPermission('models:manage') && (
                    <button onClick={() => activate(m.id)} className="rounded bg-[#EA580C] px-2.5 py-1 text-[11px] font-bold text-white">
                      Promote / Rollback
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function DataIngestionPage() {
  const queryClient = useQueryClient()
  const { hasPermission } = useAppContext()
  const [file, setFile] = useState<File | null>(null)
  const [tsCol, setTsCol] = useState('timestamp')
  const [valCol, setValCol] = useState('value')
  const [sensorCol, setSensorCol] = useState('sensor_code')
  const [unitCol, setUnitCol] = useState('unit')
  const [uploadRes, setUploadRes] = useState<any>(null)
  const [uploadErr, setUploadErr] = useState<string | null>(null)

  const [connName, setConnName] = useState('')
  const [connProto, setConnProto] = useState('mqtt')
  const [connEndpoint, setConnEndpoint] = useState('')

  const { data: jobs = [] } = useQuery<any[]>({ queryKey: ['ingestion-jobs'], queryFn: () => apiFetch('/api/ingestion/jobs') })
  const { data: connectors = [] } = useQuery<any[]>({ queryKey: ['connectors'], queryFn: () => apiFetch('/api/connectors') })

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return
    setUploadErr(null)
    setUploadRes(null)
    const fd = new FormData()
    fd.append('file', file)
    fd.append('column_map_json', JSON.stringify({ timestamp: tsCol, value: valCol, sensor_code: sensorCol, unit: unitCol }))
    fd.append('run_ml_after', 'true')
    try {
      const res = await apiFetch('/api/ingestion/upload', { method: 'POST', body: fd })
      setUploadRes(res)
      queryClient.invalidateQueries({ queryKey: ['ingestion-jobs'] })
    } catch (err: any) {
      setUploadErr(err.message)
    }
  }

  const testConn = async (id: number) => {
    await apiFetch(`/api/connectors/${id}/test`, { method: 'POST' })
    queryClient.invalidateQueries({ queryKey: ['connectors'] })
  }

  const saveConn = async (e: React.FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/connectors', {
      method: 'POST',
      body: JSON.stringify({ name: connName, protocol: connProto, endpoint: connEndpoint, enabled: true }),
    })
    setConnName('')
    setConnEndpoint('')
    queryClient.invalidateQueries({ queryKey: ['connectors'] })
  }

  return (
    <div className="p-4 space-y-4">
      <div>
        <h1 className="text-lg font-bold text-[#0F172A]">Telemetry Ingestion & Industrial Connectors</h1>
        <p className="text-xs text-[#475569]">
          Upload validated CSV, XLSX, or JSON telemetry batches, inspect data-quality rejections, and verify MQTT/OPC UA/Modbus connectivity.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        {/* File Upload + Column Mapper */}
        <form onSubmit={handleUpload} className="lg:col-span-5 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
          <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
            <Database className="w-4 h-4 text-[#0284C7]" /> File Telemetry Ingestion (CSV / XLSX / JSON)
          </div>
          {uploadErr && <div className="rounded border border-[#DC2626]/50 bg-[#DC2626]/15 p-2 text-[#DC2626]">{uploadErr}</div>}
          {uploadRes && (
            <div className="rounded border border-[#059669]/50 bg-[#059669]/10 p-2.5 text-[#0F172A]">
              Job #{uploadRes.id}: {uploadRes.records_accepted} accepted, {uploadRes.records_rejected} rejected ({uploadRes.status}).
            </div>
          )}
          <input type="file" accept=".csv,.xlsx,.xls,.json" onChange={(e) => setFile(e.target.files?.[0] || null)} required className="w-full" />
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-[10px] text-[#475569]">Timestamp Column</label><input value={tsCol} onChange={(e) => setTsCol(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5" /></div>
            <div><label className="text-[10px] text-[#475569]">Value Column</label><input value={valCol} onChange={(e) => setValCol(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5" /></div>
            <div><label className="text-[10px] text-[#475569]">Sensor Code Column</label><input value={sensorCol} onChange={(e) => setSensorCol(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5" /></div>
            <div><label className="text-[10px] text-[#475569]">Unit Column</label><input value={unitCol} onChange={(e) => setUnitCol(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5" /></div>
          </div>
          <button type="submit" disabled={!hasPermission('ingestion:write')} className="w-full inline-flex items-center justify-center gap-1.5 rounded bg-[#EA580C] py-2 font-bold text-white disabled:opacity-40">
            <Upload className="w-3.5 h-3.5" /> Validate, Ingest & Run Prediction
          </button>
        </form>

        {/* Industrial Protocol Connectors */}
        <div className="lg:col-span-7 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
          <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
            <Plug className="w-4 h-4 text-[#EA580C]" /> Industrial Gateways & External Boundaries
          </div>
          <div className="space-y-2">
            {connectors.map((c) => (
              <div key={c.id} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#0F172A] flex items-center gap-2">
                    {c.connection_status === 'connected' ? <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" /> : <XCircle className="w-3.5 h-3.5 text-[#64748B]" />}
                    {c.name} <span className="text-[10px] uppercase text-[#0284C7]">({c.protocol})</span>
                  </div>
                  <div className="text-[11px] text-[#475569]">{c.endpoint || 'No endpoint configured'} {c.last_error ? `• ${c.last_error}` : ''}</div>
                </div>
                {hasPermission('settings:manage') && (
                  <button onClick={() => testConn(c.id)} className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 font-semibold text-[#0F172A] hover:border-[#0284C7]">
                    Test Connection
                  </button>
                )}
              </div>
            ))}
          </div>

          {hasPermission('settings:manage') && (
            <form onSubmit={saveConn} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-[#CBD5E1]">
              <input value={connName} onChange={(e) => setConnName(e.target.value)} required placeholder="Connector Name" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5" />
              <select value={connProto} onChange={(e) => setConnProto(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5">
                <option value="mqtt">MQTT</option>
                <option value="opcua">OPC UA</option>
                <option value="modbus_tcp">Modbus TCP</option>
                <option value="rest">REST API</option>
                <option value="cmms">CMMS / ERP</option>
              </select>
              <input value={connEndpoint} onChange={(e) => setConnEndpoint(e.target.value)} required placeholder="host:port or URL" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5" />
              <button type="submit" className="rounded bg-[#0284C7] font-bold text-white py-1.5">Save Endpoint</button>
            </form>
          )}
        </div>
      </div>

      {/* Ingestion Jobs & Data Quality Log */}
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#CBD5E1] bg-[#FFFFFF] text-[11px] uppercase text-[#475569]">
            <tr>
              <th className="px-3 py-2.5">Job ID</th>
              <th className="px-3 py-2.5">Source Type</th>
              <th className="px-3 py-2.5">Source Name</th>
              <th className="px-3 py-2.5">Received</th>
              <th className="px-3 py-2.5">Accepted</th>
              <th className="px-3 py-2.5">Rejected</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">Validation Diagnostics</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]/70">
            {jobs.map((j) => (
              <tr key={j.id} className="hover:bg-[#F8FAFC]/70">
                <td className="px-3 py-2.5 font-bold text-[#0284C7] tabular-nums">#{j.id}</td>
                <td className="px-3 py-2.5 uppercase text-[#475569]">{j.source_type}</td>
                <td className="px-3 py-2.5 text-[#0F172A]">{j.source_name}</td>
                <td className="px-3 py-2.5 tabular-nums">{j.records_received}</td>
                <td className="px-3 py-2.5 tabular-nums text-[#059669]">{j.records_accepted}</td>
                <td className="px-3 py-2.5 tabular-nums text-[#DC2626]">{j.records_rejected}</td>
                <td className="px-3 py-2.5 uppercase font-semibold">{j.status}</td>
                <td className="px-3 py-2.5 text-[11px] text-[#475569]">
                  {j.error_details?.length ? j.error_details.slice(0, 2).map((e: any) => `Row ${e.row}: ${e.reason}`).join(' | ') : 'All rows passed validation'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
